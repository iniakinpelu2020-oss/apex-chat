import { useState, useEffect, useRef } from 'react'
import {
  ChevronDown,
  Reply,
  Smile,
  Star,
  Pencil,
  Forward,
  Copy,
  Trash2,
  Play,
  Pause,
  FileText,
  Download,
  Phone,
  Video,
  Ban,
  Check,
} from 'lucide-react'
import { Ticks } from './Ticks'
import { EmojiPicker } from './EmojiPicker'
import { QUICK_REACTIONS } from '../data/initialData'
import {
  formatTime,
  formatDuration,
  isEmojiOnly,
  SENDER_COLORS,
} from '../utils/helpers'

function renderHighlightedText(text, searchQuery) {
  if (!text) return null
  const urlRegex = /(https?:\/\/[^\s]+)/g
  const parts = text.split(urlRegex)

  const highlightString = (str, keyPrefix) => {
    if (!searchQuery || !searchQuery.trim()) return str
    const q = searchQuery.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const rx = new RegExp(`(${q})`, 'gi')
    return str.split(rx).map((piece, idx) =>
      rx.test(piece) ? (
        <mark key={`${keyPrefix}_${idx}`} className="search-mark">
          {piece}
        </mark>
      ) : (
        piece
      )
    )
  }

  return parts.map((part, idx) => {
    if (/^https?:\/\//.test(part)) {
      return (
        <a key={idx} href={part} target="_blank" rel="noopener noreferrer">
          {highlightString(part, `u${idx}`)}
        </a>
      )
    }
    return <span key={idx}>{highlightString(part, `t${idx}`)}</span>
  })
}

function getSenderColor(senderId) {
  let sum = 0
  for (let i = 0; i < senderId.length; i++) sum += senderId.charCodeAt(i)
  return SENDER_COLORS[sum % SENDER_COLORS.length]
}

