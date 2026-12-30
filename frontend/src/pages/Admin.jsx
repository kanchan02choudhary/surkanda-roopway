import { useCallback, useEffect, useMemo, useState } from 'react'
import BookingControl from './BookingControl.jsx'
import { slotLabel } from '../lib/slots.js'
import ContentEditor from './ContentEditor.jsx'
import { adminApi, apiRequest } from '../lib/api.js'

const rs = (p = 0) => `₹${(p / 100).toFixed(2)}`
const CSS = `
.ad{display:flex;flex-wrap:wrap;align-items:stretch;min-height:100vh;background:#f4f6f5;color:#1f2b28;font-size:14px}
.ad *{box-sizing:border-box}
.ad aside{flex:1 0 220px;background:#173f35;padding:20px 12px;color:#fff}
.ad aside b{display:block;font-size:17px;padding:0 12px 16px}
.ad aside button{display:block;width:100%;text-align:left;background:none;border:0;border-radius:8px;color:#fff;padding:11px 12px;cursor:pointer;font:inherit}
.ad aside button.on,.ad aside button:hover{background:#ffffff24}
.ad main{flex:999 1 320px;min-width:0;padding:24px}
.ad h2{font-size:24px;margin:0 0 16px}.ad h3{font-size:18px;margin:20px 0 10px}.ad p{margin:8px 0;overflow-wrap:anywhere}
.ad .panel,.ad .tw,.al{background:#fff;border:1px solid #e1e7e4;border-radius:12px;box-shadow:0 2px 8px #0000000d}
.ad .panel{padding:20px}
.ad .stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px}
.ad .stats .panel{padding:16px;color:#5d6b67}.ad .stats h3{margin:6px 0 0;font-size:22px;color:#173f35}
.ad .filters{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;align-items:end;margin-bottom:16px}
.ad label{display:flex;flex-direction:column;gap:4px;font-size:12px;margin:0}
.ad input,.ad select{width:100%;height:40px;padding:0 10px;border:1px solid #cbd5d1;border-radius:8px;background:#fff;font:inherit}
.ad .btn{padding:8px 14px;font-size:13px;margin:4px 4px 4px 0}
.ad .tw{overflow-x:auto}
.ad table{width:100%;border-collapse:collapse;font-size:13px}
.ad th{background:#eaf0ed;font-weight:600}
.ad td,.ad th{border-bottom:1px solid #e8edeb;padding:11px 12px;text-align:left;vertical-align:middle;white-space:nowrap}
.ad .tag{display:inline-block;padding:3px 10px;border-radius:20px;background:#fff1d6;color:#8a5a00;font-size:12px;text-transform:capitalize}
.ad .tag.paid{background:#dcf3e4;color:#17663a}.ad .tag.cancelled{background:#fde3e1;color:#9d231b}
.al{max-width:400px;margin:80px auto;padding:32px}.al h3{margin:0 0 20px;text-align:center}
.al input{width:100%;height:44px;padding:0 12px;margin-bottom:12px;border:1px solid #cbd5d1;border-radius:8px}
.al button{width:100%;justify-content:center}
`
const EXTRA = `.ad aside>*{position:relative}.ad textarea{width:100%;padding:10px;margin:10px 0;border:1px solid #cbd5d1;border-radius:8px;font:inherit}.ad tbody tr:hover{background:#f1f6f4}.ad .stats .panel{border-top:4px solid #e3a81f}.ad h2{border-bottom:1px solid #dde5e2;padding-bottom:12px}@media(max-width:600px){.ad aside{display:flex;flex-wrap:wrap;gap:4px;padding:10px}.ad aside b{width:100%}.ad aside button{width:auto}.ad main{padding:12px}}`
const tag = (s = '') => <span className={`tag ${s}`}>{s.replace(/_/g, ' ')}</span>
const PAGES = ['Dashboard', 'Bookings', 'Cancellations & Refunds', 'Booking Control', 'Blog', 'FAQ']

