import { useState, useRef, useEffect } from 'react'
import {
  Smile,
  Paperclip,
  Mic,
  SendHorizontal,
  X,
  Image as ImageIcon,
  FileText,
  BarChart3,
  Trash2,
} from 'lucide-react'
import { EmojiPicker } from './EmojiPicker'
import { formatDuration } from '../utils/helpers'

export function Composer({
  value,
  onChange,
  onSendText,
  onSendImage,
  onSendDocument,
  onSendAudio,
  onOpenPollModal,
  replyTo,
  replySenderName,
  editingMessage,
  onCancelReplyOrEdit,
  enterToSend,
}) {
  const [emojiOpen, setEmojiOpen] = useState(false)
  const [attachOpen, setAttachOpen] = useState(false)
  const [recording, setRecording] = useState(false)
  const [recSeconds, setRecSeconds] = useState(0)

  const textareaRef = useRef(null)
  const imageInputRef = useRef(null)
  const docInputRef = useRef(null)
  const popZoneRef = useRef(null)
  const recTimerRef = useRef(null)

  // Auto-grow textarea height smoothly
  useEffect(() => {
    const el = textareaRef.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${Math.min(el.scrollHeight, 124)}px`
  }, [value])

  // Focus when entering reply or edit mode
  useEffect(() => {
    if (replyTo || editingMessage) {
      textareaRef.current?.focus()
    }
  }, [replyTo, editingMessage])

  useEffect(() => {
    const close = (e) => {
      if (popZoneRef.current && !popZoneRef.current.contains(e.target)) {
        setEmojiOpen(false)
        setAttachOpen(false)
      }
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  useEffect(() => {
    if (!recording) {
      clearInterval(recTimerRef.current)
      return
    }
    const start = Date.now()
    recTimerRef.current = setInterval(() => {
      setRecSeconds(Math.floor((Date.now() - start) / 1000))
    }, 250)
    return () => clearInterval(recTimerRef.current)
  }, [recording])

  const handleSubmit = () => {
    if (!value.trim()) return
    onSendText(value.trim())
    setEmojiOpen(false)
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && enterToSend && !e.shiftKey) {
      e.preventDefault()
      handleSubmit()
    }
    if (e.key === 'Escape' && (replyTo || editingMessage)) {
      onCancelReplyOrEdit()
    }
  }

  const handleImagePicked = (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      onSendImage(reader.result, file.name.replace(/\.[^.]+$/, ''))
    }
    reader.readAsDataURL(file)
    setAttachOpen(false)
  }

  const handleDocPicked = (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const sizeKb = Math.max(1, Math.round(file.size / 1024))
    const fileSize = sizeKb > 1024 ? `${(sizeKb / 1024).toFixed(1)} MB` : `${sizeKb} KB`
    onSendDocument(file.name, fileSize)
    setAttachOpen(false)
  }

  const handleSendRecording = () => {
    const dur = Math.max(2, recSeconds)
    setRecording(false)
    setRecSeconds(0)
    onSendAudio(dur)
  }

  const handleCancelRecording = () => {
    setRecording(false)
    setRecSeconds(0)
  }

  return (
    <div className="composer-container" ref={popZoneRef}>
      {(replyTo || editingMessage) && (
        <div className="composer-banner">
          <div className="banner-accent" />
          <div className="banner-body">
            <div className="banner-title">
              {editingMessage
                ? 'Editing message'
                : `Replying to ${replyTo.senderId === 'me' ? 'yourself' : replySenderName}`}
            </div>
            <div className="banner-text">
              {editingMessage
                ? editingMessage.text
                : replyTo.type === 'image'
                  ? `Photo${replyTo.caption ? ` · ${replyTo.caption}` : ''}`
                  : replyTo.type === 'audio'
                    ? `Voice message (${formatDuration(replyTo.duration || 12)})`
                    : replyTo.type === 'document'
                      ? replyTo.fileName
                      : replyTo.type === 'poll'
                        ? `Poll: ${replyTo.question}`
                        : replyTo.text}
            </div>
          </div>
          <button
            className="icon-btn small"
            onClick={onCancelReplyOrEdit}
            aria-label="Cancel"
          >
            <X size={18} />
          </button>
        </div>
      )}

      {emojiOpen && (
        <div className="composer-popover emoji-anchor">
          <EmojiPicker
            onSelect={(em) => {
              onChange(value + em)
              textareaRef.current?.focus()
            }}
          />
        </div>
      )}

      {attachOpen && (
        <div className="composer-popover attach-menu">
          <button
            className="attach-item"
            onClick={() => imageInputRef.current?.click()}
          >
            <span className="attach-icon photo">
              <ImageIcon size={18} />
            </span>
            <span>Photos & videos</span>
          </button>
          <button
            className="attach-item"
            onClick={() => docInputRef.current?.click()}
          >
            <span className="attach-icon doc">
              <FileText size={18} />
            </span>
            <span>Document</span>
          </button>
          <button
            className="attach-item"
            onClick={() => {
              setAttachOpen(false)
              onOpenPollModal()
            }}
          >
            <span className="attach-icon poll">
              <BarChart3 size={18} />
            </span>
            <span>Poll</span>
          </button>
        </div>
      )}

      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={handleImagePicked}
      />
      <input
        ref={docInputRef}
        type="file"
        accept=".pdf,.doc,.docx,.txt,.csv,.xlsx,.zip,.json,.md"
        className="sr-only"
        onChange={handleDocPicked}
      />

      {recording ? (
        <div className="recording-bar">
          <button
            className="icon-btn danger-hover"
            onClick={handleCancelRecording}
            title="Discard recording"
            aria-label="Discard voice note"
          >
            <Trash2 size={20} />
          </button>
          <div className="rec-status">
            <span className="rec-dot" />
            <span className="rec-timer tabular-nums">{formatDuration(recSeconds)}</span>
            <div className="rec-wave" aria-hidden="true">
              {Array.from({ length: 18 }).map((_, i) => (
                <span
                  key={i}
                  className="rec-wave-bar"
                  style={{
                    animationDelay: `${(i % 6) * 0.1}s`,
                  }}
                />
              ))}
            </div>
          </div>
          <button
            id="btn-send-voice"
            className="send-fab"
            onClick={handleSendRecording}
            title="Send voice note"
            aria-label="Send voice note"
          >
            <SendHorizontal size={19} />
          </button>
        </div>
      ) : (
        <div className="composer-bar">
          <button
            id="btn-emoji-toggle"
            className={`icon-btn ${emojiOpen ? 'active' : ''}`}
            onClick={() => {
              setEmojiOpen((v) => !v)
              setAttachOpen(false)
            }}
            title="Emoji"
            aria-label="Insert emoji"
          >
            <Smile size={22} strokeWidth={1.85} />
          </button>

          <button
            id="btn-attach-toggle"
            className={`icon-btn ${attachOpen ? 'active' : ''}`}
            onClick={() => {
              setAttachOpen((v) => !v)
              setEmojiOpen(false)
            }}
            title="Attach"
            aria-label="Attach file or poll"
          >
            <Paperclip size={20} strokeWidth={1.85} />
          </button>

          <div className="composer-input-wrap">
            <textarea
              ref={textareaRef}
              id="message-composer-input"
              rows={1}
              value={value}
              onChange={(e) => onChange(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={editingMessage ? 'Edit your message' : 'Type a message'}
              aria-label="Type a message"
            />
          </div>

          {value.trim() ? (
            <button
              id="btn-send-message"
              className="send-fab"
              onClick={handleSubmit}
              title="Send"
              aria-label="Send message"
            >
              <SendHorizontal size={19} />
            </button>
          ) : (
            <button
              id="btn-record-voice"
              className="icon-btn"
              onClick={() => {
                setEmojiOpen(false)
                setAttachOpen(false)
                setRecording(true)
              }}
              title="Voice message"
              aria-label="Record voice message"
            >
              <Mic size={21} strokeWidth={1.85} />
            </button>
          )}
        </div>
      )}
    </div>
  )
}
