export const slotLabel = (t) => { const h = Number(String(t).slice(0, 2)); const f = (x) => `${String(x % 12 || 12).padStart(2, '0')}:00 ${x < 12 ? 'AM' : 'PM'}`; return `${f(h)} – ${f(h + 1)}` }
