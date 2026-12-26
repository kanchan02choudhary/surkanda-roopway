import crypto from 'crypto';
import { config } from '../config.js';

const sign = (id) => crypto.createHmac('sha256', config.ticketSecret || '').update(`ticket:${id}`).digest('base64url');
export const ticketCode = (id) => `${id}.${sign(id)}`;
export function readCode(code) {
  const [id, sig] = String(code || '').split('.');
  if (!config.ticketSecret || !id || !sig) return null;
  const a = Buffer.from(sig); const b = Buffer.from(sign(id));
  return a.length === b.length && crypto.timingSafeEqual(a, b) ? id : null;
}
