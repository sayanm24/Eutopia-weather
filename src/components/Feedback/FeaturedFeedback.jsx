import { useEffect, useState } from 'react'
import { Star } from 'lucide-react'
import { loadFeatured, ratingWord } from '../../services/feedback.js'
import { firebaseEnabled } from '../../services/firebase.js'

/** "What people say": feedback the admin featured (bug #58). Hidden when there is none. */
export default function FeaturedFeedback() {
  const [items, setItems] = useState([])
  useEffect(() => {
    if (!firebaseEnabled) return undefined
    let live = true
    loadFeatured().then((list) => { if (live) setItems(list) }).catch(() => {})
    return () => { live = false }
  }, [])
  if (!items.length) return null
  return (
    <section className="fb-featured" aria-labelledby="fb-featured-title">
      <h2 id="fb-featured-title">What people say</h2>
      <div className="fb-cards">
        {items.map((f) => (
          <figure key={f.id} className="fb-card glass">
            <div className="fb-card-rating" aria-label={`${f.rating} of 5 — ${ratingWord(f.rating)}`}>
              {[1, 2, 3, 4, 5].map((v) => <Star key={v} size={14} className={v <= f.rating ? 'on' : ''} aria-hidden="true" />)}
              <span>{ratingWord(f.rating)}</span>
            </div>
            <blockquote>{f.message}</blockquote>
            <figcaption>{[f.name || 'A EUTOPIA user', f.city].filter(Boolean).join(', ')}{f.month ? ` · ${f.month}` : ''}</figcaption>
          </figure>
        ))}
      </div>
    </section>
  )
}
