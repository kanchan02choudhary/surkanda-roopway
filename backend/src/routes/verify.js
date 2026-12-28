import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import crypto from 'crypto';
import Booking, { STATUS } from '../models/Booking.js';
import { requireAdmin } from '../middleware/auth.js';
import { readCode } from '../lib/verify.js';
import { todayIST } from '../lib/time.js';

const router = Router();

// STAFF_PIN (6+ digits) can only check tickets in. Wrong attempts are limited.
const staffOrAdmin = (req, res, next) => {
  const pin = process.env.STAFF_PIN || '';
  const given = Buffer.from(String(req.headers['x-admin-api-key'] || ''));
  if (/^\d{6,}$/.test(pin) && given.length === pin.length && crypto.timingSafeEqual(given, Buffer.from(pin))) return next();
  return requireAdmin(req, res, next);
};
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, skipSuccessfulRequests: true, requestWasSuccessful: (req, res) => res.statusCode !== 401, message: { message: 'Too many wrong attempts. Try again after 15 minutes.' } });
const view = (b) => {
  if (!b || ![STATUS.PAID, STATUS.CANCELLED].includes(b.status)) return { result: 'INVALID' };
  const used = b.usedCount || 0;
  const result = b.status === STATUS.CANCELLED ? 'CANCELLED' : used >= b.quantity ? 'ALREADY USED' : b.visitDate !== todayIST() ? 'NOT VALID TODAY' : 'VALID';
  return { result, bookingId: b.bookingId, visitDate: b.visitDate, visitTime: b.visitTime, quantity: b.quantity, used };
};
const find = async (code) => { const id = readCode(code); return id ? Booking.findOne({ bookingId: id }) : null; };

router.get('/:code', async (req, res, next) => {
  try { res.set('Cache-Control', 'no-store').json(view(await find(req.params.code))); } catch (e) { next(e); }
});

// One person per call. `used` must match the count staff saw, so a repeated request cannot check in twice.
router.post('/:code/check-in', limiter, staffOrAdmin, async (req, res, next) => {
  try {
    const id = readCode(req.params.code); const seen = Number(req.body?.used);
    const done = id && Number.isInteger(seen) && await Booking.findOneAndUpdate(
      { bookingId: id, status: STATUS.PAID, visitDate: todayIST(), quantity: { $gt: seen }, usedCount: seen === 0 ? { $in: [0, null] } : seen },
      { $set: { usedCount: seen + 1 }, $push: { checkIns: new Date() } }, { new: true });
    if (!done) return res.status(409).json({ message: 'Not checked in. Scan again to see the latest status.' });
    res.json({ ...view(done), checkedIn: true });
  } catch (e) { next(e); }
});
export default router;
