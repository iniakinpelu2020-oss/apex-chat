import { useState } from 'react'
import {
  X,
  Phone,
  Video,
  BellOff,
  Star,
  Clock,
  Trash2,
  FileText,
  Download,
  ChevronRight,
  Users,
  Heart,
} from 'lucide-react'
import { Avatar } from './Avatar'
import { formatChatListTime, formatTime } from '../utils/helpers'

export function RightDrawer({
  mode, // 'info' | 'starred' | null
  chat,
  chats,
  contactsMap,
  profile,
  onClose,
  onStartCall,
  onChatAction,
  onOpenImage,
  onDownloadDoc,
  onJumpToStarred,
}) {
  const [mediaTab, setMediaTab] = useState('media')

  if (!mode) return null

  if (mode === 'starred') {
    const starredItems = []
    chats.forEach((c) => {
      c.messages.forEach((m) => {
        if (m.starred && !m.deleted) {
          starredItems.push({ chat: c, message: m })
        }
      })
    })
    starredItems.sort((a, b) => b.message.timestamp - a.message.timestamp)

    return (
      <aside className="right-drawer" aria-label="Starred messages">
        <header className="drawer-header">
          <button className="icon-btn small" onClick={onClose} aria-label="Close starred messages">
            <X size={20} />
          </button>
          <h2>Starred messages</h2>
        </header>

        <div className="drawer-scroll">
          {starredItems.length === 0 ? (
            <div className="drawer-empty">
              <Star size={32} className="meta-muted-icon" />
              <p>No starred messages yet.</p>
              <span>Hover any message and click Star to save it here.</span>
            </div>
          ) : (
            <div className="starred-list">
              {starredItems.map(({ chat: c, message: m }) => (
                <button
                  key={m.id}
                  className="starred-card"
                  onClick={() => onJumpToStarred(c.id, m.id)}
                >
                  <div className="starred-card-head">
                    <span className="starred-chat-name">{c.name}</span>
                    <span className="starred-time tabular-nums">
                      {formatChatListTime(m.timestamp)}
                    </span>
                  </div>
                  <div className="starred-card-body">
                    {m.type === 'image' ? (
                      <div className="starred-img-row">
                        <img src={m.imageUrl} alt="" />
                        <span>{m.caption || 'Photo'}</span>
                      </div>
                    ) : m.type === 'document' ? (
                      <span>{m.fileName}</span>
                    ) : (
                      <span>{m.text}</span>
                    )}
                  </div>
                  <div className="starred-card-foot">
                    <span>{formatTime(m.timestamp)}</span>
                    <ChevronRight size={14} />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </aside>
    )
  }

  if (!chat) return null
  const contact = chat.contactId ? contactsMap[chat.contactId] : null
  const isGroup = chat.type === 'group'

  const mediaMsgs = chat.messages.filter((m) => m.type === 'image' && !m.deleted)
  const docMsgs = chat.messages.filter((m) => m.type === 'document' && !m.deleted)
  const starredCount = chat.messages.filter((m) => m.starred && !m.deleted).length

  return (
    <aside className="right-drawer" aria-label={isGroup ? 'Group info' : 'Contact info'}>
      <header className="drawer-header">
        <button className="icon-btn small" onClick={onClose} aria-label="Close info">
          <X size={20} />
        </button>
        <h2>{isGroup ? 'Group info' : 'Contact info'}</h2>
      </header>

      <div className="drawer-scroll">
        <div className="drawer-section drawer-hero">
          <Avatar
            name={chat.name}
            src={chat.avatarUrl}
            color={chat.avatarColor}
            size={112}
            online={Boolean(contact?.online)}
            isGroup={isGroup}
          />
          <h3>{chat.name}</h3>
          <p className="drawer-sub">
            {isGroup
              ? `Group · ${(chat.memberIds || []).length} members`
              : contact?.phone || '+234 800 555 0100'}
          </p>

          <div className="drawer-quick-actions">
            <button
              className="drawer-action-tile"
              onClick={() => onStartCall(chat.contactId || chat.memberIds?.[1] || 'amara', 'voice')}
            >
              <Phone size={19} />
              <span>Voice</span>
            </button>
            <button
              className="drawer-action-tile"
              onClick={() => onStartCall(chat.contactId || chat.memberIds?.[1] || 'amara', 'video')}
            >
              <Video size={19} />
              <span>Video</span>
            </button>
            <button
              className={`drawer-action-tile ${chat.favorite ? 'active' : ''}`}
              onClick={() => onChatAction(chat.id, 'favorite')}
            >
              <Heart size={19} fill={chat.favorite ? 'currentColor' : 'none'} />
              <span>{chat.favorite ? 'Favorited' : 'Favorite'}</span>
            </button>
          </div>
        </div>

        <div className="drawer-section">
          <div className="drawer-label">{isGroup ? 'Description' : 'About'}</div>
          <p className="drawer-about">
            {isGroup
              ? chat.description || 'Welcome to our Apex Chat group!'
              : contact?.about || 'Hey there! I am using Apex Chat.'}
          </p>
        </div>

        <div className="drawer-section">
          <div className="drawer-tabs">
            <button
              className={mediaTab === 'media' ? 'active' : ''}
              onClick={() => setMediaTab('media')}
            >
              Media ({mediaMsgs.length})
            </button>
            <button
              className={mediaTab === 'docs' ? 'active' : ''}
              onClick={() => setMediaTab('docs')}
            >
              Docs ({docMsgs.length})
            </button>
          </div>

          {mediaTab === 'media' ? (
            mediaMsgs.length === 0 ? (
              <p className="drawer-empty-inline">No shared photos yet.</p>
            ) : (
              <div className="drawer-media-grid">
                {mediaMsgs.map((m) => (
                  <button
                    key={m.id}
                    className="drawer-media-thumb"
                    onClick={() => onOpenImage(m.imageUrl, m.caption)}
                  >
                    <img src={m.imageUrl} alt={m.caption || 'Media'} />
                  </button>
                ))}
              </div>
            )
          ) : docMsgs.length === 0 ? (
            <p className="drawer-empty-inline">No shared documents yet.</p>
          ) : (
            <div className="drawer-docs-list">
              {docMsgs.map((m) => (
                <button
                  key={m.id}
                  className="drawer-doc-row"
                  onClick={() => onDownloadDoc(m.fileName)}
                >
                  <FileText size={18} className="accent-icon" />
                  <div className="chat-row-body">
                    <div className="channel-title">{m.fileName}</div>
                    <div className="status-sub">{m.fileSize}</div>
                  </div>
                  <Download size={16} className="meta-muted-icon" />
                </button>
              ))}
            </div>
          )}
        </div>

        {isGroup && (
          <div className="drawer-section">
            <div className="drawer-label">
              <Users size={13} /> {(chat.memberIds || []).length} members
            </div>
            <div className="drawer-members">
              {(chat.memberIds || []).map((id) => {
                const m = id === 'me' ? profile : contactsMap[id]
                if (!m) return null
                const isAdmin = (chat.admins || []).includes(id)
                return (
                  <div key={id} className="drawer-member-row">
                    <Avatar
                      name={m.name}
                      src={m.avatarUrl}
                      color={m.avatarColor}
                      size={36}
                    />
                    <div className="chat-row-body">
                      <div className="channel-title">{id === 'me' ? 'You' : m.name}</div>
                      <div className="status-sub">{m.about}</div>
                    </div>
                    {isAdmin && <span className="admin-badge">Admin</span>}
                  </div>
                )
              })}
            </div>
          </div>
        )}

        <div className="drawer-section">
          <button
            className="drawer-list-btn"
            onClick={() => onJumpToStarred(null, null, true)}
          >
            <Star size={18} />
            <span>Starred messages</span>
            <span className="drawer-count tabular-nums">{starredCount}</span>
          </button>

          <button
            className="drawer-list-btn"
            onClick={() => onChatAction(chat.id, 'mute')}
          >
            <BellOff size={18} />
            <span>{chat.muted ? 'Unmute notifications' : 'Mute notifications'}</span>
          </button>

          <button
            className="drawer-list-btn"
            onClick={() => onChatAction(chat.id, 'disappearing')}
          >
            <Clock size={18} />
            <span>Disappearing messages</span>
            <span className="drawer-count">{chat.disappearing ? 'On' : 'Off'}</span>
          </button>
        </div>

        <div className="drawer-section">
          <button
            className="drawer-list-btn danger"
            onClick={() => onChatAction(chat.id, 'delete')}
          >
            <Trash2 size={18} />
            <span>Delete chat</span>
          </button>
        </div>
      </div>
    </aside>
  )
}
