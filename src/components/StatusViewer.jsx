import { useState, useEffect, useCallback } from 'react'
import { X, ChevronLeft, ChevronRight, Pause, Play, SendHorizontal } from 'lucide-react'
import { Avatar } from './Avatar'
import { formatChatListTime } from '../utils/helpers'

const DURATION_MS = 6000

export function StatusViewer({ status, onClose, onReply }) {
  const [state, setState] = useState({ statusId: status?.id || null, index: 0, progress: 0 })
  const [paused, setPaused] = useState(false)
  const [replyText, setReplyText] = useState('')

  const statusId = status?.id || null
  const index = state.statusId === statusId ? state.index : 0
  const progress = state.statusId === statusId ? state.progress : 0
  const item = status?.items?.[index]

  const setIndex = useCallback(
    (updater) =>
      setState((prev) => {
        const curIdx = prev.statusId === statusId ? prev.index : 0
        const nextIdx = typeof updater === 'function' ? updater(curIdx) : updater
        return { statusId, index: nextIdx, progress: 0 }
      }),
    [statusId]
  )

  const setProgress = useCallback(
    (updater) =>
      setState((prev) => {
        const curIdx = prev.statusId === statusId ? prev.index : 0
        const curProg = prev.statusId === statusId ? prev.progress : 0
        const nextProg = typeof updater === 'function' ? updater(curProg) : updater
        return { statusId, index: curIdx, progress: nextProg }
      }),
    [statusId]
  )

  useEffect(() => {
    if (!status || paused) return
    const tick = 60
    const timer = setInterval(() => {
      setProgress((prev) => {
        const next = prev + (tick / DURATION_MS) * 100
        if (next >= 100) {
          if (index < status.items.length - 1) {
            setIndex((i) => i + 1)
            return 0
          }
          onClose()
          return 100
        }
        return next
      })
    }, tick)
    return () => clearInterval(timer)
  }, [status, index, paused, onClose, setIndex, setProgress])

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight' && index < status.items.length - 1) {
        setIndex((i) => i + 1)
        setProgress(0)
      }
      if (e.key === 'ArrowLeft' && index > 0) {
        setIndex((i) => i - 1)
        setProgress(0)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [index, status, onClose, setIndex, setProgress])

  if (!status || !item) return null

  const goPrev = () => {
    if (index > 0) {
      setIndex((i) => i - 1)
      setProgress(0)
    }
  }

  const goNext = () => {
    if (index < status.items.length - 1) {
      setIndex((i) => i + 1)
      setProgress(0)
    } else {
      onClose()
    }
  }

  const handleSendReply = (e) => {
    e.preventDefault()
    if (!replyText.trim()) return
    onReply(status.contactId, replyText.trim())
    setReplyText('')
    onClose()
  }

  return (
    <div className="status-viewer-backdrop" role="dialog" aria-modal="true" aria-label="Status update">
      <div className="status-viewer-stage">
        {/* Progress segments */}
        <div className="status-progress-row">
          {status.items.map((it, idx) => (
            <div key={it.id} className="status-progress-track">
              <div
                className="status-progress-fill"
                style={{
                  width: idx < index ? '100%' : idx === index ? `${progress}%` : '0%',
                }}
              />
            </div>
          ))}
        </div>

        {/* Top bar */}
        <div className="status-viewer-head">
          <div className="status-head-user">
            <Avatar
              name={status.name}
              src={status.avatarUrl}
              color={status.avatarColor}
              size={38}
            />
            <div>
              <div className="status-head-name">{status.name}</div>
              <div className="status-head-time">{formatChatListTime(item.timestamp)}</div>
            </div>
          </div>
          <div className="status-head-btns">
            <button
              className="status-ctrl-btn"
              onClick={() => setPaused((p) => !p)}
              aria-label={paused ? 'Play' : 'Pause'}
            >
              {paused ? <Play size={18} /> : <Pause size={18} />}
            </button>
            <button className="status-ctrl-btn" onClick={onClose} aria-label="Close status">
              <X size={21} />
            </button>
          </div>
        </div>

        {/* Main story content */}
        <div
          className="status-viewer-content"
          style={item.type === 'text' ? { background: item.bg } : undefined}
        >
          {item.type === 'image' ? (
            <img src={item.imageUrl} alt={item.caption || 'Status photo'} />
          ) : (
            <div className="status-text-slide">{item.text}</div>
          )}

          {item.type === 'image' && item.caption && (
            <div className="status-caption-bar">{item.caption}</div>
          )}

          <button
            className="status-nav-btn left"
            onClick={goPrev}
            disabled={index === 0}
            aria-label="Previous status"
          >
            <ChevronLeft size={26} />
          </button>
          <button
            className="status-nav-btn right"
            onClick={goNext}
            aria-label="Next status"
          >
            <ChevronRight size={26} />
          </button>
        </div>

        {/* Reply input (only for other contacts) */}
        {status.contactId !== 'me' && (
          <form className="status-reply-form" onSubmit={handleSendReply}>
            <input
              type="text"
              value={replyText}
              onFocus={() => setPaused(true)}
              onBlur={() => setPaused(false)}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder={`Reply to ${status.name.split(' ')[0]}...`}
            />
            <button type="submit" className="send-fab" aria-label="Send status reply">
              <SendHorizontal size={18} />
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
