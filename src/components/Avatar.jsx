import { Users } from 'lucide-react'
import { getInitials } from '../utils/helpers'

export function Avatar({
  name = '',
  src = null,
  color = '#008069',
  size = 42,
  online = false,
  isGroup = false,
  statusRing = null, // 'unviewed' | 'viewed' | null
  className = '',
}) {
  const fontSize = Math.max(12, Math.round(size * 0.36))

  const ringClass =
    statusRing === 'unviewed'
      ? 'avatar-ring unviewed'
      : statusRing === 'viewed'
        ? 'avatar-ring viewed'
        : ''

  return (
    <div
      className={`avatar-wrap ${ringClass} ${className}`}
      style={{ width: size, height: size }}
    >
      <div
        className="avatar-inner"
        style={{
          backgroundColor: src ? 'var(--bg-active)' : color,
          fontSize,
        }}
      >
        {src ? (
          <img src={src} alt={name} loading="lazy" />
        ) : isGroup ? (
          <Users size={Math.round(size * 0.46)} strokeWidth={2} color="#fff" />
        ) : (
          <span>{getInitials(name)}</span>
        )}
      </div>
      {online && <span className="avatar-online-dot" aria-label="Online" />}
    </div>
  )
}
