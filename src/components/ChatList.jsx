import { useState, useRef, useEffect } from 'react'
import {
  Search,
  X,
  MessageSquarePlus,
  MoreVertical,
  Pin,
  BellOff,
  Archive,
  ChevronDown,
  ArrowLeft,
  Star,
  CheckCheck,
  Users,
  Moon,
  Sun,
  Trash2,
  Heart,
  MailOpen,
  Mail,
} from 'lucide-react'
import { Avatar } from './Avatar'
import { Ticks } from './Ticks'
import { formatChatListTime, getMessagePreview } from '../utils/helpers'

export function ChatList({
  chats,
  contactsMap,
  activeChatId,
  typingChatIds,
  onSelectChat,
  onNewChat,
  onNewGroup,
  onOpenStarred,
  onMarkAllRead,
  onToggleTheme,
  theme,
  onChatAction,
}) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all') // 'all' | 'unread' | 'favorites' | 'groups'
  const [showArchived, setShowArchived] = useState(false)
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false)
  const [rowMenuId, setRowMenuId] = useState(null)

  const headerMenuRef = useRef(null)

  useEffect(() => {
    const close = (e) => {
      if (headerMenuRef.current && !headerMenuRef.current.contains(e.target)) {
        setHeaderMenuOpen(false)
      }
      if (!e.target.closest('.chat-row-menu-zone')) {
        setRowMenuId(null)
      }
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  const archivedCount = chats.filter((c) => c.archived).length
  const totalUnread = chats.filter((c) => !c.archived && c.unreadCount > 0).length

  const q = query.trim().toLowerCase()

  const visibleChats = chats
    .filter((c) => (showArchived ? c.archived : !c.archived))
    .filter((c) => {
      if (filter === 'unread') return c.unreadCount > 0
      if (filter === 'favorites') return c.favorite
      if (filter === 'groups') return c.type === 'group'
      return true
    })
    .filter((c) => {
      if (!q) return true
      if (c.name.toLowerCase().includes(q)) return true
      return c.messages.some(
        (m) =>
          !m.deleted &&
          ((m.text && m.text.toLowerCase().includes(q)) ||
            (m.caption && m.caption.toLowerCase().includes(q)) ||
            (m.fileName && m.fileName.toLowerCase().includes(q)) ||
            (m.question && m.question.toLowerCase().includes(q)))
      )
    })
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
      const tsA = a.messages[a.messages.length - 1]?.timestamp || 0
      const tsB = b.messages[b.messages.length - 1]?.timestamp || 0
      return tsB - tsA
    })

  const membersMap = Object.fromEntries(
    Object.values(contactsMap).map((c) => [c.id, c.name])
  )

  return (
    <div className="sidebar-pane">
      <header className="sidebar-header">
        <div className="sidebar-header-title-wrap">
          {showArchived ? (
            <>
              <button
                className="icon-btn small"
                onClick={() => setShowArchived(false)}
                aria-label="Back to chats"
              >
                <ArrowLeft size={20} />
              </button>
              <h1 className="sidebar-title">Archived</h1>
            </>
          ) : (
            <h1 className="sidebar-title brand-wordmark">
              Apex <span className="accent-text">Chat</span>
            </h1>
          )}
        </div>

        <div className="header-actions" ref={headerMenuRef}>
          <button
            id="btn-new-chat"
            className="icon-btn"
            onClick={onNewChat}
            title="New chat"
            aria-label="New chat"
          >
            <MessageSquarePlus size={20} strokeWidth={1.9} />
          </button>

          <button
            id="btn-sidebar-menu"
            className="icon-btn"
            onClick={() => setHeaderMenuOpen((v) => !v)}
            title="Menu"
            aria-label="More options"
            aria-expanded={headerMenuOpen}
          >
            <MoreVertical size={20} strokeWidth={1.9} />
          </button>

          {headerMenuOpen && (
            <div className="dropdown-menu right" role="menu">
              <button
                role="menuitem"
                onClick={() => {
                  setHeaderMenuOpen(false)
                  onNewGroup()
                }}
              >
                <Users size={16} /> New group
              </button>
              <button
                role="menuitem"
                onClick={() => {
                  setHeaderMenuOpen(false)
                  onOpenStarred()
                }}
              >
                <Star size={16} /> Starred messages
              </button>
              <button
                role="menuitem"
                onClick={() => {
                  setHeaderMenuOpen(false)
                  onMarkAllRead()
                }}
              >
                <CheckCheck size={16} /> Mark all as read
              </button>
              <button
                role="menuitem"
                onClick={() => {
                  setHeaderMenuOpen(false)
                  onToggleTheme()
                }}
              >
                {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
                {theme === 'dark' ? 'Light mode' : 'Dark mode'}
              </button>
            </div>
          )}
        </div>
      </header>

      <div className="search-bar-wrap">
        <div className="search-input-box">
          <Search size={16} className="search-icon" />
          <input
            id="chat-search-input"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search or start new chat"
            aria-label="Search chats and messages"
          />
          {query && (
            <button
              className="search-clear"
              onClick={() => setQuery('')}
              aria-label="Clear search"
            >
              <X size={15} />
            </button>
          )}
        </div>
      </div>

      {!showArchived && (
        <div className="filter-pills" role="tablist" aria-label="Chat filters">
          {[
            { id: 'all', label: 'All' },
            { id: 'unread', label: totalUnread > 0 ? `Unread ${totalUnread}` : 'Unread' },
            { id: 'favorites', label: 'Favorites' },
            { id: 'groups', label: 'Groups' },
          ].map((pill) => (
            <button
              key={pill.id}
              id={`filter-pill-${pill.id}`}
              role="tab"
              aria-selected={filter === pill.id}
              className={`filter-pill ${filter === pill.id ? 'active' : ''}`}
              onClick={() => setFilter(pill.id)}
            >
              {pill.label}
            </button>
          ))}
        </div>
      )}

      <div className="chat-list-scroll">
        {!showArchived && archivedCount > 0 && !q && filter === 'all' && (
          <button
            id="btn-open-archived"
            className="archived-row"
            onClick={() => setShowArchived(true)}
          >
            <div className="archived-icon-wrap">
              <Archive size={18} />
            </div>
            <span className="archived-label">Archived</span>
            <span className="archived-count tabular-nums">{archivedCount}</span>
          </button>
        )}

        {visibleChats.length === 0 ? (
          <div className="sidebar-empty">
            <p className="sidebar-empty-title">
              {q
                ? `No chats matching "${query}"`
                : showArchived
                  ? 'No archived chats'
                  : 'No chats in this view'}
            </p>
            {(q || filter !== 'all') && (
              <button
                className="text-btn"
                onClick={() => {
                  setQuery('')
                  setFilter('all')
                }}
              >
                Reset filters
              </button>
            )}
          </div>
        ) : (
          visibleChats.map((chat) => {
            const lastMsg = chat.messages[chat.messages.length - 1]
            const contact = chat.contactId ? contactsMap[chat.contactId] : null
            const isSelected = chat.id === activeChatId
            const isTyping = typingChatIds.has(chat.id)
            const previewText = isTyping
              ? 'typing...'
              : chat.draft
                ? chat.draft
                : getMessagePreview(lastMsg, chat.type === 'group' ? membersMap : {})

            return (
              <div
                key={chat.id}
                id={`chat-row-${chat.id}`}
                className={`chat-row ${isSelected ? 'active' : ''}`}
                onClick={() => onSelectChat(chat.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    onSelectChat(chat.id)
                  }
                }}
              >
                <Avatar
                  name={chat.name}
                  src={chat.avatarUrl}
                  color={chat.avatarColor}
                  size={48}
                  online={Boolean(contact?.online)}
                  isGroup={chat.type === 'group'}
                />

                <div className="chat-row-body">
                  <div className="chat-row-top">
                    <span className="chat-row-name">{chat.name}</span>
                    <span
                      className={`chat-row-time tabular-nums ${
                        chat.unreadCount > 0 ? 'unread' : ''
                      }`}
                    >
                      {lastMsg ? formatChatListTime(lastMsg.timestamp) : ''}
                    </span>
                  </div>

                  <div className="chat-row-bottom">
                    <div className="chat-row-preview">
                      {!isTyping && !chat.draft && lastMsg?.senderId === 'me' && !lastMsg.deleted && lastMsg.type !== 'call' && (
                        <Ticks status={lastMsg.status} size={15} />
                      )}
                      {chat.draft && !isTyping && (
                        <span className="draft-label">Draft: </span>
                      )}
                      <span
                        className={`preview-truncate ${isTyping ? 'typing-text' : ''}`}
                      >
                        {previewText}
                      </span>
                    </div>

                    <div className="chat-row-meta chat-row-menu-zone">
                      {chat.muted && (
                        <BellOff size={14} className="meta-muted-icon" aria-label="Muted" />
                      )}
                      {chat.pinned && (
                        <Pin size={14} className="meta-muted-icon" aria-label="Pinned" />
                      )}
                      {chat.unreadCount > 0 && (
                        <span className="unread-pill tabular-nums">
                          {chat.unreadCount}
                        </span>
                      )}
                      <button
                        className={`chat-row-chevron ${rowMenuId === chat.id ? 'open' : ''}`}
                        onClick={(e) => {
                          e.stopPropagation()
                          setRowMenuId((prev) => (prev === chat.id ? null : chat.id))
                        }}
                        aria-label={`Options for ${chat.name}`}
                      >
                        <ChevronDown size={16} />
                      </button>

                      {rowMenuId === chat.id && (
                        <div
                          className="dropdown-menu right row-dropdown"
                          onClick={(e) => e.stopPropagation()}
                          role="menu"
                        >
                          <button
                            role="menuitem"
                            onClick={() => {
                              setRowMenuId(null)
                              onChatAction(chat.id, 'pin')
                            }}
                          >
                            <Pin size={15} /> {chat.pinned ? 'Unpin chat' : 'Pin chat'}
                          </button>
                          <button
                            role="menuitem"
                            onClick={() => {
                              setRowMenuId(null)
                              onChatAction(chat.id, 'mute')
                            }}
                          >
                            <BellOff size={15} /> {chat.muted ? 'Unmute' : 'Mute notifications'}
                          </button>
                          <button
                            role="menuitem"
                            onClick={() => {
                              setRowMenuId(null)
                              onChatAction(chat.id, 'favorite')
                            }}
                          >
                            <Heart size={15} />{' '}
                            {chat.favorite ? 'Remove favorite' : 'Add to favorites'}
                          </button>
                          <button
                            role="menuitem"
                            onClick={() => {
                              setRowMenuId(null)
                              onChatAction(chat.id, chat.unreadCount > 0 ? 'markRead' : 'markUnread')
                            }}
                          >
                            {chat.unreadCount > 0 ? <MailOpen size={15} /> : <Mail size={15} />}
                            {chat.unreadCount > 0 ? 'Mark as read' : 'Mark as unread'}
                          </button>
                          <button
                            role="menuitem"
                            onClick={() => {
                              setRowMenuId(null)
                              onChatAction(chat.id, 'archive')
                            }}
                          >
                            <Archive size={15} /> {chat.archived ? 'Unarchive' : 'Archive chat'}
                          </button>
                          <button
                            role="menuitem"
                            className="danger"
                            onClick={() => {
                              setRowMenuId(null)
                              onChatAction(chat.id, 'delete')
                            }}
                          >
                            <Trash2 size={15} /> Delete chat
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
