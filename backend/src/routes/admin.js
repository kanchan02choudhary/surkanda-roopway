import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import Booking, { STATUS } from '../models/Booking.js';
import IdDocument from '../models/IdDocument.js';
import { login, requireAdmin } from '../middleware/auth.js';
import { buildTicket, ticketPdf } from '../lib/ticket.js';
import { todayIST } from '../lib/time.js';
import { getStatus, Setting } from '../lib/bookingStatus.js';
import { adminContent } from './content.js';
import { mails } from '../lib/mailer.js';
import { cancelBooking, startRefund } from '../lib/cancellation.js';

const router = Router();
router.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: true, legacyHeaders: false }));
router.post('/login', rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, message: { message: 'Too many attempts. Try again later.' } }), login);
router.use(requireAdmin);
router.use('/content', adminContent);
router.get('/booking-status', async (req, res, next) => { try { res.json(await getStatus()); } catch (e) { next(e); } });
router.put('/booking-status', async (req, res, next) => {
  try {
    const closed = req.body?.closed === true; const message = String(req.body?.message || '').trim().slice(0, 300);
    if (closed && !message) return res.status(400).json({ message: 'Enter a closure reason.' });
    await Setting.updateOne({ _id: 'booking' }, { $set: { closed, message: closed ? message : '' } }, { upsert: true });
    res.json({ closed, message: closed ? message : '' });
  } catch (e) { next(e); }
});

const LIST_FIELDS = 'visitTime usedCount bookingId name phone email visitDate quantity amount status document.originalName document.reviewStatus document.reviewNote document.submittedAt payment.paymentId payment.paidAt ticket.billNo cancellation emails createdAt';

