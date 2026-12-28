import { useEffect, useState } from 'react'
import { apiRequest } from '../lib/api.js'

const EMPTY = { title: '', body: '' }
export default function ContentEditor({ kind, token }) {
  const [items, setItems] = useState([])
  const [d, setD] = useState(EMPTY)
  const [msg, setMsg] = useState('')
  const call = (path = '', method = 'GET', body) => apiRequest(`/admin/content/${kind}${path}`, { method, headers: { 'x-admin-api-key': token, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) })
  const load = () => call().then(setItems).catch((e) => setMsg(e.message))
  useEffect(() => { setD(EMPTY); setMsg(''); load() }, [kind])
  const run = async (p) => { try { await p; setD(EMPTY); setMsg('Saved.'); await load() } catch (e) { setMsg(e.message) } }
  return (
    <>
      <form className="panel" onSubmit={(e) => { e.preventDefault(); run(call(d._id ? `/${d._id}` : '', d._id ? 'PUT' : 'POST', d)) }}>
        <input required placeholder={kind === 'faq' ? 'Question' : 'Title'} value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} />
        <textarea required rows="7" placeholder={kind === 'faq' ? 'Answer' : 'Post text'} value={d.body} onChange={(e) => setD({ ...d, body: e.target.value })} />
        <button className="btn btn-dark">{d._id ? 'Update' : 'Add'}</button>
        {d._id && <button type="button" className="btn btn-line" onClick={() => setD(EMPTY)}>Cancel</button>}
        {msg && <span role="status"> {msg}</span>}
      </form>
      {items.map((i) => <div className="panel" key={i._id} style={{ marginTop: 12 }}><b>{i.title}</b><br />
        <button className="btn btn-line" onClick={() => setD(i)}>Edit</button>
        <button className="btn btn-line" onClick={() => window.confirm('Delete this?') && run(call(`/${i._id}`, 'DELETE'))}>Delete</button></div>)}
    </>
  )
}
