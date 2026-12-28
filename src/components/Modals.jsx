import { useState } from 'react'
import { X, Search, Check, Plus, SendHorizontal } from 'lucide-react'
import { Avatar } from './Avatar'
import { STATUS_GRADIENTS } from '../data/initialData'

export function NewChatModal({
  open,
  mode, // 'direct' | 'group'
  contacts,
  onClose,
  onStartDirectChat,
  onCreateGroup,
}) {
  const [query, setQuery] = useState('')
  const [groupName, setGroupName] = useState('')
  const [selectedIds, setSelectedIds] = useState([])

  if (!open) return null

  const filtered = contacts.filter(
    (c) =>
      c.name.toLowerCase().includes(query.trim().toLowerCase()) ||
      c.about.toLowerCase().includes(query.trim().toLowerCase())
  )

  const toggleMember = (id) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    )
  }

  const handleCreateGroup = () => {
    if (!groupName.trim() || selectedIds.length === 0) return
    onCreateGroup(groupName.trim(), selectedIds)
    setGroupName('')
    setSelectedIds([])
    setQuery('')
    onClose()
  }

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <header className="modal-header">
          <h3>{mode === 'group' ? 'New group' : 'New chat'}</h3>
          <button className="icon-btn small" onClick={onClose} aria-label="Close modal">
            <X size={19} />
          </button>
        </header>

        <div className="modal-body">
          {mode === 'group' && (
            <input
              type="text"
              className="modal-text-input"
              placeholder="Group name (e.g. Weekend Trip)"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              maxLength={40}
              autoFocus
            />
          )}

          <div className="search-input-box compact modal-search">
            <Search size={15} className="search-icon" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search contacts..."
              autoFocus={mode !== 'group'}
            />
          </div>

          <div className="modal-list">
            {filtered.map((contact) => {
              const picked = selectedIds.includes(contact.id)
              return (
                <button
                  key={contact.id}
                  className={`modal-list-item ${picked ? 'selected' : ''}`}
                  onClick={() => {
                    if (mode === 'group') {
                      toggleMember(contact.id)
                    } else {
                      onStartDirectChat(contact.id)
                      setQuery('')
                      onClose()
                    }
                  }}
                >
                  <Avatar
                    name={contact.name}
                    src={contact.avatarUrl}
                    color={contact.avatarColor}
                    size={40}
                    online={contact.online}
                  />
                  <div className="chat-row-body">
                    <div className="channel-title">{contact.name}</div>
                    <div className="status-sub">{contact.about}</div>
                  </div>
                  {mode === 'group' && (
                    <span className={`check-circle ${picked ? 'checked' : ''}`}>
                      {picked && <Check size={13} strokeWidth={3} />}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </div>

        {mode === 'group' && (
          <footer className="modal-footer">
            <span className="status-sub">
              {selectedIds.length} member{selectedIds.length === 1 ? '' : 's'} selected
            </span>
            <button
              className="primary-btn"
              disabled={!groupName.trim() || selectedIds.length === 0}
              onClick={handleCreateGroup}
            >
              Create group
            </button>
          </footer>
        )}
      </div>
    </div>
  )
}

export function PollModal({ open, onClose, onCreatePoll }) {
  const [question, setQuestion] = useState('')
  const [options, setOptions] = useState(['', ''])

  if (!open) return null

  const updateOpt = (idx, val) => {
    setOptions((prev) => prev.map((o, i) => (i === idx ? val : o)))
  }

  const cleanOptions = options.map((o) => o.trim()).filter(Boolean)

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!question.trim() || cleanOptions.length < 2) return
    onCreatePoll(question.trim(), cleanOptions)
    setQuestion('')
    setOptions(['', ''])
    onClose()
  }

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <form className="modal-card" onClick={(e) => e.stopPropagation()} onSubmit={handleSubmit}>
        <header className="modal-header">
          <h3>Create poll</h3>
          <button type="button" className="icon-btn small" onClick={onClose} aria-label="Close">
            <X size={19} />
          </button>
        </header>

        <div className="modal-body poll-modal-body">
          <label className="profile-label">Question</label>
          <input
            type="text"
            className="modal-text-input"
            placeholder="Ask a question..."
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={120}
            autoFocus
          />

          <label className="profile-label" style={{ marginTop: 10 }}>Options</label>
          {options.map((opt, idx) => (
            <input
              key={idx}
              type="text"
              className="modal-text-input"
              placeholder={`Option ${idx + 1}`}
              value={opt}
              onChange={(e) => updateOpt(idx, e.target.value)}
              maxLength={80}
            />
          ))}
          {options.length < 5 && (
            <button
              type="button"
              className="text-btn add-opt-btn"
              onClick={() => setOptions((prev) => [...prev, ''])}
            >
              <Plus size={15} /> Add option
            </button>
          )}
        </div>

        <footer className="modal-footer">
          <button type="button" className="ghost-btn" onClick={onClose}>
            Cancel
          </button>
          <button
            type="submit"
            className="primary-btn"
            disabled={!question.trim() || cleanOptions.length < 2}
          >
            Send poll
          </button>
        </footer>
      </form>
    </div>
  )
}

export function ForwardModal({ message, chats, onClose, onConfirmForward }) {
  if (!message) return null

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <header className="modal-header">
          <h3>Forward message to</h3>
          <button className="icon-btn small" onClick={onClose} aria-label="Close">
            <X size={19} />
          </button>
        </header>
        <div className="modal-body">
          <div className="modal-list">
            {chats.map((c) => (
              <button
                key={c.id}
                className="modal-list-item"
                onClick={() => {
                  onConfirmForward(c.id, message)
                  onClose()
                }}
              >
                <Avatar
                  name={c.name}
                  src={c.avatarUrl}
                  color={c.avatarColor}
                  size={40}
                  isGroup={c.type === 'group'}
                />
                <div className="chat-row-body">
                  <div className="channel-title">{c.name}</div>
                </div>
                <SendHorizontal size={16} className="accent-icon" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

export function StatusComposerModal({ open, onClose, onPost }) {
  const [text, setText] = useState('')
  const [bgIdx, setBgIdx] = useState(0)

  if (!open) return null

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!text.trim()) return
    onPost(text.trim(), STATUS_GRADIENTS[bgIdx])
    setText('')
    onClose()
  }

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <form
        className="modal-card status-composer-card"
        style={{ background: STATUS_GRADIENTS[bgIdx] }}
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <header className="status-comp-head">
          <button type="button" className="status-ctrl-btn" onClick={onClose} aria-label="Close">
            <X size={21} />
          </button>
          <div className="status-swatch-row">
            {STATUS_GRADIENTS.map((grad, idx) => (
              <button
                key={idx}
                type="button"
                className={`status-swatch ${idx === bgIdx ? 'active' : ''}`}
                style={{ background: grad }}
                onClick={() => setBgIdx(idx)}
                aria-label={`Background ${idx + 1}`}
              />
            ))}
          </div>
        </header>

        <textarea
          className="status-comp-input"
          placeholder="Type a status update…"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={220}
          autoFocus
        />

        <div className="status-comp-foot">
          <button
            type="submit"
            className="send-fab large"
            disabled={!text.trim()}
            aria-label="Publish status"
          >
            <SendHorizontal size={20} />
          </button>
        </div>
      </form>
    </div>
  )
}

export function ImageLightbox({ data, onClose }) {
  if (!data) return null
  return (
    <div
      className="lightbox-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Photo preview"
    >
      <button className="lightbox-close" onClick={onClose} aria-label="Close image">
        <X size={24} />
      </button>
      <div className="lightbox-inner" onClick={(e) => e.stopPropagation()}>
        <img src={data.url} alt={data.caption || 'Full preview'} />
        {data.caption && <p className="lightbox-caption">{data.caption}</p>}
      </div>
    </div>
  )
}