router.get('/bookings', async (req, res, next) => {
  try {
    const { status, q } = req.query; const filter = {};
    if (status && Object.values(STATUS).includes(status)) filter.status = status;
    if (q) { const rx = new RegExp(String(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').slice(0, 40), 'i'); filter.$or = [{ bookingId: rx }, { name: rx }, { phone: rx }, { email: rx }, { 'ticket.billNo': rx }]; }
    const { view, visitDate, bookedOn } = req.query; const today = todayIST();
    if (['today', 'tomorrow', 'upcoming', 'completed'].includes(view)) { filter.visitDate = view === 'today' ? today : view === 'tomorrow' ? new Date(Date.parse(today) + 86400000).toISOString().slice(0, 10) : view === 'upcoming' ? { $gt: today } : { $lt: today }; }
    if (/^\d{4}-\d{2}-\d{2}$/.test(visitDate || '')) filter.visitDate = visitDate;
    if (/^\d{4}-\d{2}-\d{2}$/.test(bookedOn || '')) { const s = new Date(`${bookedOn}T00:00:00+05:30`); if (!Number.isNaN(s.getTime())) filter.createdAt = { $gte: s, $lt: new Date(s.getTime() + 86400000) }; }
    const rows = await Booking.find(filter).select(LIST_FIELDS).sort({ createdAt: status === STATUS.PENDING_VERIFICATION ? 1 : -1 }).limit(200).lean();
    res.json(rows);
  } catch (e) { next(e); }
});

router.get('/stats', async (req, res, next) => {
  try {
    const today = todayIST(); const paid = { status: STATUS.PAID };
    const [total, todays, upcoming, cancelled, sales, refunds, daily] = await Promise.all([
      Booking.countDocuments(), Booking.countDocuments({ ...paid, visitDate: today }), Booking.countDocuments({ ...paid, visitDate: { $gt: today } }),
      Booking.countDocuments({ status: STATUS.CANCELLED }),
      Booking.aggregate([{ $match: paid }, { $group: { _id: null, count: { $sum: 1 }, tickets: { $sum: '$quantity' }, amount: { $sum: '$amount' } } }]),
      Booking.aggregate([{ $match: { 'cancellation.refundStatus': 'processed' } }, { $group: { _id: null, amount: { $sum: '$cancellation.refundAmount' } } }]),
      Booking.aggregate([{ $match: paid }, { $group: { _id: '$visitDate', tickets: { $sum: '$quantity' }, amount: { $sum: '$amount' } } }, { $sort: { _id: -1 } }, { $limit: 14 }]),
    ]);
    res.json({ total, todays, upcoming, cancelled, paid: sales[0]?.count || 0, tickets: sales[0]?.tickets || 0, revenue: sales[0]?.amount || 0, refunds: refunds[0]?.amount || 0, daily });
  } catch (e) { next(e); }
});

router.get('/bookings/:bookingId', async (req, res, next) => {
  try {
    const b = await Booking.findOne({ bookingId: req.params.bookingId }).lean();
    if (!b) return res.status(404).json({ message: 'Booking not found.' });
    delete b.submissionKey;
    res.json({ ...b, qr: b.status === STATUS.PAID ? (await buildTicket(b)).qrDataUrl : null });
  } catch (e) { next(e); }
});

router.get('/bookings/:bookingId/ticket.pdf', async (req, res, next) => {
  try {
    const b = await Booking.findOne({ bookingId: req.params.bookingId });
    if (b?.status !== STATUS.PAID || !b.ticket?.billNo) return res.status(409).json({ message: 'No ticket for this booking.' });
    res.set({ 'Content-Type': 'application/pdf', 'Cache-Control': 'private, no-store' }).send(await ticketPdf(await buildTicket(b)));
  } catch (e) { next(e); }
});

router.get('/bookings/:bookingId/document', async (req, res, next) => {
  try {
    const b = await Booking.findOne({ bookingId: req.params.bookingId }).select('document.docId');
    const doc = b?.document?.docId && await IdDocument.findById(b.document.docId).select('+data');
    if (!doc) return res.status(404).json({ message: 'Document not found (it may have been deleted by the retention policy).' });
    res.setHeader('Content-Type', doc.mimeType || 'application/octet-stream');
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(doc.originalName || 'id-document')}"`);
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(doc.data);
  } catch (e) { next(e); }
});

// Optional staff note on the ID document. Does NOT change booking status or block payment.
router.patch('/bookings/:bookingId/document', async (req, res, next) => {
  try {
    const { status, note = '' } = z.object({ status: z.enum(['approved', 'rejected']), note: z.string().trim().max(500).optional() }).parse(req.body);
    const b = await Booking.findOneAndUpdate({ bookingId: req.params.bookingId }, { $set: { 'document.reviewStatus': status, 'document.reviewNote': note, 'document.reviewedAt': new Date() } }, { new: true });
    if (!b) return res.status(404).json({ message: 'Booking not found.' });
    res.json({ message: 'Document note saved. Booking status is unchanged.', bookingId: b.bookingId, status: b.status });
  } catch (e) { next(e); }
});

// Operational cancellation (weather closure etc.) — ignores the customer cutoff, full refund unless refundPercent given
router.post('/bookings/:bookingId/cancel', async (req, res, next) => {
  try {
    const { reason, refundPercent } = z.object({ reason: z.string().trim().min(3).max(300), refundPercent: z.number().min(0).max(100).optional() }).parse(req.body);
    const b = await cancelBooking(req.params.bookingId, { by: 'admin', reason, force: true, refundPercent });
    await mails.staffAlert(b, 'Booking cancelled', `Reason: ${reason}. Refund status: ${b.cancellation.refundStatus}.`);
    res.json({ message: 'Booking cancelled.', status: b.status, cancellation: b.cancellation });
  } catch (e) { next(e); }
});

router.post('/bookings/:bookingId/retry-refund', async (req, res, next) => {
  try {
    const b = await Booking.findOne({ bookingId: req.params.bookingId });
    if (!b || b.status !== STATUS.CANCELLED || b.cancellation?.refundStatus !== 'failed') return res.status(409).json({ message: 'No failed refund to retry for this booking.' });
    const claim = await Booking.updateOne({ _id: b._id, 'cancellation.refundStatus': 'failed' }, { $set: { 'cancellation.refundStatus': 'initiated' } });
    if (!claim.modifiedCount) return res.status(409).json({ message: 'A retry is already running.' });
    await startRefund(b);
    const fresh = await Booking.findById(b._id);
    res.json({ message: fresh.cancellation.refundStatus === 'failed' ? `Refund failed again: ${fresh.cancellation.refundError}` : 'Refund initiated.', refundStatus: fresh.cancellation.refundStatus });
  } catch (e) { next(e); }
});

export default router;
