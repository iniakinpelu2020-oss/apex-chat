import { useState, useRef, useEffect, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ArrowLeft,
  Search,
  Video,
  Phone,
  MoreVertical,
  Lock,
  ChevronDown,
  ChevronUp,
  X,
  Info,
  Star,
  BellOff,
  Trash2,
  Eraser,
  Sparkles,
} from 'lucide-react'
import { Avatar } from './Avatar'
import { ApexLogo } from './ApexLogo'
import { MessageBubble } from './MessageBubble'
import { Composer } from './Composer'
import {
  formatChatListTime,
  formatDateDivider,
  isSameDay,
  WALLPAPER_PRESETS,
} from '../utils/helpers'

export function ChatWindow({
  chat,
  contactsMap,
  isTyping,
  theme,
  settings,
  onBackMobile,
  onOpenInfo,
  onOpenStarred,
  onStartCall,
  onSendText,
  onSendImage,
  onSendDocument,
  onSendAudio,
  onOpenPollModal,
  onReact,
  onStar,
  onEditSave,
  onForward,
  onCopy,
  onDeleteMessage,
  onVotePoll,
  onOpenImage,
  onDownloadDoc,
  onDraftChange,
  onChatAction,
  onOpenAi,
  aiOpen,
  smartReplies = [],
}) {
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [matchIdx, setMatchIdx] = useState(0)
  const [headerMenuOpen, setHeaderMenuOpen] = useState(false)
  const [replyTo, setReplyTo] = useState(null)
  const [editingMessage, setEditingMessage] = useState(null)
  const [composerValue, setComposerValue] = useState('')
  const [showScrollBtn, setShowScrollBtn] = useState(false)
  const [flashId, setFlashId] = useState(null)

  const scrollRef = useRef(null)
  const headerMenuRef = useRef(null)
  const prevChatIdRef = useRef(null)
  const prevMsgCountRef = useRef(0)

  // Sync draft when switching chats
  useEffect(() => {
    if (!chat) return
    if (prevChatIdRef.current !== chat.id) {
      prevChatIdRef.current = chat.id
      prevMsgCountRef.current = chat.messages.length
      setReplyTo(null)
      setEditingMessage(null)
      setSearchOpen(false)
      setSearchQuery('')
      setComposerValue(chat.draft || '')
      setHeaderMenuOpen(false)
      requestAnimationFrame(() => {
        if (scrollRef.current) {
          scrollRef.current.scrollTop = scrollRef.current.scrollHeight
        }
      })
    }
  }, [chat?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-scroll when new message arrives or typing indicator shows
  useEffect(() => {
    if (!chat) return
    const el = scrollRef.current
    if (!el) return
    const msgIncreased = chat.messages.length > prevMsgCountRef.current
    prevMsgCountRef.current = chat.messages.length
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 180
    if (msgIncreased && (nearBottom || chat.messages[chat.messages.length - 1]?.senderId === 'me')) {
      requestAnimationFrame(() => {
        el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
      })
    } else if (isTyping && nearBottom) {
      requestAnimationFrame(() => {
        el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
      })
    }
  }, [chat?.messages.length, isTyping]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const close = (e) => {
      if (headerMenuRef.current && !headerMenuRef.current.contains(e.target)) {
        setHeaderMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [])

  const matchedIds = useMemo(() => {
    if (!chat || !searchQuery.trim()) return []
    const q = searchQuery.trim().toLowerCase()
    return chat.messages
      .filter(
        (m) =>
          !m.deleted &&
          ((m.text && m.text.toLowerCase().includes(q)) ||
            (m.caption && m.caption.toLowerCase().includes(q)) ||
            (m.fileName && m.fileName.toLowerCase().includes(q)) ||
            (m.question && m.question.toLowerCase().includes(q)))
      )
      .map((m) => m.id)
      .reverse()
  }, [chat, searchQuery])

  const currentMatchId = matchedIds[matchIdx] || null

  const jumpToMessage = (id) => {
    const node = document.getElementById(`msg-${id}`)
    if (!node) return
    node.scrollIntoView({ behavior: 'smooth', block: 'center' })
    setFlashId(id)
    setTimeout(() => setFlashId((curr) => (curr === id ? null : curr)), 1600)
  }

  useEffect(() => {
    if (!currentMatchId) return
    const node = document.getElementById(`msg-${currentMatchId}`)
    if (node) {
      node.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }, [currentMatchId])

  if (!chat) {
    return (
      <main className="chat-empty-state">
        <motion.div
          className="empty-card"
          initial={{ opacity: 0, y: 18, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: 'spring', stiffness: 220, damping: 24 }}
        >
          <motion.div
            className="empty-logo-ring logo-3d-float"
            animate={{ y: [0, -8, 0], rotateY: [0, 12, 0, -12, 0] }}
            transition={{ duration: 6.5, repeat: Infinity, ease: 'easeInOut' }}
            style={{ transformPerspective: 800 }}
          >
            <ApexLogo size={54} />
          </motion.div>
          <h2>Apex Chat</h2>
          <p>
            Real-time messaging, live WebRTC voice &amp; video calls, and Apex AI
            built right in. Select a conversation or start a new chat.
          </p>
          <div className="empty-security">
            <Lock size={13} />
            <span>Secured by Supabase Auth &amp; Row-Level Security</span>
          </div>
        </motion.div>
      </main>
    )
  }

  const contact = chat.contactId ? contactsMap[chat.contactId] : null
  const isGroup = chat.type === 'group'

  const subtitle = isTyping
    ? 'typing...'
    : isGroup
      ? (chat.memberIds || [])
          .map((id) => (id === 'me' ? 'You' : contactsMap[id]?.name.split(' ')[0] || id))
          .join(', ')
      : contact?.online
        ? 'online'
        : contact?.lastSeen
          ? `last seen ${formatChatListTime(contact.lastSeen)}`
          : 'click here for contact info'

  const wallpaperObj =
    WALLPAPER_PRESETS.find((w) => w.id === settings.wallpaper) || WALLPAPER_PRESETS[0]
  const wallpaperBg = theme === 'dark' ? wallpaperObj.dark : wallpaperObj.light

  const messagesById = Object.fromEntries(chat.messages.map((m) => [m.id, m]))

  const handleScroll = () => {
    const el = scrollRef.current
    if (!el) return
    const dist = el.scrollHeight - el.scrollTop - el.clientHeight
    setShowScrollBtn(dist > 220)
  }

  const handleComposerChange = (val) => {
    setComposerValue(val)
    if (!editingMessage) {
      onDraftChange(chat.id, val)
    }
  }

  const handleSendText = (txt) => {
    if (editingMessage) {
      onEditSave(chat.id, editingMessage.id, txt)
      setEditingMessage(null)
      setComposerValue('')
    } else {
      onSendText(chat.id, txt, replyTo?.id || null)
      setReplyTo(null)
      setComposerValue('')
      onDraftChange(chat.id, '')
    }
  }

  const handleStartEdit = (msg) => {
    setReplyTo(null)
    setEditingMessage(msg)
    setComposerValue(msg.text)
  }

  const handleStartReply = (msg) => {
    setEditingMessage(null)
    setReplyTo(msg)
  }

  return (
    <main className="chat-window">
      <header className="chat-header">
        <div className="chat-header-left">
          <button
            className="icon-btn mobile-back-btn"
            onClick={onBackMobile}
            aria-label="Back to chat list"
          >
            <ArrowLeft size={21} />
          </button>

          <button className="chat-header-profile" onClick={onOpenInfo}>
            <Avatar
              name={chat.name}
              src={chat.avatarUrl}
              color={chat.avatarColor}
              size={40}
              online={Boolean(contact?.online)}
              isGroup={isGroup}
            />
            <div className="chat-header-text">
              <div className="chat-header-name">{chat.name}</div>
              <div
                className={`chat-header-sub ${
                  isTyping || contact?.online ? 'live' : ''
                }`}
              >
                {subtitle}
              </div>
            </div>
          </button>
        </div>

        <div className="header-actions" ref={headerMenuRef}>
          <button
            id="btn-open-ai"
            className={`icon-btn ai-header-btn ${aiOpen ? 'active' : ''}`}
            onClick={onOpenAi}
            title="Apex AI"
            aria-label="Open Apex AI assistant"
          >
            <Sparkles size={19} strokeWidth={1.9} />
          </button>
          <button
            id="btn-call-video"
            className="icon-btn"
            onClick={() => onStartCall(chat.contactId || chat.memberIds?.[1] || 'amara', 'video')}
            title="Video call"
            aria-label="Start video call"
          >
            <Video size={20} strokeWidth={1.85} />
          </button>
          <button
            id="btn-call-voice"
            className="icon-btn"
            onClick={() => onStartCall(chat.contactId || chat.memberIds?.[1] || 'amara', 'voice')}
            title="Voice call"
            aria-label="Start voice call"
          >
            <Phone size={19} strokeWidth={1.85} />
          </button>
          <button
            id="btn-chat-search"
            className={`icon-btn ${searchOpen ? 'active' : ''}`}
            onClick={() => {
              setSearchOpen((v) => !v)
              setSearchQuery('')
              setMatchIdx(0)
            }}
            title="Search in chat"
            aria-label="Search messages in chat"
          >
            <Search size={19} strokeWidth={1.9} />
          </button>
          <button
            id="btn-chat-menu"
            className="icon-btn"
            onClick={() => setHeaderMenuOpen((v) => !v)}
            title="More options"
            aria-label="Chat menu"
          >
            <MoreVertical size={20} strokeWidth={1.9} />
          </button>

          {headerMenuOpen && (
            <div className="dropdown-menu right" role="menu">
              <button
                role="menuitem"
                onClick={() => {
                  setHeaderMenuOpen(false)
                  onOpenInfo()
                }}
              >
                <Info size={16} /> {isGroup ? 'Group info' : 'Contact info'}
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
                  onChatAction(chat.id, 'mute')
                }}
              >
                <BellOff size={16} /> {chat.muted ? 'Unmute notifications' : 'Mute notifications'}
              </button>
              <button
                role="menuitem"
                onClick={() => {
                  setHeaderMenuOpen(false)
                  onChatAction(chat.id, 'clear')
                }}
              >
                <Eraser size={16} /> Clear messages
              </button>
              <button
                role="menuitem"
                className="danger"
                onClick={() => {
                  setHeaderMenuOpen(false)
                  onChatAction(chat.id, 'delete')
                }}
              >
                <Trash2 size={16} /> Delete chat
              </button>
            </div>
          )}
        </div>
      </header>

      {searchOpen && (
        <div className="in-chat-search">
          <div className="search-input-box compact">
            <Search size={15} className="search-icon" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setMatchIdx(0)
              }}
              placeholder="Search messages in this chat"
              autoFocus
            />
            {searchQuery && (
              <span className="match-counter tabular-nums">
                {matchedIds.length > 0 ? `${matchIdx + 1}/${matchedIds.length}` : '0/0'}
              </span>
            )}
          </div>
          <button
            className="icon-btn small"
            disabled={matchedIds.length === 0}
            onClick={() => setMatchIdx((i) => (i + 1) % matchedIds.length)}
            aria-label="Older match"
          >
            <ChevronUp size={18} />
          </button>
          <button
            className="icon-btn small"
            disabled={matchedIds.length === 0}
            onClick={() => setMatchIdx((i) => (i - 1 + matchedIds.length) % matchedIds.length)}
            aria-label="Newer match"
          >
            <ChevronDown size={18} />
          </button>
          <button
            className="icon-btn small"
            onClick={() => {
              setSearchOpen(false)
              setSearchQuery('')
            }}
            aria-label="Close search"
          >
            <X size={18} />
          </button>
        </div>
      )}

      {/* Messages area */}
      <div
        className={`chat-canvas ${settings.wallpaper === 'minimal' ? 'minimal-wp' : ''}`}
        style={{ backgroundColor: wallpaperBg }}
      >
        <div className="chat-doodle-layer" aria-hidden="true" />

        <div className="messages-scroll" ref={scrollRef} onScroll={handleScroll}>
          <div className="security-notice">
            <Lock size={12} />
            <span>
              Messages and calls are end-to-end encrypted. No one outside of this
              chat, not even Apex Chat, can read or listen to them.
            </span>
          </div>

          {chat.messages.map((msg, idx) => {
            const prev = chat.messages[idx - 1]
            const showDate = !prev || !isSameDay(prev.timestamp, msg.timestamp)
            const showTail =
              !prev ||
              showDate ||
              prev.type === 'call' ||
              prev.senderId !== msg.senderId
            const quotedMsg = msg.replyToId ? messagesById[msg.replyToId] : null

            return (
              <div key={msg.id} className="msg-group-fragment">
                {showDate && (
                  <div className="date-divider">
                    <span>{formatDateDivider(msg.timestamp)}</span>
                  </div>
                )}
                <MessageBubble
                  message={msg}
                  isGroup={isGroup}
                  showTail={showTail}
                  senderName={contactsMap[msg.senderId]?.name || 'Member'}
                  quotedMessage={quotedMsg}
                  quotedSenderName={
                    quotedMsg ? contactsMap[quotedMsg.senderId]?.name || 'Member' : ''
                  }
                  searchQuery={searchOpen ? searchQuery : ''}
                  isCurrentMatch={currentMatchId === msg.id}
                  isFlashing={flashId === msg.id}
                  showReadReceipts={settings.readReceipts}
                  onReply={handleStartReply}
                  onReact={(msgId, emoji) => onReact(chat.id, msgId, emoji)}
                  onStar={(msgId) => onStar(chat.id, msgId)}
                  onEdit={handleStartEdit}
                  onForward={onForward}
                  onCopy={onCopy}
                  onDelete={(msgId, isOwn) => onDeleteMessage(chat.id, msgId, isOwn)}
                  onVotePoll={(msgId, optId) => onVotePoll(chat.id, msgId, optId)}
                  onJumpToMessage={jumpToMessage}
                  onOpenImage={onOpenImage}
                  onDownloadDoc={onDownloadDoc}
                />
              </div>
            )
          })}

          {isTyping && (
            <div className="msg-row in with-tail">
              <div className="msg-bubble in tail typing-bubble" aria-label="Typing">
                <span />
                <span />
                <span />
              </div>
            </div>
          )}
        </div>

        {showScrollBtn && (
          <button
            className="scroll-bottom-fab"
            onClick={() =>
              scrollRef.current?.scrollTo({
                top: scrollRef.current.scrollHeight,
                behavior: 'smooth',
              })
            }
            aria-label="Scroll to latest message"
          >
            <ChevronDown size={20} />
          </button>
        )}
      </div>

      <AnimatePresence>
        {smartReplies.length > 0 && !editingMessage && (
          <motion.div
            className="smart-replies-bar"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.18 }}
          >
            <span className="smart-reply-badge" title="AI suggestions">
              <Sparkles size={12} />
            </span>
            {smartReplies.map((reply) => (
              <motion.button
                key={reply}
                type="button"
                whileHover={{ y: -1, scale: 1.02 }}
                whileTap={{ scale: 0.96 }}
                className="smart-reply-chip"
                onClick={() => onSendText(chat.id, reply, null)}
              >
                {reply}
              </motion.button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      <Composer
        value={composerValue}
        onChange={handleComposerChange}
        onSendText={handleSendText}
        onSendImage={(dataUrl, caption) => onSendImage(chat.id, dataUrl, caption)}
        onSendDocument={(fileName, fileSize) => onSendDocument(chat.id, fileName, fileSize)}
        onSendAudio={(dur) => onSendAudio(chat.id, dur)}
        onOpenPollModal={() => onOpenPollModal(chat.id)}
        replyTo={replyTo}
        replySenderName={replyTo ? contactsMap[replyTo.senderId]?.name || 'Member' : ''}
        editingMessage={editingMessage}
        onCancelReplyOrEdit={() => {
          setReplyTo(null)
          setEditingMessage(null)
          setComposerValue(chat.draft || '')
        }}
        enterToSend={settings.enterToSend}
      />
    </main>
  )
}
