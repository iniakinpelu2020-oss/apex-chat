import { useState } from 'react'
import { EMOJI_CATEGORIES } from '../data/initialData'

export function EmojiPicker({ onSelect, compact = false }) {
  const [activeCat, setActiveCat] = useState(EMOJI_CATEGORIES[0].id)
  const current = EMOJI_CATEGORIES.find((c) => c.id === activeCat) || EMOJI_CATEGORIES[0]

  return (
    <div className={`emoji-picker ${compact ? 'compact' : ''}`} onClick={(e) => e.stopPropagation()}>
      <div className="emoji-tabs" role="tablist">
        {EMOJI_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            role="tab"
            aria-selected={activeCat === cat.id}
            className={`emoji-tab ${activeCat === cat.id ? 'active' : ''}`}
            onClick={() => setActiveCat(cat.id)}
            title={cat.label}
          >
            {cat.icon}
          </button>
        ))}
      </div>
      <div className="emoji-cat-label">{current.label}</div>
      <div className="emoji-grid">
        {current.emojis.map((em) => (
          <button
            key={em}
            className="emoji-cell"
            onClick={() => onSelect(em)}
            type="button"
          >
            {em}
          </button>
        ))}
      </div>
    </div>
  )
}
