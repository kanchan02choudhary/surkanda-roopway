import mongoose from 'mongoose';

export const STATUS = {
  PENDING_VERIFICATION: 'pending_verification', // LEGACY (old bookings only): treated as payment_pending
  DOCUMENT_REJECTED: 'document_rejected',       // staff rejected, customer can re-upload
  VERIFIED: 'verified',                          // LEGACY: treated as payment_pending
  PAYMENT_PENDING: 'payment_pending',            // Razorpay order created
  PAID: 'paid',                                  // ticket issued
  CANCELLED: 'cancelled',
};

const emailLog = new mongoose.Schema({ type: String, to: String, status: { type: String, enum: ['sent', 'failed', 'skipped'] }, resendId: String, error: String, at: { type: Date, default: Date.now } }, { _id: false });

const bookingSchema = new mongoose.Schema({
  bookingId: { type: String, required: true, unique: true, index: true },
  accessToken: { type: String, required: true, select: false }, // secret in the e-mail links
  name: { type: String, required: true, trim: true, maxlength: 100 },
  phone: { type: String, required: true },
  email: { type: String, required: true, lowercase: true, trim: true, index: true },
  visitDate: { type: String, required: true, index: true }, // YYYY-MM-DD (IST)
  visitTime: String, // HH:mm IST; absent on old bookings
  usedCount: { type: Number, default: 0 },
  checkIns: [Date],
  quantity: { type: Number, required: true, min: 1, max: 20 },
  amount: { type: Number, required: true }, // paise, GST inclusive
  currency: { type: String, default: 'INR' },
  status: { type: String, enum: Object.values(STATUS), default: STATUS.PAYMENT_PENDING, index: true },

  document: {
    docId: mongoose.Schema.Types.ObjectId,
    originalName: String, mimeType: String, size: Number,
    submittedAt: Date, reviewedAt: Date, reviewNote: String,
    reviewStatus: { type: String, enum: ['pending_review', 'approved', 'rejected'], default: 'pending_review' },
  },

  payment: {
    orderId: String, orderIds: [String], paymentId: String, paidAt: Date, method: String, failedAt: Date, failureReason: String,
  },

  ticket: { billNo: String, billSeq: Number, issuedAt: Date },

  cancellation: {
    cancelledAt: Date, by: { type: String, enum: ['customer', 'admin', 'system'] }, reason: String,
    refundAmount: Number, refundPercent: Number, refundId: String,
    refundStatus: { type: String, enum: ['none', 'initiated', 'processed', 'failed'], default: 'none' },
    refundError: String,
  },

  ticketSentAt: Date,
  ticketLock: Date, // only one request at a time issues / emails the ticket
  submissionKey: { type: String, unique: true, sparse: true }, // blocks double-submitted forms
  emails: [emailLog],
}, { timestamps: true });

/** Unpaid states from which payment is allowed (includes legacy verification states). */
export const PAYABLE = [STATUS.PAYMENT_PENDING, STATUS.PENDING_VERIFICATION, STATUS.VERIFIED];

export default mongoose.model('Booking', bookingSchema);
