import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { apiRequest } from '../lib/api.js'

export default function Verify() {
  const code = encodeURIComponent(useSearchParams()[0].get('c') || '')
  const [t, setT] = useState(null)
  const [key, setKey] = useState(() => { try { return localStorage.getItem('staffPin') || '' } catch { return '' } })
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const load = () => apiRequest(`/verify/${code || 'none'}`).then(setT).catch((e) => setMsg(e.message))
  useEffect(() => { load() }, [code])
  const checkIn = async () => {
    setBusy(true); setMsg('')
    try {
      setT(await apiRequest(`/verify/${code}/check-in`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-admin-api-key': key }, body: JSON.stringify({ used: t.used }) }))
      if (/^\d{6,}$/.test(key)) { try { localStorage.setItem('staffPin', key) } catch { /* storage blocked */ } }
      setMsg('One visitor checked in.')
    } catch (e) { setMsg(e.message); await load() }
    setBusy(false)
  }
  if (!code) return (
    <section className="section center container" style={{ maxWidth: 480 }}>
      <h2>Scan a ticket</h2>
      <p>Open your phone camera, scan the QR code on the ticket and open the link.</p>
    </section>
  )
  return (
    <section className="section center container" style={{ maxWidth: 480 }}>
      <h2 style={{ color: t?.result === 'VALID' ? '#1b7f3b' : '#b3261e' }}>{t ? t.result : 'Checking…'}</h2>
      {t?.bookingId && <p>{t.bookingId}<br />{t.visitDate} {t.visitTime}<br />{t.used} of {t.quantity} checked in</p>}
      {t?.result === 'VALID' && <>
        <div className="field"><input type="password" placeholder="Staff PIN" inputMode="numeric" value={key} onChange={(e) => setKey(e.target.value)} /></div>
        <button className="btn btn-primary" onClick={checkIn} disabled={busy || !key}>Check in 1 visitor</button>
      </>}
      {msg && <p role="status">{msg}</p>}
    </section>
  )
}