export function MessageBubble({
  message,
  isGroup,
  showTail,
  senderName,
  quotedMessage,
  quotedSenderName,
  searchQuery,
  isCurrentMatch,
  isFlashing,
  showReadReceipts,
  onReply,
  onReact,
  onStar,
  onEdit,
  onForward,
  onCopy,
  onDelete,
  onVotePoll,
  onJumpToMessage,
  onOpenImage,
  onDownloadDoc,
}) {
  const isOut = message.senderId === 'me'
  const [menuOpen, setMenuOpen] = useState(false)
  const [reactOpen, setReactOpen] = useState(false)
  const [fullEmojiOpen, setFullEmojiOpen] = useState(false)
  const [isPlaying, setIsPlaying] = useState(false)
  const [playProgress, setPlayProgress] = useState(0)
  const playTimerRef = useRef(null)
  const menuRef = useRef(null)

  useEffect(() => {
    if (!menuOpen && !reactOpen && !fullEmojiOpen) return
    const close = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false)
        setReactOpen(false)
        setFullEmojiOpen(false)
      }
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [menuOpen, reactOpen, fullEmojiOpen])

  useEffect(() => {
    if (!isPlaying) return
    const totalMs = (message.duration || 12) * 1000
    const start = Date.now() - playProgress * totalMs
    playTimerRef.current = setInterval(() => {
      const elapsed = Date.now() - start
      const next = elapsed / totalMs
      if (next >= 1) {
        setIsPlaying(false)
        setPlayProgress(0)
        clearInterval(playTimerRef.current)
      } else {
        setPlayProgress(next)
      }
    }, 60)
    return () => clearInterval(playTimerRef.current)
  }, [isPlaying, message.duration]) // eslint-disable-line react-hooks/exhaustive-deps

  // Call system event chip
  if (message.type === 'call') {
    return (
      <div className="system-pill call-pill" id={`msg-${message.id}`}>
        {message.callType === 'video' ? <Video size={13} /> : <Phone size={13} />}
        <span>{message.text}</span>
        <span className="system-pill-time tabular-nums">{formatTime(message.timestamp)}</span>
      </div>
    )
  }

  const emojiOnly =
    !message.deleted && message.type === 'text' && isEmojiOnly(message.text)

  const totalVotes =
    message.type === 'poll'
      ? new Set(message.options.flatMap((o) => o.votes)).size
      : 0

  const reactionList = message.reactions || []

  return (
    <div
      id={`msg-${message.id}`}
      className={`msg-row ${isOut ? 'out' : 'in'} ${showTail ? 'with-tail' : ''} ${
        isFlashing ? 'flash' : ''
      } ${isCurrentMatch ? 'current-match' : ''} ${
        reactionList.length > 0 ? 'has-reactions' : ''
      }`}
    >
      <div className={`msg-bubble-zone ${isOut ? 'out' : 'in'}`} ref={menuRef}>
        <div
          className={`msg-bubble ${isOut ? 'out' : 'in'} ${
            showTail ? 'tail' : ''
          } ${emojiOnly ? 'jumbo-emoji' : ''} ${
            message.type === 'image' && !message.deleted ? 'media-bubble' : ''
          }`}
        >
          {/* Quick hover actions */}
          {!message.deleted && (
            <div className={`msg-hover-actions ${isOut ? 'left' : 'right'}`}>
              <button
                className="msg-action-pill"
                onClick={() => {
                  setReactOpen((v) => !v)
                  setMenuOpen(false)
                  setFullEmojiOpen(false)
                }}
                title="React"
                aria-label="React to message"
              >
                <Smile size={15} />
              </button>
              <button
                className="msg-action-pill"
                onClick={() => onReply(message)}
                title="Reply"
                aria-label="Reply to message"
              >
                <Reply size={15} />
              </button>
              <button
                className="msg-action-pill"
                onClick={() => {
                  setMenuOpen((v) => !v)
                  setReactOpen(false)
                  setFullEmojiOpen(false)
                }}
                title="More"
                aria-label="Message options"
              >
                <ChevronDown size={15} />
              </button>
            </div>
          )}

          {/* Quick Reaction Bar */}
          {reactOpen && (
            <div className={`quick-react-bar ${isOut ? 'right' : 'left'}`}>
              {QUICK_REACTIONS.map((emoji) => (
                <button
                  key={emoji}
                  className="quick-react-btn"
                  onClick={() => {
                    onReact(message.id, emoji)
                    setReactOpen(false)
                  }}
                >
                  {emoji}
                </button>
              ))}
              <button
                className="quick-react-btn more"
                onClick={() => {
                  setReactOpen(false)
                  setFullEmojiOpen(true)
                }}
                aria-label="More emojis"
              >
                +
              </button>
            </div>
          )}

          {fullEmojiOpen && (
            <div className={`inline-emoji-popover ${isOut ? 'right' : 'left'}`}>
              <EmojiPicker
                compact
                onSelect={(em) => {
                  onReact(message.id, em)
                  setFullEmojiOpen(false)
                }}
              />
            </div>
          )}

          {/* Context Menu */}
          {menuOpen && (
            <div className={`dropdown-menu msg-dropdown ${isOut ? 'right' : 'left'}`} role="menu">
              <button
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false)
                  onReply(message)
                }}
              >
                <Reply size={15} /> Reply
              </button>
              <button
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false)
                  setReactOpen(true)
                }}
              >
                <Smile size={15} /> React
              </button>
              <button
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false)
                  onStar(message.id)
                }}
              >
                <Star size={15} /> {message.starred ? 'Unstar' : 'Star'}
              </button>
              {isOut && message.type === 'text' && (
                <button
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false)
                    onEdit(message)
                  }}
                >
                  <Pencil size={15} /> Edit
                </button>
              )}
              <button
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false)
                  onForward(message)
                }}
              >
                <Forward size={15} /> Forward
              </button>
              {message.type === 'text' && (
                <button
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false)
                    onCopy(message.text)
                  }}
                >
                  <Copy size={15} /> Copy
                </button>
              )}
              <button
                role="menuitem"
                className="danger"
                onClick={() => {
                  setMenuOpen(false)
                  onDelete(message.id, isOut)
                }}
              >
                <Trash2 size={15} /> Delete
              </button>
            </div>
          )}

          {/* Group sender name */}
          {isGroup && !isOut && showTail && !message.deleted && (
            <div
              className="msg-sender-name"
              style={{ color: getSenderColor(message.senderId) }}
            >
              {senderName}
            </div>
          )}

          {/* Deleted placeholder */}
          {message.deleted ? (
            <div className="msg-deleted">
              <Ban size={14} />
              <span>{isOut ? 'You deleted this message' : 'This message was deleted'}</span>
              <span className="msg-meta inline">
                <span className="tabular-nums">{formatTime(message.timestamp)}</span>
              </span>
            </div>
          ) : (
            <>
              {/* Quoted reply block */}
              {quotedMessage && (
                <button
                  className="quoted-block"
                  style={{
                    borderLeftColor:
                      quotedMessage.senderId === 'me'
                        ? 'var(--accent)'
                        : getSenderColor(quotedMessage.senderId),
                  }}
                  onClick={() => onJumpToMessage(quotedMessage.id)}
                >
                  <span
                    className="quoted-sender"
                    style={{
                      color:
                        quotedMessage.senderId === 'me'
                          ? 'var(--accent-strong)'
                          : getSenderColor(quotedMessage.senderId),
                    }}
                  >
                    {quotedMessage.senderId === 'me' ? 'You' : quotedSenderName}
                  </span>
                  <span className="quoted-text">
                    {quotedMessage.deleted
                      ? 'Deleted message'
                      : quotedMessage.type === 'image'
                        ? `Photo${quotedMessage.caption ? ` · ${quotedMessage.caption}` : ''}`
                        : quotedMessage.type === 'audio'
                          ? `Voice message (${formatDuration(quotedMessage.duration || 12)})`
                          : quotedMessage.type === 'document'
                            ? quotedMessage.fileName
                            : quotedMessage.type === 'poll'
                              ? `Poll: ${quotedMessage.question}`
                              : quotedMessage.text}
                  </span>
                </button>
              )}

              {/* Forwarded indicator */}
              {message.forwarded && (
                <div className="msg-forwarded">
                  <Forward size={12} /> Forwarded
                </div>
              )}

              {/* Message body by type */}
              {message.type === 'text' && (
                <div className={`msg-text ${emojiOnly ? 'jumbo' : ''}`}>
                  {renderHighlightedText(message.text, searchQuery)}
                  <span className="msg-meta-spacer" aria-hidden="true" />
                </div>
              )}

              {message.type === 'image' && (
                <div className="msg-image-wrap">
                  <button
                    className="msg-image-btn"
                    onClick={() => onOpenImage(message.imageUrl, message.caption)}
                    aria-label="Open photo preview"
                  >
                    <img src={message.imageUrl} alt={message.caption || 'Shared photo'} />
                  </button>
                  {message.caption && (
                    <div className="msg-caption">
                      {renderHighlightedText(message.caption, searchQuery)}
                      <span className="msg-meta-spacer" aria-hidden="true" />
                    </div>
                  )}
                </div>
              )}

              {message.type === 'audio' && (
                <div className="msg-audio">
                  <button
                    className="audio-play-btn"
                    onClick={() => setIsPlaying((p) => !p)}
                    aria-label={isPlaying ? 'Pause voice note' : 'Play voice note'}
                  >
                    {isPlaying ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
                  </button>
                  <div className="audio-body">
                    <div className="audio-waveform" aria-hidden="true">
                      {(message.waveform || []).map((h, i, arr) => {
                        const filled = i / arr.length < playProgress
                        return (
                          <span
                            key={i}
                            className={`wave-bar ${filled ? 'filled' : ''}`}
                            style={{ height: `${Math.max(18, Math.round(h * 0.28))}px` }}
                          />
                        )
                      })}
                    </div>
                    <div className="audio-time tabular-nums">
                      {formatDuration(
                        isPlaying
                          ? playProgress * (message.duration || 12)
                          : message.duration || 12
                      )}
                    </div>
                  </div>
                </div>
              )}

              {message.type === 'document' && (
                <button
                  className="msg-doc-card"
                  onClick={() => onDownloadDoc(message.fileName)}
                >
                  <div className="doc-icon-box">
                    <FileText size={22} />
                  </div>
                  <div className="doc-info">
                    <div className="doc-name">{message.fileName}</div>
                    <div className="doc-meta">
                      {message.fileSize || '240 KB'}
                      {message.filePages ? ` · ${message.filePages}` : ''}
                    </div>
                  </div>
                  <Download size={18} className="doc-dl-icon" />
                </button>
              )}

              {message.type === 'poll' && (
                <div className="msg-poll">
                  <div className="poll-question">{message.question}</div>
                  <div className="poll-options">
                    {message.options.map((opt) => {
                      const votedByMe = opt.votes.includes('me')
                      const pct =
                        totalVotes > 0
                          ? Math.round((opt.votes.length / totalVotes) * 100)
                          : 0
                      return (
                        <button
                          key={opt.id}
                          className={`poll-option ${votedByMe ? 'voted' : ''}`}
                          onClick={() => onVotePoll(message.id, opt.id)}
                        >
                          <div className="poll-option-top">
                            <span className={`poll-radio ${votedByMe ? 'checked' : ''}`}>
                              {votedByMe && <Check size={11} strokeWidth={3} />}
                            </span>
                            <span className="poll-opt-text">{opt.text}</span>
                            <span className="poll-opt-count tabular-nums">
                              {opt.votes.length}
                            </span>
                          </div>
                          <div className="poll-bar-track">
                            <div
                              className="poll-bar-fill"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </button>
                      )
                    })}
                  </div>
                  <div className="poll-footer">
                    {totalVotes} vote{totalVotes === 1 ? '' : 's'}
                  </div>
                </div>
              )}

              {/* Timestamp & ticks */}
              <div
                className={`msg-meta ${
                  message.type === 'image' && !message.caption ? 'overlay' : ''
                }`}
              >
                {message.starred && <Star size={11} fill="currentColor" className="star-icon" />}
                {message.edited && <span className="edited-tag">Edited</span>}
                <span className="tabular-nums">{formatTime(message.timestamp)}</span>
                {isOut && (
                  <Ticks
                    status={
                      !showReadReceipts && message.status === 'read'
                        ? 'delivered'
                        : message.status
                    }
                    size={15}
                  />
                )}
              </div>
            </>
          )}
        </div>

        {/* Reactions pill row */}
        {!message.deleted && reactionList.length > 0 && (
          <div className={`msg-reactions ${isOut ? 'out' : 'in'}`}>
            {reactionList.map((r) => (
              <button
                key={r.emoji}
                className={`reaction-chip ${r.by.includes('me') ? 'mine' : ''}`}
                onClick={() => onReact(message.id, r.emoji)}
                title="Click to toggle reaction"
              >
                <span>{r.emoji}</span>
                {r.by.length > 1 && <span className="tabular-nums">{r.by.length}</span>}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