export default function Admin() {
  const [key, setKey] = useState('')
  const [entry, setEntry] = useState({ email: '', password: '' })
  const [page, setPage] = useState('Dashboard')
  const [f, setF] = useState({ q: '', view: '', status: '', visitDate: '', bookedOn: '' })
  const [stats, setStats] = useState(null)
  const [rows, setRows] = useState([])
  const [b, setB] = useState(null)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const api = useMemo(() => adminApi(key), [key])
  const load = useCallback(async () => {
    if (!key) return
    try {
      const params = page === 'Bookings' ? f : page === 'Dashboard' ? {} : { status: 'cancelled' }
      const [s, r] = await Promise.all([api.stats(), api.search(params)])
      setStats(s); setRows(r)
    } catch (e) { setMsg(e.message); if (/unauthorized/i.test(e.message)) setKey('') }
  }, [api, key, page, f])
  useEffect(() => { load() }, [load])
  const run = async (fn) => { setBusy(true); setMsg(''); try { const r = await fn(); if (r?.message) setMsg(r.message) } catch (e) { setMsg(e.message) } setBusy(false) }
  const open = (id) => run(async () => setB(await api.detail(id)))
  const after = async (p) => { const r = await p; setB(await api.detail(b.bookingId)); await load(); return r }
  const cancel = (closure) => {
    const reason = window.prompt(closure ? 'Why is the ropeway not operating?' : 'Cancellation reason')
    if (!reason || !window.confirm(`Cancel ${b.bookingId}${b.status === 'paid' ? ` and refund ${rs(b.amount)} (100%)` : ''}?`)) return
    run(() => after(api.cancel(b.bookingId, closure ? `Ropeway not operational: ${reason}` : reason)))
  }
  const field = (k, props) => <input {...props} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />

  if (!key) return (
    <form className="al" onSubmit={async (e) => {
      e.preventDefault(); setMsg('')
      try {
        const r = await apiRequest('/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(entry) })
        setKey(r.token); setEntry({ email: '', password: '' })
      } catch (error) { setMsg(error.message) }
    }}>
      <style>{CSS}</style><h3>Surkanda Ropeway Admin</h3>
      <input type="email" required placeholder="Email" value={entry.email} onChange={(e) => setEntry({ ...entry, email: e.target.value })} />
      <input type="password" required placeholder="Password" value={entry.password} onChange={(e) => setEntry({ ...entry, password: e.target.value })} />
      {msg && <div className="note">{msg}</div>}
      <button className="btn btn-dark">Log in</button>
    </form>
  )

  return (
    <div className="ad"><style>{CSS + EXTRA}</style>
      <aside><b>Surkanda Admin</b>
        {PAGES.map((p) => <button key={p} className={p === page ? 'on' : ''} onClick={() => { setPage(p); setB(null); setMsg('') }}>{p}</button>)}
        <button onClick={() => window.open('/verify', '_blank')}>Ticket verification</button>
        <button onClick={() => { setKey(''); setStats(null); setRows([]); setB(null) }}>Log out</button>
      </aside>
      <main>
        <h2>{page}</h2>
        {msg && <div className="note" role="status">{msg}</div>}
        {page === 'Booking Control' ? <BookingControl token={key} /> : page === 'Blog' || page === 'FAQ' ? <ContentEditor kind={page.toLowerCase()} token={key} /> : b ? (
          <div className="panel">
            <button className="btn btn-line" onClick={() => setB(null)}>Back</button>
            <h3>{b.bookingId} {tag(b.status)}</h3>
            <p>{b.name} · {b.phone} · {b.email}<br />Booked {new Date(b.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}<br />Visit {b.visitDate} {b.visitTime ? slotLabel(b.visitTime) : '(no time slot)'} · {b.quantity} ticket(s), {b.usedCount || 0} used<br />{rs(b.amount)} · Payment {b.payment?.paymentId || 'none'} · Order {b.payment?.orderId || 'none'} · {b.payment?.method}</p>
            {b.status === 'cancelled' && <p>Reason: {b.cancellation?.reason}<br />Refund {rs(b.cancellation?.refundAmount)}: {b.cancellation?.refundStatus} {b.cancellation?.refundId} {b.cancellation?.refundError}</p>}
            {b.qr && <><img src={b.qr} alt="Ticket QR code" width="160" /><br /><button className="btn btn-line" disabled={busy} onClick={() => run(() => api.pdf(b.bookingId))}>Download ticket PDF</button></>}
            {b.status !== 'cancelled' && b.status !== 'document_rejected' && <p><button className="btn btn-line" disabled={busy} onClick={() => cancel(false)}>Cancel booking</button> <button className="btn btn-dark" disabled={busy} onClick={() => cancel(true)}>Ropeway Not Operational – Full Refund</button></p>}
            {b.cancellation?.refundStatus === 'failed' && <button className="btn btn-dark" disabled={busy} onClick={() => run(() => after(api.retryRefund(b.bookingId)))}>Retry refund</button>}
            <h4>Emails</h4>
            {(b.emails || []).map((m, i) => <p key={i}>{m.type} → {m.to}: {m.status} {m.error}</p>)}
          </div>
        ) : <>
          {page === 'Dashboard' && stats && <>
            <div className="stats">{[['Total bookings', stats.total], ['Paid bookings', stats.paid], ["Today's", stats.todays], ['Upcoming', stats.upcoming], ['Cancelled', stats.cancelled], ['Tickets sold', stats.tickets], ['Revenue', rs(stats.revenue)], ['Refunded', rs(stats.refunds)]].map(([l, v]) => <div className="panel" key={l}>{l}<h3>{v}</h3></div>)}</div>
            <h3>Sales by visit date</h3>
            <div className="tw"><table><tbody>{stats.daily.map((d) => <tr key={d._id}><td>{d._id}</td><td>{d.tickets} tickets</td><td>{rs(d.amount)}</td></tr>)}</tbody></table></div>
            <h3>Recent bookings</h3>
          </>}
          {page === 'Bookings' && <div className="panel filters">
            {field('q', { placeholder: 'Name, mobile, email, Booking ID' })}
            <select value={f.view} onChange={(e) => setF({ ...f, view: e.target.value, visitDate: '' })}><option value="">All Bookings</option><option value="today">Today's Bookings</option><option value="tomorrow">Tomorrow's Bookings</option><option value="date">Select Specific Date</option><option value="upcoming">Upcoming</option><option value="completed">Completed</option></select>
            <select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}><option value="">Any status</option><option value="payment_pending">Unpaid</option><option value="paid">Paid</option><option value="cancelled">Cancelled</option></select>
            {f.view === 'date' && <label>Visit date {field('visitDate', { type: 'date' })}</label>}
            <label>Booked {field('bookedOn', { type: 'date' })}</label>
          </div>}
          {page === 'Bookings' && <p><b>{rows.length}</b> booking(s)</p>}
          <div className="tw"><table>
            <thead><tr>{['Booking ID', 'Customer', 'Mobile', 'Visit date', 'Time slot', 'Qty', 'Amount', 'Status', 'Refund', ''].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{(page === 'Dashboard' ? rows.slice(0, 8) : rows).map((r) => <tr key={r.bookingId}><td>{r.bookingId}</td><td>{r.name}</td><td>{r.phone}</td><td>{r.visitDate}</td><td>{r.visitTime ? slotLabel(r.visitTime) : '-'}</td><td>{r.quantity}</td><td>{rs(r.amount)}</td><td>{tag(r.status)}</td><td>{r.cancellation?.refundStatus}</td><td><button className="btn btn-line" onClick={() => open(r.bookingId)}>View</button></td></tr>)}</tbody>
          </table></div>
          {!rows.length && <p>No bookings found.</p>}
        </>}
      </main>
    </div>
  )
}
