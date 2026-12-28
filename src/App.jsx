import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import { io } from 'socket.io-client'
import { Loader2 } from 'lucide-react'
import { INITIAL_COMMUNITIES } from './data/initialData'
import { AuthScreen } from './components/AuthScreen'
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
import { apiRequest, getToken, setToken } from './utils/api'
import {
  registerServiceWorker,
  getNotificationPermission,
  requestNotificationPermission,
  showLocalNotification,
} from './utils/notifications'
import {
  uid,
  generateWaveform,
  formatDuration,
  playChime,
} from './utils/helpers'
import './App.css'

const SETTINGS_KEY = 'apex_chat_settings_v2'
const ICE_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
}

function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    if (raw) return JSON.parse(raw)
  } catch {
    // ignore
  }
  return {
    theme: 'light',
    wallpaper: 'default',
    sound: true,
    enterToSend: true,
    readReceipts: true,
  }
}

function normalizeMessage(msg, myId) {
  return {
    ...msg,
    senderId: msg.senderId === myId ? 'me' : msg.senderId,
    reactions: (msg.reactions || []).map((r) => ({
      ...r,
      by: (r.by || []).map((id) => (id === myId ? 'me' : id)),
    })),
    options: msg.options
      ? msg.options.map((o) => ({
          ...o,
          votes: (o.votes || []).map((id) => (id === myId ? 'me' : id)),
        }))
      : undefined,
  }
}

function normalizeChat(chat, myId) {
  return {
    ...chat,
    memberIds: (chat.memberIds || []).map((id) => (id === myId ? 'me' : id)),
    admins: (chat.admins || []).map((id) => (id === myId ? 'me' : id)),
    messages: (chat.messages || []).map((m) => normalizeMessage(m, myId)),
  }
}

