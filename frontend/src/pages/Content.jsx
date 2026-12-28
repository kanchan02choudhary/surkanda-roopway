import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Faq } from '../components/Common.jsx'
import { FAQS } from '../data.js'
import { apiRequest } from '../lib/api.js'

function useContent(kind) {
  const [items, setItems] = useState(null)
  useEffect(() => { apiRequest(`/content/${kind}`).then(setItems).catch(() => setItems([])) }, [kind])
  return items
}

export function Blog() {
  const { id } = useParams()
  const items = useContent('blog')
  const post = items?.find((p) => p._id === id)
  return (
    <section className="section container" style={{ maxWidth: 800 }}>
      <h2>{post ? post.title : 'Blog'}</h2>
      {!items && <p>Loading…</p>}
      {post && <p style={{ whiteSpace: 'pre-line' }}>{post.body}</p>}
      {id ? <p><Link to="/blog">All posts</Link></p> : items?.map((p) => <p key={p._id}><Link to={`/blog/${p._id}`}><b>{p.title}</b></Link><br />{p.body.slice(0, 160)}</p>)}
      {items && !items.length && <p>No posts yet.</p>}
    </section>
  )
}

export function FaqPage() {
  const items = useContent('faq')
  return (
    <section className="section container" style={{ maxWidth: 800 }}>
      <h2>Frequently Asked Questions</h2>
      <Faq items={[...FAQS, ...(items || []).map((f) => ({ q: f.title, a: f.body }))]} />
    </section>
  )
}
