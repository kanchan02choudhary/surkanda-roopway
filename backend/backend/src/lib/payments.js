import Razorpay from 'razorpay';
import crypto from 'crypto';
import Booking, { STATUS, PAYABLE } from '../models/Booking.js';
import { config } from '../config.js';
import { nextBillNo } from './billing.js';
import { mails } from './mailer.js';

let rzp;
export const gateway = () => (rzp ||= new Razorpay({ key_id: config.razorpay.keyId, key_secret: config.razorpay.keySecret }));

const safeEqual = (a, b) => { const x = Buffer.from(String(a)); const y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

export function verifyCheckoutSignature(orderId, paymentId, signature) {
  const expected = crypto.createHmac('sha256', config.razorpay.keySecret).update(`${orderId}|${paymentId}`).digest('hex');
  return safeEqual(expected, String(signature || '').toLowerCase());
}
export function verifyWebhookSignature(rawBody, signature) {
  if (!config.razorpay.webhookSecret) return false;
  const expected = crypto.createHmac('sha256', config.razorpay.webhookSecret).update(rawBody).digest('hex');
  return safeEqual(expected, signature || '');
}

/**
 * Idempotent: called from the browser verify route AND the webhook. Only the first caller issues the ticket.
 * `payment` is the Razorpay payment entity (already fetched from Razorpay, never trusted from the browser).
 */
export async function ensureTicket(bookingDbId) {
  const b = await Booking.findOneAndUpdate(
    { _id: bookingDbId, status: STATUS.PAID, ticketSentAt: null, $or: [{ ticketLock: null }, { ticketLock: { $lt: new Date(Date.now() - 120000) } }] },
    { $set: { ticketLock: new Date() } },
    { new: true },
  ).select('+accessToken');
  if (!b) return {};
  try {
    if (!b.ticket?.billNo) {
      const now = new Date();
      const { billNo, seq } = await nextBillNo(now);
      b.ticket = { billNo, billSeq: seq, issuedAt: now };
      await b.save();
    }
    const mail = await mails.ticket(b, b.accessToken);
    if (mail.status === 'sent') await Booking.updateOne({ _id: b._id }, { $set: { ticketSentAt: new Date() } });
    return { emailSent: mail.status === 'sent' };
  } finally {
    await Booking.updateOne({ _id: b._id }, { $unset: { ticketLock: '' } });
  }
}

export async function finalizePayment(booking, payment) {
  const orderIds = [booking.payment?.orderId, ...(booking.payment?.orderIds || [])].filter(Boolean);
  if (!orderIds.includes(payment.order_id) || payment.amount !== booking.amount || payment.currency !== 'INR' || payment.status !== 'captured') {
    const err = new Error('Payment is not captured or amount does not match.'); err.status = 400; throw err;
  }
  const claimed = await Booking.findOneAndUpdate(
    { _id: booking._id, status: { $in: PAYABLE } },
    { $set: { status: STATUS.PAID, 'payment.paymentId': payment.id, 'payment.paidAt': new Date(), 'payment.method': payment.method }, $unset: { 'payment.failedAt': '', 'payment.failureReason': '' } },
    { new: true },
  );
  if (!claimed) {
    const current = await Booking.findById(booking._id);
    if (current.status === STATUS.CANCELLED && !current.cancellation?.refundId && current.payment?.paymentId !== payment.id) {
      // Customer cancelled while the payment was in flight -> money was taken for a cancelled booking: refund in full.
      await mails.staffAlert(current, 'Payment received on a cancelled booking', `Payment ${payment.id} was captured after cancellation. Auto-refund attempted.`);
      try { await gateway().payments.refund(payment.id, { notes: { bookingId: current.bookingId, reason: 'Paid after cancellation' } }); } catch (e) { console.error('auto-refund failed', e.message); }
    }
    if (current.status === STATUS.PAID && current.payment?.paymentId !== payment.id) {
      // Second successful payment for the same booking (two tabs / retry): refund it.
      await mails.staffAlert(current, 'Duplicate payment', `Extra payment ${payment.id} received. Auto-refund attempted.`);
      try { await gateway().payments.refund(payment.id, { notes: { bookingId: current.bookingId, reason: 'Duplicate payment' } }); } catch (e) { console.error('auto-refund failed', e.message); }
      return { booking: current, alreadyProcessed: true };
    }
    if (current.status !== STATUS.PAID) return { booking: current, alreadyProcessed: true };
  }

  const { emailSent } = await ensureTicket(booking._id); // also retries a ticket/email that failed earlier
  return { booking: await Booking.findById(booking._id), alreadyProcessed: !claimed, emailSent };
}
