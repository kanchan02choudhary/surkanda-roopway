import { Router } from 'express';
import mongoose from 'mongoose';

const Content = mongoose.model('Content', new mongoose.Schema({
  kind: { type: String, enum: ['blog', 'faq'], required: true },
  title: { type: String, required: true, trim: true, maxlength: 200 },
  body: { type: String, required: true, maxlength: 20000 },
}, { timestamps: true }));

const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);
const list = wrap(async (req, res) => res.json(await Content.find({ kind: String(req.params.kind) }).sort({ createdAt: -1 }).limit(100).lean()));
const pick = (b = {}) => ({ title: String(b.title || '').trim(), body: String(b.body || '').trim() });

export const publicContent = Router().get('/:kind', list);
// mounted behind requireAdmin
export const adminContent = Router()
  .get('/:kind', list)
  .post('/:kind', wrap(async (req, res) => {
    const d = pick(req.body);
    if (!d.title || !d.body || !['blog', 'faq'].includes(req.params.kind)) return res.status(400).json({ message: 'Title and text are required.' });
    res.json(await Content.create({ ...d, kind: req.params.kind }));
  }))
  .put('/:kind/:id', wrap(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: 'Not found.' });
    res.json(await Content.findByIdAndUpdate(req.params.id, pick(req.body), { new: true, runValidators: true }));
  }))
  .delete('/:kind/:id', wrap(async (req, res) => {
    if (mongoose.isValidObjectId(req.params.id)) await Content.findByIdAndDelete(req.params.id);
    res.json({ ok: true });
  }));