export function App() {
  const initialSettings = useMemo(() => loadSettings(), [])
  const [token, setAuthToken] = useState(() => getToken())
  const [authLoading, setAuthLoading] = useState(() => Boolean(getToken()))

  const [theme, setTheme] = useState(initialSettings.theme || 'light')
  const [settings, setSettings] = useState({
    wallpaper: initialSettings.wallpaper || 'default',
    sound: initialSettings.sound ?? true,
    enterToSend: initialSettings.enterToSend ?? true,
    readReceipts: initialSettings.readReceipts ?? true,
  })
  const [notifPerm, setNotifPerm] = useState(() => getNotificationPermission())

  const [profile, setProfile] = useState(null)
  const [contacts, setContacts] = useState([])
  const [chats, setChats] = useState([])
  const [statuses, setStatuses] = useState([])
  const [calls, setCalls] = useState([])
  const [communities] = useState(INITIAL_COMMUNITIES)

  const [activeTab, setActiveTab] = useState('chats')
  const [activeChatId, setActiveChatId] = useState(null)
  const [mobileShowChat, setMobileShowChat] = useState(false)
  const [drawerMode, setDrawerMode] = useState(null)

  const [typingMap, setTypingMap] = useState(() => ({})) // chatId -> Set<userId>
  const [viewingStatus, setViewingStatus] = useState(null)
  const [newChatModal, setNewChatModal] = useState({ open: false, mode: 'direct' })
  const [pollChatId, setPollChatId] = useState(null)
  const [forwardMsg, setForwardMsg] = useState(null)
  const [statusComposerOpen, setStatusComposerOpen] = useState(false)
  const [lightbox, setLightbox] = useState(null)
  const [toast, setToast] = useState(null)

  // Live WebRTC Call State
  const [activeCall, setActiveCall] = useState(null) // { callId, contactId, name, avatarUrl, avatarColor, type, offer? }
  const [callPhase, setCallPhase] = useState('calling') // 'calling' | 'incoming' | 'connected'
  const [localStream, setLocalStream] = useState(null)
  const [remoteStream, setRemoteStream] = useState(null)
  const [mediaError, setMediaError] = useState('')
  const [callMuted, setCallMuted] = useState(false)
  const [callCamOn, setCallCamOn] = useState(false)

  const socketRef = useRef(null)
  const pcRef = useRef(null)
  const localStreamRef = useRef(null)
  const activeCallRef = useRef(null)
  const activeChatIdRef = useRef(null)
  const myIdRef = useRef(null)
  const soundRef = useRef(settings.sound)
  const toastTimerRef = useRef(null)
  const typingStopTimerRef = useRef(null)

  useEffect(() => { activeCallRef.current = activeCall }, [activeCall])
  useEffect(() => { activeChatIdRef.current = activeChatId }, [activeChatId])
  useEffect(() => { myIdRef.current = profile?.id || null }, [profile?.id])
  useEffect(() => { soundRef.current = settings.sound }, [settings.sound])

  const showToast = useCallback((msg) => {
    clearTimeout(toastTimerRef.current)
    setToast(msg)
    toastTimerRef.current = setTimeout(() => setToast(null), 2800)
  }, [])

  // Cleanup toast timer
  useEffect(() => {
    return () => clearTimeout(toastTimerRef.current)
  }, [])

  // Register Service Worker & notification click listener
  useEffect(() => {
    registerServiceWorker()
    const onOpenChat = (e) => {
      if (e.detail?.chatId) {
        setActiveChatId(e.detail.chatId)
        setActiveTab('chats')
        setMobileShowChat(true)
      }
    }
    const onSwMsg = (e) => {
      if (e.data?.type === 'OPEN_CHAT' && e.data.chatId) {
        setActiveChatId(e.data.chatId)
        setActiveTab('chats')
        setMobileShowChat(true)
      }
    }
    window.addEventListener('apex:open-chat', onOpenChat)
    navigator.serviceWorker?.addEventListener('message', onSwMsg)
    return () => {
      window.removeEventListener('apex:open-chat', onOpenChat)
      navigator.serviceWorker?.removeEventListener('message', onSwMsg)
    }
  }, [])

  // Persist theme & UI settings
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...settings, theme }))
    } catch {
      // ignore
    }
  }, [theme, settings])

  const cleanupMediaAndPc = useCallback(() => {
    if (pcRef.current) {
      pcRef.current.onicecandidate = null
      pcRef.current.ontrack = null
      pcRef.current.close()
      pcRef.current = null
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop())
      localStreamRef.current = null
    }
    setLocalStream(null)
    setRemoteStream(null)
    setMediaError('')
    setCallMuted(false)
    setCallCamOn(false)
  }, [])

  const acquireMedia = useCallback(async (type) => {
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setMediaError('Browser media devices unavailable (HTTPS/localhost required).')
        return null
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: type === 'video',
      })
      localStreamRef.current = stream
      setLocalStream(stream)
      setCallCamOn(type === 'video')
      setMediaError('')
      return stream
    } catch {
      setMediaError('No microphone/camera access — signaling connected without local media.')
      return null
    }
  }, [])

  const createPeerConnection = useCallback((remoteUserId, callId) => {
    const pc = new RTCPeerConnection(ICE_CONFIG)
    pcRef.current = pc

    const remote = new MediaStream()
    setRemoteStream(remote)

    pc.ontrack = (event) => {
      event.streams[0]?.getTracks().forEach((track) => remote.addTrack(track))
    }

    pc.onicecandidate = (event) => {
      if (event.candidate && socketRef.current) {
        socketRef.current.emit('webrtc:ice', {
          toUserId: remoteUserId,
          callId,
          candidate: event.candidate,
        })
      }
    }

    return pc
  }, [])

  // Bootstrap REST + connect Socket.IO when authenticated
  useEffect(() => {
    if (!token) return
    let cancelled = false
    let socket = null

    async function connect() {
      try {
        const data = await apiRequest('/api/bootstrap', { token })
        if (cancelled) return
        const myId = data.profile.id
        myIdRef.current = myId
        setProfile(data.profile)
        setContacts(data.contacts || [])
        const normalizedChats = (data.chats || []).map((c) => normalizeChat(c, myId))
        setChats(normalizedChats)
        setStatuses(data.statuses || [])
        setCalls(data.calls || [])
        if (normalizedChats.length > 0 && !activeChatIdRef.current) {
          setActiveChatId(normalizedChats[0].id)
        }
        setAuthLoading(false)

        socket = io(window.location.origin, {
          auth: { token },
          transports: ['websocket', 'polling'],
        })
        socketRef.current = socket

        socket.on('presence:update', ({ userId, online, lastSeen }) => {
          setContacts((prev) =>
            prev.map((c) => (c.id === userId ? { ...c, online, lastSeen } : c))
          )
        })

        socket.on('contact:new', (user) => {
          if (user.id === myIdRef.current) return
          setContacts((prev) =>
            prev.some((c) => c.id === user.id) ? prev : [...prev, user]
          )
        })

        socket.on('contact:update', (user) => {
          if (user.id === myIdRef.current) {
            setProfile(user)
          } else {
            setContacts((prev) => prev.map((c) => (c.id === user.id ? user : c)))
          }
        })

        socket.on('chat:upsert', (rawChat) => {
          if (!rawChat) return
          const norm = normalizeChat(rawChat, myIdRef.current)
          socket.emit('chat:join', { chatId: norm.id })
          setChats((prev) => {
            const exists = prev.some((c) => c.id === norm.id)
            if (exists) return prev.map((c) => (c.id === norm.id ? norm : c))
            return [norm, ...prev]
          })
        })

        socket.on('chat:cleared', ({ chatId }) => {
          setChats((prev) =>
            prev.map((c) => (c.id === chatId ? { ...c, messages: [] } : c))
          )
        })

        socket.on('message:new', ({ chatId, message, senderName }) => {
          const myId = myIdRef.current
          const norm = normalizeMessage(message, myId)
          const isMine = norm.senderId === 'me'
          const viewingThisChat = activeChatIdRef.current === chatId && !document.hidden

          setChats((prev) =>
            prev.map((c) => {
              if (c.id !== chatId) return c
              if (c.messages.some((m) => m.id === norm.id)) return c
              return {
                ...c,
                archived: false,
                unreadCount: isMine || viewingThisChat ? 0 : (c.unreadCount || 0) + 1,
                messages: [...c.messages, norm],
              }
            })
          )

          if (!isMine && norm.type !== 'call') {
            if (soundRef.current) playChime('receive')
            if (viewingThisChat) {
              socket.emit('receipt:read', { chatId })
            } else {
              showLocalNotification({
                title: senderName || 'New message on Apex Chat',
                body:
                  norm.type === 'image'
                    ? 'Sent a photo'
                    : norm.type === 'audio'
                      ? 'Sent a voice message'
                      : norm.type === 'document'
                        ? `Sent ${norm.fileName}`
                        : norm.type === 'poll'
                          ? `Poll: ${norm.question}`
                          : norm.text,
                chatId,
              })
            }
          }
        })

        socket.on('typing:update', ({ chatId, userId, isTyping }) => {
          if (userId === myIdRef.current) return
          setTypingMap((prev) => {
            const nextSet = new Set(prev[chatId] || [])
            if (isTyping) nextSet.add(userId)
            else nextSet.delete(userId)
            return { ...prev, [chatId]: nextSet }
          })
        })

        socket.on('receipt:read', ({ chatId }) => {
          setChats((prev) =>
            prev.map((c) =>
              c.id === chatId
                ? {
                    ...c,
                    messages: c.messages.map((m) =>
                      m.senderId === 'me' ? { ...m, status: 'read' } : m
                    ),
                  }
                : c
            )
          )
        })

        socket.on('message:reactions', ({ chatId, messageId, reactions }) => {
          const myId = myIdRef.current
          const normReactions = (reactions || []).map((r) => ({
            ...r,
            by: (r.by || []).map((id) => (id === myId ? 'me' : id)),
          }))
          setChats((prev) =>
            prev.map((c) =>
              c.id === chatId
                ? {
                    ...c,
                    messages: c.messages.map((m) =>
                      m.id === messageId ? { ...m, reactions: normReactions } : m
                    ),
                  }
                : c
            )
          )
        })

        socket.on('message:edited', ({ chatId, messageId, text }) => {
          setChats((prev) =>
            prev.map((c) =>
              c.id === chatId
                ? {
                    ...c,
                    messages: c.messages.map((m) =>
                      m.id === messageId ? { ...m, text, edited: true } : m
                    ),
                  }
                : c
            )
          )
        })

        socket.on('message:deleted', ({ chatId, messageId }) => {
          setChats((prev) =>
            prev.map((c) =>
              c.id === chatId
                ? {
                    ...c,
                    messages: c.messages.map((m) =>
                      m.id === messageId
                        ? { ...m, deleted: true, reactions: [], starred: false }
                        : m
                    ),
                  }
                : c
            )
          )
        })

        socket.on('message:starred', ({ chatId, messageId, starred }) => {
          setChats((prev) =>
            prev.map((c) =>
              c.id === chatId
                ? {
                    ...c,
                    messages: c.messages.map((m) =>
                      m.id === messageId ? { ...m, starred } : m
                    ),
                  }
                : c
            )
          )
        })

        socket.on('poll:updated', ({ chatId, messageId, options }) => {
          const myId = myIdRef.current
          const normOpts = options.map((o) => ({
            ...o,
            votes: (o.votes || []).map((id) => (id === myId ? 'me' : id)),
          }))
          setChats((prev) =>
            prev.map((c) =>
              c.id === chatId
                ? {
                    ...c,
                    messages: c.messages.map((m) =>
                      m.id === messageId ? { ...m, options: normOpts } : m
                    ),
                  }
                : c
            )
          )
        })

        socket.on('status:updated', ({ statuses: list }) => {
          setStatuses(list || [])
        })

        socket.on('calls:updated', ({ calls: list }) => {
          setCalls(list || [])
        })

        // ===== WebRTC Incoming Signaling =====
        socket.on('webrtc:incoming', ({ callId, fromUser, callType, offer }) => {
          if (soundRef.current) playChime('call')
          setCallPhase('incoming')
          setActiveCall({
            callId,
            contactId: fromUser.id,
            name: fromUser.name,
            avatarUrl: fromUser.avatarUrl,
            avatarColor: fromUser.avatarColor,
            type: callType,
            offer,
          })
          showLocalNotification({
            title: `Incoming ${callType} call`,
            body: `${fromUser.name} is calling you on Apex Chat`,
            tag: `call-${callId}`,
          })
        })

        socket.on('webrtc:answer', async ({ answer }) => {
          if (pcRef.current && answer) {
            await pcRef.current.setRemoteDescription(new RTCSessionDescription(answer))
            setCallPhase('connected')
          }
        })

        socket.on('webrtc:ice', async ({ candidate }) => {
          if (pcRef.current && candidate) {
            try {
              await pcRef.current.addIceCandidate(new RTCIceCandidate(candidate))
            } catch {
              // ignore late ICE candidates
            }
          }
        })

        socket.on('webrtc:rejected', () => {
          cleanupMediaAndPc()
          setActiveCall(null)
          showToast('Call declined')
        })

        socket.on('webrtc:hangup', () => {
          cleanupMediaAndPc()
          setActiveCall(null)
          showToast('Call ended')
        })
      } catch {
        if (!cancelled) {
          setToken(null)
          setAuthToken(null)
          setAuthLoading(false)
        }
      }
    }

    connect()

    return () => {
      cancelled = true
      if (socket) {
        socket.disconnect()
        socketRef.current = null
      }
      cleanupMediaAndPc()
    }
  }, [token, cleanupMediaAndPc, showToast])

  const contactsMap = useMemo(() => {
    const map = {}
    contacts.forEach((c) => { map[c.id] = c })
    if (profile) map[profile.id] = profile
    return map
  }, [contacts, profile])

  const activeChat = useMemo(
    () => chats.find((c) => c.id === activeChatId) || null,
    [chats, activeChatId]
  )

  const typingChatIds = useMemo(() => {
    const set = new Set()
    Object.entries(typingMap).forEach(([cid, users]) => {
      if (users && users.size > 0) set.add(cid)
    })
    return set
  }, [typingMap])

  const totalUnread = useMemo(
    () => chats.filter((c) => !c.archived).reduce((sum, c) => sum + (c.unreadCount || 0), 0),
    [chats]
  )

  const myStatus = useMemo(
    () => statuses.find((s) => s.contactId === profile?.id) || null,
    [statuses, profile?.id]
  )

  const otherStatuses = useMemo(
    () => statuses.filter((s) => s.contactId !== profile?.id),
    [statuses, profile?.id]
  )

  const hasUnviewedStatus = useMemo(
    () => otherStatuses.some((s) => !s.viewed),
    [otherStatuses]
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

  const handleAuthenticated = (newToken, user) => {
    setToken(newToken)
    setProfile(user)
    setAuthLoading(true)
    setAuthToken(newToken)
  }

  const handleLogout = () => {
    socketRef.current?.disconnect()
    socketRef.current = null
    cleanupMediaAndPc()
    setToken(null)
    setAuthToken(null)
    setProfile(null)
    setChats([])
    setContacts([])
    setStatuses([])
    setCalls([])
    setActiveChatId(null)
    setDrawerMode(null)
    setActiveCall(null)
    showToast('Signed out')
  }

  const handleSelectChat = (chatId) => {
    setActiveChatId(chatId)
    setActiveTab('chats')
    setMobileShowChat(true)
    setChats((prev) =>
      prev.map((c) => (c.id === chatId ? { ...c, unreadCount: 0 } : c))
    )
    socketRef.current?.emit('receipt:read', { chatId })
  }

  const emitMessage = (chatId, payload) => {
    if (!socketRef.current) return
    if (soundRef.current && payload.type !== 'call') playChime('send')
    socketRef.current.emit('message:send', { chatId, ...payload }, (res) => {
      if (res?.error) showToast(res.error)
    })
  }

  const handleSendText = (chatId, text, replyToId = null) => {
    socketRef.current?.emit('typing:stop', { chatId })
    emitMessage(chatId, { type: 'text', text, replyToId })
  }

  const handleSendImage = (chatId, imageUrl, caption = '') => {
    emitMessage(chatId, { type: 'image', imageUrl, caption })
    showToast('Photo sent')
  }

  const handleSendDocument = (chatId, fileName, fileSize) => {
    emitMessage(chatId, { type: 'document', fileName, fileSize })
    showToast(`Sent ${fileName}`)
  }

  const handleSendAudio = (chatId, duration) => {
    emitMessage(chatId, {
      type: 'audio',
      duration,
      waveform: generateWaveform(Date.now() % 997, 30),
    })
    showToast('Voice note sent')
  }

  const handleCreatePoll = (question, optionTexts) => {
    if (!pollChatId) return
    emitMessage(pollChatId, { type: 'poll', question, options: optionTexts })
    showToast('Poll created')
  }

  const handleVotePoll = (chatId, messageId, optionId) => {
    socketRef.current?.emit('poll:vote', { chatId, messageId, optionId })
  }

  const handleReact = (chatId, messageId, emoji) => {
    socketRef.current?.emit('message:react', { chatId, messageId, emoji })
  }

  const handleStar = (chatId, messageId) => {
    socketRef.current?.emit('message:star', { chatId, messageId })
  }

  const handleEditSave = (chatId, messageId, newText) => {
    socketRef.current?.emit('message:edit', { chatId, messageId, text: newText })
    showToast('Message updated')
  }

  const handleDeleteMessage = (chatId, messageId) => {
    socketRef.current?.emit('message:delete', { chatId, messageId })
    showToast('Message deleted')
  }

  const handleConfirmForward = (targetChatId, message) => {
    emitMessage(targetChatId, {
      type: message.type,
      text: message.text,
      caption: message.caption,
      imageUrl: message.imageUrl,
      fileName: message.fileName,
      fileSize: message.fileSize,
      duration: message.duration,
      waveform: message.waveform,
      forwarded: true,
    })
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
    if (socketRef.current) {
      socketRef.current.emit(value ? 'typing:start' : 'typing:stop', { chatId })
      clearTimeout(typingStopTimerRef.current)
      if (value) {
        typingStopTimerRef.current = setTimeout(() => {
          socketRef.current?.emit('typing:stop', { chatId })
        }, 2500)
      }
    }
  }

  const handleChatAction = async (chatId, action) => {
    const target = chats.find((c) => c.id === chatId)
    if (!target) return

    if (action === 'pin' || action === 'mute' || action === 'favorite' || action === 'archive' || action === 'disappearing') {
      const key =
        action === 'pin'
          ? 'pinned'
          : action === 'mute'
            ? 'muted'
            : action === 'favorite'
              ? 'favorite'
              : action === 'archive'
                ? 'archived'
                : 'disappearing'
      const nextVal = !target[key]
      setChats((prev) =>
        prev.map((c) => (c.id === chatId ? { ...c, [key]: nextVal } : c))
      )
      await apiRequest(`/api/chats/${chatId}/prefs`, {
        method: 'PATCH',
        body: { [key]: nextVal },
      }).catch(() => {})
      showToast(`Updated ${key}`)
    } else if (action === 'markRead' || action === 'markUnread') {
      const unreadCount = action === 'markRead' ? 0 : 1
      setChats((prev) =>
        prev.map((c) => (c.id === chatId ? { ...c, unreadCount } : c))
      )
      await apiRequest(`/api/chats/${chatId}/prefs`, {
        method: 'PATCH',
        body: { unreadCount },
      }).catch(() => {})
    } else if (action === 'clear') {
      await apiRequest(`/api/chats/${chatId}/clear`, { method: 'POST' }).catch(() => {})
      showToast('Messages cleared')
    } else if (action === 'delete') {
      await apiRequest(`/api/chats/${chatId}`, { method: 'DELETE' }).catch(() => {})
      setChats((prev) => prev.filter((c) => c.id !== chatId))
      if (activeChatId === chatId) {
        setActiveChatId(null)
        setDrawerMode(null)
      }
      showToast('Chat deleted')
    }
  }

  const handleMarkAllRead = async () => {
    setChats((prev) => prev.map((c) => ({ ...c, unreadCount: 0 })))
    await apiRequest('/api/chats/mark-all-read', { method: 'POST' }).catch(() => {})
    showToast('All chats marked as read')
  }

  const handleStartDirectChat = async (contactId) => {
    try {
      const { chat } = await apiRequest('/api/chats/direct', {
        method: 'POST',
        body: { contactId },
      })
      const norm = normalizeChat(chat, profile.id)
      setChats((prev) =>
        prev.some((c) => c.id === norm.id)
          ? prev.map((c) => (c.id === norm.id ? norm : c))
          : [norm, ...prev]
      )
      setActiveChatId(norm.id)
      setActiveTab('chats')
      setMobileShowChat(true)
    } catch (err) {
      showToast(err.message)
    }
  }

  const handleCreateGroup = async (groupName, memberIds) => {
    try {
      const { chat } = await apiRequest('/api/chats/group', {
        method: 'POST',
        body: { name: groupName, memberIds },
      })
      const norm = normalizeChat(chat, profile.id)
      setChats((prev) => [norm, ...prev.filter((c) => c.id !== norm.id)])
      setActiveChatId(norm.id)
      setActiveTab('chats')
      setMobileShowChat(true)
      showToast(`Group "${groupName}" created`)
    } catch (err) {
      showToast(err.message)
    }
  }

  // ===== Live WebRTC Call Controls =====
  const handleStartCall = async (contactId, type = 'voice') => {
    const contact = contacts.find((c) => c.id === contactId) || contacts[0]
    if (!contact) return
    const callId = uid('call')
    if (settings.sound) playChime('call')
    setCallPhase('calling')
    setActiveCall({
      callId,
      contactId: contact.id,
      name: contact.name,
      avatarUrl: contact.avatarUrl,
      avatarColor: contact.avatarColor,
      type,
    })

    const stream = await acquireMedia(type)
    const pc = createPeerConnection(contact.id, callId)
    if (stream) {
      stream.getTracks().forEach((track) => pc.addTrack(track, stream))
    }
    const offer = await pc.createOffer({
      offerToReceiveAudio: true,
      offerToReceiveVideo: type === 'video',
    })
    await pc.setLocalDescription(offer)
    socketRef.current?.emit('webrtc:offer', {
      toUserId: contact.id,
      callId,
      callType: type,
      offer,
    })
  }

  const handleAcceptCall = async (call) => {
    setCallPhase('connected')
    const stream = await acquireMedia(call.type)
    const pc = createPeerConnection(call.contactId, call.callId)
    if (stream) {
      stream.getTracks().forEach((track) => pc.addTrack(track, stream))
    }
    if (call.offer) {
      await pc.setRemoteDescription(new RTCSessionDescription(call.offer))
      const answer = await pc.createAnswer()
      await pc.setLocalDescription(answer)
      socketRef.current?.emit('webrtc:answer', {
        toUserId: call.contactId,
        callId: call.callId,
        answer,
      })
    }
  }

  const handleRejectCall = (call) => {
    socketRef.current?.emit('webrtc:reject', {
      toUserId: call.contactId,
      callId: call.callId,
    })
    cleanupMediaAndPc()
    setActiveCall(null)
  }

  const handleHangUp = (call, durationSec) => {
    socketRef.current?.emit('webrtc:hangup', {
      toUserId: call.contactId,
      callId: call.callId,
      callType: call.type,
      durationSec,
    })
    cleanupMediaAndPc()
    setActiveCall(null)
    showToast(durationSec > 0 ? `Call ended (${formatDuration(durationSec)})` : 'Call ended')
  }

  const handleToggleMute = () => {
    const next = !callMuted
    setCallMuted(next)
    localStreamRef.current?.getAudioTracks().forEach((t) => { t.enabled = !next })
  }

  const handleToggleCam = () => {
    const next = !callCamOn
    setCallCamOn(next)
    localStreamRef.current?.getVideoTracks().forEach((t) => { t.enabled = next })
  }

  const handlePostMyStatus = async (text, bg) => {
    try {
      const { statuses: list } = await apiRequest('/api/statuses', {
        method: 'POST',
        body: { type: 'text', text, bg },
      })
      setStatuses(list || [])
      showToast('Status update posted')
    } catch (err) {
      showToast(err.message)
    }
  }

  const handleViewStatus = (st) => {
    setViewingStatus(st)
    if (st.contactId !== profile?.id) {
      setStatuses((prev) =>
        prev.map((s) => (s.id === st.id ? { ...s, viewed: true } : s))
      )
    }
  }

  const handleReplyToStatus = async (contactId, text) => {
    const existing = chats.find((c) => c.type === 'direct' && c.contactId === contactId)
    if (existing) {
      handleSelectChat(existing.id)
      handleSendText(existing.id, text)
    } else {
      await handleStartDirectChat(contactId)
    }
  }

  const handleUpdateProfile = async (patch) => {
    try {
      const { user } = await apiRequest('/api/profile', {
        method: 'PATCH',
        body: patch,
      })
      setProfile(user)
      showToast('Profile saved')
    } catch (err) {
      showToast(err.message)
    }
  }

  const handleRequestNotifications = async () => {
    const perm = await requestNotificationPermission()
    setNotifPerm(perm)
    showToast(
      perm === 'granted'
        ? 'Push notifications enabled'
        : perm === 'denied'
          ? 'Notifications blocked by browser'
          : 'Notifications unavailable'
    )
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
      document.getElementById(`msg-${msgId}`)?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      })
    }, 120)
  }

  if (!token) {
    return (
      <>
        <AuthScreen onAuthenticated={handleAuthenticated} />
        <Toast message={toast} />
      </>
    )
  }

  if (authLoading || !profile) {
    return (
      <div className="auth-page">
        <div className="auth-card" style={{ textAlign: 'center', padding: 48 }}>
          <Loader2 size={32} className="spin" style={{ color: 'var(--accent)' }} />
          <p style={{ marginTop: 14, color: 'var(--text-secondary)' }}>Connecting to Apex Chat…</p>
        </div>
      </div>
    )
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
            statuses={otherStatuses}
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
            onUpdateProfile={handleUpdateProfile}
            notificationPermission={notifPerm}
            onRequestNotifications={handleRequestNotifications}
            onLogout={handleLogout}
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

      <StatusViewer
        status={viewingStatus}
        onClose={() => setViewingStatus(null)}
        onReply={handleReplyToStatus}
      />

      <CallOverlay
        call={activeCall}
        phase={callPhase}
        localStream={localStream}
        remoteStream={remoteStream}
        mediaError={mediaError}
        muted={callMuted}
        camOn={callCamOn}
        onAccept={handleAcceptCall}
        onReject={handleRejectCall}
        onHangUp={handleHangUp}
        onToggleMute={handleToggleMute}
        onToggleCam={handleToggleCam}
      />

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
