import mongoose from 'mongoose';
export const Setting = mongoose.model('Setting', new mongoose.Schema({ _id: String, closed: Boolean, message: String }, { timestamps: true }));
export const getStatus = async () => { const s = await Setting.findById('booking').lean(); return { closed: !!s?.closed, message: s?.message || '' }; };
export const requireOpen = async (req, res, next) => {
  try { const s = await getStatus(); if (s.closed) return res.status(503).json({ message: s.message || 'Bookings are temporarily closed.' }); next(); } catch (e) { next(e); }
};
