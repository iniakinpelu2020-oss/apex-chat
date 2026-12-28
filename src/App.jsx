import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import {
  INITIAL_PROFILE,
  INITIAL_CONTACTS,
  INITIAL_CHATS,
  INITIAL_STATUSES,
  INITIAL_COMMUNITIES,
  INITIAL_CALLS,
  AUTO_REPLIES,
} from './data/initialData'
import { NavRail } from './components/NavRail'
import { Sidebar } from './components/Sidebar'
import { ChatWindow } from './components/ChatWindow'
import { RightDrawer } from './components/RightDrawer'
import { StatusViewer } from './components/StatusViewer'
import { CallOverlay } from './components/CallOverlay'
import {
  NewChatModal,
  PollModal,
  ForwardModal,
  StatusComposerModal,
  ImageLightbox,
} from './components/Modals'
import { Toast } from './components/Toast'
import {
  uid,
  generateWaveform,
  formatDuration,
  playChime,
} from './utils/helpers'
import './App.css'

const STORAGE_KEY = 'apex_chat_state_v1'

function loadPersisted() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    return JSON.parse(raw)
  } catch {
    return null
  }
}

export function App() {
  const initial = useMemo(() => loadPersisted(), [])

  const [theme, setTheme] = useState(initial?.theme || 'light')
  const [settings, setSettings] = useState(
    initial?.settings || {
      wallpaper: 'default',
      sound: true,
      enterToSend: true,
      readReceipts: true,
    }
  )
  const [profile, setProfile] = useState(initial?.profile || INITIAL_PROFILE)
  const [contacts] = useState(INITIAL_CONTACTS)
  const [chats, setChats] = useState(initial?.chats || INITIAL_CHATS)
  const [statuses, setStatuses] = useState(initial?.statuses || INITIAL_STATUSES)
  const [myStatus, setMyStatus] = useState(initial?.myStatus || null)
  const [communities] = useState(INITIAL_COMMUNITIES)
  const [calls, setCalls] = useState(initial?.calls || INITIAL_CALLS)

  const [activeTab, setActiveTab] = useState('chats')
  const [activeChatId, setActiveChatId] = useState(
    initial?.activeChatId || 'chat_amara'
  )
  const [mobileShowChat, setMobileShowChat] = useState(false)
  const [drawerMode, setDrawerMode] = useState(null) // 'info' | 'starred' | null

  const [typingChatIds, setTypingChatIds] = useState(() => new Set())
  const [viewingStatus, setViewingStatus] = useState(null)
  const [activeCall, setActiveCall] = useState(null)
  const [newChatModal, setNewChatModal] = useState({ open: false, mode: 'direct' })
  const [pollChatId, setPollChatId] = useState(null)
  const [forwardMsg, setForwardMsg] = useState(null)
  const [statusComposerOpen, setStatusComposerOpen] = useState(false)
  const [lightbox, setLightbox] = useState(null)
  const [toast, setToast] = useState(null)

  const toastTimerRef = useRef(null)
  const replyTimersRef = useRef([])
  const replyIndexRef = useRef({})

  const showToast = useCallback((msg) => {
    clearTimeout(toastTimerRef.current)
    setToast(msg)
    toastTimerRef.current = setTimeout(() => setToast(null), 2600)
  }, [])

  // Cleanup pending timers on unmount
  useEffect(() => {
    return () => {
      clearTimeout(toastTimerRef.current)
      replyTimersRef.current.forEach((t) => clearTimeout(t))
    }
  }, [])

  // Apply theme attribute to root
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
  }, [theme])

  // Persist state (gracefully ignore quota errors for large uploaded images)
  useEffect(() => {
    try {
      const payload = {
        theme,
        settings,
        profile,
        chats,
        statuses,
        myStatus,
        calls,
        activeChatId,
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload))
    } catch {
      // Ignore storage quota overflow if user attaches large images
    }
  }, [theme, settings, profile, chats, statuses, myStatus, calls, activeChatId])

  const contactsMap = useMemo(
    () => Object.fromEntries(contacts.map((c) => [c.id, c])),
    [contacts]
  )

  const activeChat = useMemo(
    () => chats.find((c) => c.id === activeChatId) || null,
    [chats, activeChatId]
  )

  const totalUnread = useMemo(
    () => chats.filter((c) => !c.archived).reduce((sum, c) => sum + (c.unreadCount || 0), 0),
    [chats]
  )

  const hasUnviewedStatus = useMemo(
    () => statuses.some((s) => !s.viewed),
    [statuses]
  )

  const starredCount = useMemo(() => {
    let count = 0
    chats.forEach((c) => {
      c.messages.forEach((m) => {
        if (m.starred && !m.deleted) count += 1
      })
    })
    return count
  }, [chats])

  const scheduleAutoReply = useCallback(
    (chatId, messageId, chatType, contactId, memberIds) => {
      // Mark sent -> delivered -> read
      const t1 = setTimeout(() => {
        setChats((prev) =>
          prev.map((c) =>
            c.id === chatId
              ? {
                  ...c,
                  messages: c.messages.map((m) =>
                    m.id === messageId ? { ...m, status: 'delivered' } : m
                  ),
                }
              : c
          )
        )
      }, 650)

      const t2 = setTimeout(() => {
        setChats((prev) =>
          prev.map((c) =>
            c.id === chatId
              ? {
                  ...c,
                  messages: c.messages.map((m) =>
                    m.id === messageId ? { ...m, status: 'read' } : m
                  ),
                }
              : c
          )
        )
        setTypingChatIds((prev) => {
          const next = new Set(prev)
          next.add(chatId)
          return next
        })
      }, 1400)

      const t3 = setTimeout(() => {
        const senderId =
          chatType === 'group'
            ? (memberIds || []).filter((id) => id !== 'me')[
                Math.floor(Math.random() * Math.max(1, (memberIds || []).length - 1))
              ] || 'amara'
            : contactId || 'amara'

        const pool = AUTO_REPLIES[senderId] || AUTO_REPLIES.default
        const curIdx = replyIndexRef.current[senderId] || 0
        const replyText = pool[curIdx % pool.length]
        replyIndexRef.current[senderId] = curIdx + 1

        setTypingChatIds((prev) => {
          const next = new Set(prev)
          next.delete(chatId)
          return next
        })

        const replyMessage = {
          id: uid('msg'),
          senderId,
          type: 'text',
          text: replyText,
          timestamp: Date.now(),
          status: 'read',
        }

        setChats((prev) =>
          prev.map((c) => {
            if (c.id !== chatId) return c
            const isViewing = c.id === activeChatId
            return {
              ...c,
              unreadCount: isViewing ? 0 : (c.unreadCount || 0) + 1,
              messages: [...c.messages, replyMessage],
            }
          })
        )

        if (settings.sound) playChime('receive')
      }, 3100)

      replyTimersRef.current.push(t1, t2, t3)
    },
    [activeChatId, settings.sound]
  )

  const appendMessage = useCallback(
    (chatId, newMsg, triggerReply = true) => {
      let chatMeta = null
      setChats((prev) =>
        prev.map((c) => {
          if (c.id !== chatId) return c
          chatMeta = { type: c.type, contactId: c.contactId, memberIds: c.memberIds }
          return {
            ...c,
            archived: false,
            unreadCount: 0,
            messages: [...c.messages, newMsg],
          }
        })
      )
      if (settings.sound && newMsg.senderId === 'me' && newMsg.type !== 'call') {
        playChime('send')
      }
      if (triggerReply && chatMeta && newMsg.senderId === 'me') {
        scheduleAutoReply(
          chatId,
          newMsg.id,
          chatMeta.type,
          chatMeta.contactId,
          chatMeta.memberIds
        )
      }
    },
    [scheduleAutoReply, settings.sound]
  )

  const handleSelectChat = (chatId) => {
    setActiveChatId(chatId)
    setActiveTab('chats')
    setMobileShowChat(true)
    setChats((prev) =>
      prev.map((c) => (c.id === chatId ? { ...c, unreadCount: 0 } : c))
    )
  }

  const handleSendText = (chatId, text, replyToId = null) => {
    const msg = {
      id: uid('msg'),
      senderId: 'me',
      type: 'text',
      text,
      timestamp: Date.now(),
      status: 'sent',
      replyToId,
    }
    appendMessage(chatId, msg, true)
  }

  const handleSendImage = (chatId, imageUrl, caption = '') => {
    const msg = {
      id: uid('msg'),
      senderId: 'me',
      type: 'image',
      imageUrl,
      caption,
      timestamp: Date.now(),
      status: 'sent',
    }
    appendMessage(chatId, msg, true)
    showToast('Photo sent')
  }

  const handleSendDocument = (chatId, fileName, fileSize) => {
    const msg = {
      id: uid('msg'),
      senderId: 'me',
      type: 'document',
      fileName,
      fileSize,
      timestamp: Date.now(),
      status: 'sent',
    }
    appendMessage(chatId, msg, true)
    showToast(`Sent ${fileName}`)
  }

  const handleSendAudio = (chatId, duration) => {
    const msg = {
      id: uid('msg'),
      senderId: 'me',
      type: 'audio',
      duration,
      waveform: generateWaveform(Date.now() % 997, 30),
      timestamp: Date.now(),
      status: 'sent',
    }
    appendMessage(chatId, msg, true)
    showToast('Voice note sent')
  }

  const handleCreatePoll = (question, optionTexts) => {
    if (!pollChatId) return
    const msg = {
      id: uid('msg'),
      senderId: 'me',
      type: 'poll',
      question,
      options: optionTexts.map((txt, idx) => ({
        id: `opt_${idx}_${Date.now()}`,
        text: txt,
        votes: [],
      })),
      timestamp: Date.now(),
      status: 'sent',
    }
    appendMessage(pollChatId, msg, false)
    showToast('Poll created')
  }

  const handleVotePoll = (chatId, msgId, optionId) => {
    setChats((prev) =>
      prev.map((c) => {
        if (c.id !== chatId) return c
        return {
          ...c,
          messages: c.messages.map((m) => {
            if (m.id !== msgId || m.type !== 'poll') return m
            return {
              ...m,
              options: m.options.map((o) => {
                const withoutMe = o.votes.filter((v) => v !== 'me')
                if (o.id === optionId) {
                  const alreadyVoted = o.votes.includes('me')
                  return {
                    ...o,
                    votes: alreadyVoted ? withoutMe : [...withoutMe, 'me'],
                  }
                }
                return { ...o, votes: withoutMe }
              }),
            }
          }),
        }
      })
    )
  }

  const handleReact = (chatId, msgId, emoji) => {
    setChats((prev) =>
      prev.map((c) => {
        if (c.id !== chatId) return c
        return {
          ...c,
          messages: c.messages.map((m) => {
            if (m.id !== msgId) return m
            const list = m.reactions ? [...m.reactions] : []
            const existingIdx = list.findIndex((r) => r.emoji === emoji)
            if (existingIdx >= 0) {
              const target = list[existingIdx]
              const hasMe = target.by.includes('me')
              const nextBy = hasMe
                ? target.by.filter((id) => id !== 'me')
                : [...target.by, 'me']
              if (nextBy.length === 0) list.splice(existingIdx, 1)
              else list[existingIdx] = { ...target, by: nextBy }
            } else {
              list.push({ emoji, by: ['me'] })
            }
            return { ...m, reactions: list }
          }),
        }
      })
    )
  }

  const handleStar = (chatId, msgId) => {
    let starredNow = false
    setChats((prev) =>
      prev.map((c) => {
        if (c.id !== chatId) return c
        return {
          ...c,
          messages: c.messages.map((m) => {
            if (m.id !== msgId) return m
            starredNow = !m.starred
            return { ...m, starred: starredNow }
          }),
        }
      })
    )
    showToast(starredNow ? 'Message starred' : 'Star removed')
  }

  const handleEditSave = (chatId, msgId, newText) => {
    setChats((prev) =>
      prev.map((c) =>
        c.id === chatId
          ? {
              ...c,
              messages: c.messages.map((m) =>
                m.id === msgId ? { ...m, text: newText, edited: true } : m
              ),
            }
          : c
      )
    )
    showToast('Message updated')
  }

  const handleDeleteMessage = (chatId, msgId) => {
    setChats((prev) =>
      prev.map((c) =>
        c.id === chatId
          ? {
              ...c,
              messages: c.messages.map((m) =>
                m.id === msgId
                  ? { ...m, deleted: true, reactions: [], starred: false }
                  : m
              ),
            }
          : c
      )
    )
    showToast('Message deleted')
  }

  const handleConfirmForward = (targetChatId, message) => {
    const cloned = {
      ...message,
      id: uid('msg'),
      senderId: 'me',
      timestamp: Date.now(),
      status: 'sent',
      forwarded: true,
      reactions: [],
      starred: false,
      replyToId: null,
    }
    appendMessage(targetChatId, cloned, false)
    setActiveChatId(targetChatId)
    setMobileShowChat(true)
    showToast('Message forwarded')
  }

  const handleCopy = (text) => {
    navigator.clipboard?.writeText(text).catch(() => {})
    showToast('Copied to clipboard')
  }

  const handleDraftChange = (chatId, value) => {
    setChats((prev) =>
      prev.map((c) => (c.id === chatId ? { ...c, draft: value } : c))
    )
  }

  const handleChatAction = (chatId, action) => {
    if (action === 'pin') {
      setChats((prev) =>
        prev.map((c) => (c.id === chatId ? { ...c, pinned: !c.pinned } : c))
      )
      showToast('Updated pin status')
    } else if (action === 'mute') {
      setChats((prev) =>
        prev.map((c) => (c.id === chatId ? { ...c, muted: !c.muted } : c))
      )
      showToast('Updated notification setting')
    } else if (action === 'favorite') {
      setChats((prev) =>
        prev.map((c) => (c.id === chatId ? { ...c, favorite: !c.favorite } : c))
      )
      showToast('Updated favorites')
    } else if (action === 'archive') {
      setChats((prev) =>
        prev.map((c) =>
          c.id === chatId ? { ...c, archived: !c.archived, pinned: false } : c
        )
      )
      showToast('Chat archive updated')
    } else if (action === 'markRead') {
      setChats((prev) =>
        prev.map((c) => (c.id === chatId ? { ...c, unreadCount: 0 } : c))
      )
    } else if (action === 'markUnread') {
      setChats((prev) =>
        prev.map((c) => (c.id === chatId ? { ...c, unreadCount: 1 } : c))
      )
    } else if (action === 'disappearing') {
      setChats((prev) =>
        prev.map((c) =>
          c.id === chatId ? { ...c, disappearing: !c.disappearing } : c
        )
      )
      showToast('Disappearing messages toggled')
    } else if (action === 'clear') {
      setChats((prev) =>
        prev.map((c) => (c.id === chatId ? { ...c, messages: [] } : c))
      )
      showToast('Messages cleared')
    } else if (action === 'delete') {
      setChats((prev) => prev.filter((c) => c.id !== chatId))
      if (activeChatId === chatId) {
        setActiveChatId(null)
        setDrawerMode(null)
      }
      showToast('Chat deleted')
    }
  }

  const handleMarkAllRead = () => {
    setChats((prev) => prev.map((c) => ({ ...c, unreadCount: 0 })))
    showToast('All chats marked as read')
  }

  const handleStartDirectChat = (contactId) => {
    const existing = chats.find(
      (c) => c.type === 'direct' && c.contactId === contactId
    )
    if (existing) {
      handleSelectChat(existing.id)
      return
    }
    const contact = contactsMap[contactId]
    if (!contact) return
    const newChat = {
      id: uid('chat'),
      type: 'direct',
      contactId,
      name: contact.name,
      avatarUrl: contact.avatarUrl,
      avatarColor: contact.avatarColor,
      pinned: false,
      muted: false,
      archived: false,
      favorite: false,
      unreadCount: 0,
      disappearing: false,
      draft: '',
      messages: [],
    }
    setChats((prev) => [newChat, ...prev])
    setActiveChatId(newChat.id)
    setActiveTab('chats')
    setMobileShowChat(true)
  }

  const handleCreateGroup = (groupName, memberIds) => {
    const newGroup = {
      id: uid('grp'),
      type: 'group',
      name: groupName,
      description: 'Created on Apex Chat.',
      avatarUrl: null,
      avatarColor: '#008069',
      memberIds: ['me', ...memberIds],
      admins: ['me'],
      pinned: false,
      muted: false,
      archived: false,
      favorite: false,
      unreadCount: 0,
      disappearing: false,
      draft: '',
      messages: [
        {
          id: uid('msg'),
          senderId: 'me',
          type: 'text',
          text: `Welcome to ${groupName}!`,
          timestamp: Date.now(),
          status: 'read',
        },
      ],
    }
    setChats((prev) => [newGroup, ...prev])
    setActiveChatId(newGroup.id)
    setActiveTab('chats')
    setMobileShowChat(true)
    showToast(`Group "${groupName}" created`)
  }

  const handleStartCall = (contactId, type = 'voice') => {
    const contact = contactsMap[contactId] || contacts[0]
    if (settings.sound) playChime('call')
    setActiveCall({
      contactId: contact.id,
      name: contact.name,
      avatarUrl: contact.avatarUrl,
      avatarColor: contact.avatarColor,
      type,
    })
  }

  const handleHangUp = (call, durationSec) => {
    setActiveCall(null)
    const callEntry = {
      id: uid('call'),
      contactId: call.contactId,
      name: call.name,
      avatarUrl: call.avatarUrl,
      avatarColor: call.avatarColor,
      type: call.type,
      direction: 'outgoing',
      missed: durationSec === 0,
      duration: durationSec > 0 ? formatDuration(durationSec) : '',
      timestamp: Date.now(),
    }
    setCalls((prev) => [callEntry, ...prev])

    const directChat = chats.find(
      (c) => c.type === 'direct' && c.contactId === call.contactId
    )
    if (directChat) {
      appendMessage(
        directChat.id,
        {
          id: uid('msg'),
          senderId: 'me',
          type: 'call',
          callType: call.type,
          text:
            durationSec > 0
              ? `${call.type === 'video' ? 'Video' : 'Voice'} call · ${formatDuration(durationSec)}`
              : `No answer · ${call.type === 'video' ? 'Video' : 'Voice'} call`,
          timestamp: Date.now(),
          status: 'read',
        },
        false
      )
    }
    showToast(durationSec > 0 ? `Call ended (${formatDuration(durationSec)})` : 'Call ended')
  }

  const handleViewStatus = (st) => {
    setViewingStatus(st)
    if (st.contactId !== 'me') {
      setStatuses((prev) =>
        prev.map((s) => (s.id === st.id ? { ...s, viewed: true } : s))
      )
    }
  }

  const handlePostMyStatus = (text, bg) => {
    const newItem = {
      id: uid('si'),
      type: 'text',
      text,
      bg,
      timestamp: Date.now(),
    }
    setMyStatus((prev) => ({
      id: 'st_me',
      contactId: 'me',
      name: 'My status',
      avatarUrl: profile.avatarUrl,
      avatarColor: profile.avatarColor,
      viewed: false,
      items: prev ? [...prev.items, newItem] : [newItem],
    }))
    showToast('Status update posted')
  }

  const handleReplyToStatus = (contactId, text) => {
    const existing = chats.find(
      (c) => c.type === 'direct' && c.contactId === contactId
    )
    if (existing) {
      handleSelectChat(existing.id)
      handleSendText(existing.id, text)
    } else {
      handleStartDirectChat(contactId)
    }
  }

  const handleJumpToStarred = (chatId, msgId, openListOnly = false) => {
    if (openListOnly) {
      setDrawerMode('starred')
      return
    }
    setActiveChatId(chatId)
    setActiveTab('chats')
    setMobileShowChat(true)
    setTimeout(() => {
      const node = document.getElementById(`msg-${msgId}`)
      node?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 120)
  }

  const handleResetDemo = () => {
    localStorage.removeItem(STORAGE_KEY)
    setTheme('light')
    setSettings({
      wallpaper: 'default',
      sound: true,
      enterToSend: true,
      readReceipts: true,
    })
    setProfile(INITIAL_PROFILE)
    setChats(INITIAL_CHATS)
    setStatuses(INITIAL_STATUSES)
    setMyStatus(null)
    setCalls(INITIAL_CALLS)
    setActiveChatId('chat_amara')
    setDrawerMode(null)
    showToast('Demo conversations restored')
  }

  return (
    <div className="app-viewport">
      <div className="app-top-strip" aria-hidden="true" />

      <div
        className={`app-shell ${mobileShowChat ? 'mobile-chat-open' : ''} ${
          drawerMode ? 'has-drawer' : ''
        }`}
      >
        <NavRail
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          totalUnread={totalUnread}
          hasUnviewedStatus={hasUnviewedStatus}
          starredCount={starredCount}
          theme={theme}
          onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          profile={profile}
          onOpenStarred={() =>
            setDrawerMode((m) => (m === 'starred' ? null : 'starred'))
          }
        />

        <aside className="sidebar-container">
          <Sidebar
            activeTab={activeTab}
            chats={chats}
            contactsMap={contactsMap}
            activeChatId={activeChatId}
            typingChatIds={typingChatIds}
            statuses={statuses}
            myStatus={myStatus}
            communities={communities}
            calls={calls}
            settings={settings}
            profile={profile}
            theme={theme}
            onSelectChat={handleSelectChat}
            onNewChat={() => setNewChatModal({ open: true, mode: 'direct' })}
            onNewGroup={() => setNewChatModal({ open: true, mode: 'group' })}
            onOpenStarred={() => setDrawerMode('starred')}
            onMarkAllRead={handleMarkAllRead}
            onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            onChatAction={handleChatAction}
            onViewStatus={handleViewStatus}
            onComposeStatus={() => setStatusComposerOpen(true)}
            onStartCall={handleStartCall}
            onUpdateSettings={(patch) => setSettings((s) => ({ ...s, ...patch }))}
            onUpdateProfile={(patch) => {
              setProfile((p) => ({ ...p, ...patch }))
              showToast('Profile saved')
            }}
            onResetDemo={handleResetDemo}
          />
        </aside>

        <ChatWindow
          chat={activeChat}
          contactsMap={contactsMap}
          isTyping={Boolean(activeChat && typingChatIds.has(activeChat.id))}
          theme={theme}
          settings={settings}
          onBackMobile={() => setMobileShowChat(false)}
          onOpenInfo={() => setDrawerMode((m) => (m === 'info' ? null : 'info'))}
          onOpenStarred={() => setDrawerMode('starred')}
          onStartCall={handleStartCall}
          onSendText={handleSendText}
          onSendImage={handleSendImage}
          onSendDocument={handleSendDocument}
          onSendAudio={handleSendAudio}
          onOpenPollModal={(chatId) => setPollChatId(chatId)}
          onReact={handleReact}
          onStar={handleStar}
          onEditSave={handleEditSave}
          onForward={(msg) => setForwardMsg(msg)}
          onCopy={handleCopy}
          onDeleteMessage={handleDeleteMessage}
          onVotePoll={handleVotePoll}
          onOpenImage={(url, caption) => setLightbox({ url, caption })}
          onDownloadDoc={(fileName) => showToast(`Downloaded ${fileName}`)}
          onDraftChange={handleDraftChange}
          onChatAction={handleChatAction}
        />

        {drawerMode && (
          <RightDrawer
            mode={drawerMode}
            chat={activeChat}
            chats={chats}
            contactsMap={contactsMap}
            profile={profile}
            onClose={() => setDrawerMode(null)}
            onStartCall={handleStartCall}
            onChatAction={handleChatAction}
            onOpenImage={(url, caption) => setLightbox({ url, caption })}
            onDownloadDoc={(fileName) => showToast(`Downloaded ${fileName}`)}
            onJumpToStarred={handleJumpToStarred}
          />
        )}
      </div>

      {/* Interactive overlays & modals */}
      <StatusViewer
        status={viewingStatus}
        onClose={() => setViewingStatus(null)}
        onReply={handleReplyToStatus}
      />

      <CallOverlay call={activeCall} onHangUp={handleHangUp} />

      <NewChatModal
        open={newChatModal.open}
        mode={newChatModal.mode}
        contacts={contacts}
        onClose={() => setNewChatModal((s) => ({ ...s, open: false }))}
        onStartDirectChat={handleStartDirectChat}
        onCreateGroup={handleCreateGroup}
      />

      <PollModal
        open={Boolean(pollChatId)}
        onClose={() => setPollChatId(null)}
        onCreatePoll={handleCreatePoll}
      />

      <ForwardModal
        message={forwardMsg}
        chats={chats}
        onClose={() => setForwardMsg(null)}
        onConfirmForward={handleConfirmForward}
      />

      <StatusComposerModal
        open={statusComposerOpen}
        onClose={() => setStatusComposerOpen(false)}
        onPost={handlePostMyStatus}
      />

      <ImageLightbox data={lightbox} onClose={() => setLightbox(null)} />

      <Toast message={toast} />
    </div>
  )
}

export default App
