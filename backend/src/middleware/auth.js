import crypto from 'crypto';
import { config } from '../config.js';
import Booking from '../models/Booking.js';

const same = (a, b) => { const x = Buffer.from(String(a || '')); const y = Buffer.from(String(b || '')); return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y); };

const sign = (exp) => crypto.createHmac('sha256', `${config.adminKey}:${config.adminPassword}`).update(`admin:${exp}`).digest('hex');
const validSession = (t) => { const [exp, sig] = String(t || '').split('.'); return Number(exp) > Date.now() && same(sig, sign(exp)); };

/** Email + password -> 8 hour session token. */
export function login(req, res) {
  const { email, password } = req.body || {};
  const ok = config.adminKey && config.adminEmail && config.adminPassword.length >= 10
    && same(String(email || '').trim().toLowerCase(), config.adminEmail) && same(password, config.adminPassword);
  if (!ok) return res.status(401).json({ message: 'Wrong email or password.' });
  const exp = Date.now() + 8 * 3600 * 1000;
  res.json({ token: `${exp}.${sign(exp)}` });
}

export function requireAdmin(req, res, next) {
  if (!config.adminKey || !(same(req.headers['x-admin-api-key'], config.adminKey) || validSession(req.headers['x-admin-api-key']))) return res.status(401).json({ message: 'Unauthorized' });
  next();
}

/** Customer access: bookingId + the secret token that is only in the customer's e-mail links. */
export async function loadBooking(req, res, next) {
  try {
    const token = req.headers['x-booking-token'] || req.query.t;
    const booking = await Booking.findOne({ bookingId: req.params.bookingId }).select('+accessToken');
    if (!booking || !same(booking.accessToken, token)) return res.status(404).json({ message: 'Booking not found or link is invalid.' });
    req.booking = booking; req.token = booking.accessToken;
    next();
  } catch (e) { next(e); }
}
