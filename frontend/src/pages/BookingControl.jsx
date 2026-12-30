import { useEffect, useState } from 'react'
import { apiRequest } from '../lib/api.js'

export default function BookingControl({ token }) {
  const [s, setS] = useState(null)
  const [reason, setReason] = useState('Bookings are closed due to bad weather.')
  const [msg, setMsg] = useState('')
  const call = (body) => apiRequest('/admin/booking-status', { method: body ? 'PUT' : 'GET', headers: { 'x-admin-api-key': token, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) })
    .then((r) => { setS(r); setMsg('') }).catch((e) => setMsg(e.message))
  useEffect(() => { call() }, [])
  if (!s) return <p>{msg || 'Loading…'}</p>
  return (
    <div className="panel">
      <h3>{s.closed ? '🔴 Booking Closed' : '🟢 Booking Open'}</h3>
      {s.closed ? <p>{s.message}</p> : <>
        <select value={reason} onChange={(e) => setReason(e.target.value)}>{['bad weather', 'heavy wind', 'heavy snowfall', 'a technical problem', 'maintenance'].map((r) => <option key={r} value={`Bookings are closed due to ${r}.`}>{r}</option>)}</select>
        <p><input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Closure message" /></p>
      </>}
      <button className="btn btn-dark" onClick={() => window.confirm(s.closed ? 'Open bookings?' : 'Close bookings?') && call({ closed: !s.closed, message: reason })}>{s.closed ? 'Open booking' : 'Close booking'}</button>
      {msg && <p role="alert">{msg}</p>}
    </div>
  )
}
