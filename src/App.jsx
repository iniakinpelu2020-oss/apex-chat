import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import { Loader2 } from 'lucide-react'
import { AuthScreen } from './components/AuthScreen'
import { NavRail } from './components/NavRail'
import { Sidebar } from './components/Sidebar'
import { ChatWindow } from './components/ChatWindow'
import { RightDrawer } from './components/RightDrawer'
import { StatusViewer } from './components/StatusViewer'
import { CallOverlay } from './components/CallOverlay'
import { AiPanel } from './components/AiPanel'
import {
  NewChatModal,
  PollModal,
  ForwardModal,
  StatusComposerModal,
  ImageLightbox,
} from './components/Modals'
import { Toast } from './components/Toast'
import { getSmartReplies } from './utils/ai'
import {
  supabase,
  getSignedMediaUrl,
  sanitizeUsername,
  colorForId,
  uploadChatMedia,
} from './utils/supabase'
import {
  registerServiceWorker,
  getNotificationPermission,
  requestNotificationPermission,
  showLocalNotification,
} from './utils/notifications'
import { uid, formatDuration, playChime } from './utils/helpers'
import './App.css'

const SETTINGS_KEY = 'apex_chat_settings_v3'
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

async function mapDbMessage(row, myId, otherLastReadMs = 0) {
  let imageUrl = null
  if (row.kind === 'image' && row.media_path) {
    imageUrl = await getSignedMediaUrl('chat-media', row.media_path)
  }
  const ts = new Date(row.created_at).getTime()
  const isMine = row.sender_id === myId
  return {
    id: row.id,
    chatId: row.conversation_id,
    senderId: isMine ? 'me' : row.sender_id,
    type: row.kind === 'image' ? 'image' : 'text',
    text: row.kind === 'text' ? row.body || '' : '',
    caption: row.kind === 'image' ? row.body || '' : '',
    imageUrl,
    mediaPath: row.media_path || null,
    status: isMine ? (otherLastReadMs >= ts ? 'read' : 'delivered') : 'read',
    reactions: [],
    starred: false,
    timestamp: ts,
  }
}

export function App() {
  const initialSettings = useMemo(() => loadSettings(), [])
  const [session, setSession] = useState(null)
  const [authReady, setAuthReady] = useState(false)
  const [dataLoading, setDataLoading] = useState(false)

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
  const [communities] = useState([])
  const [onlineIds, setOnlineIds] = useState(() => new Set())

  const [activeTab, setActiveTab] = useState('chats')
  const [activeChatId, setActiveChatId] = useState(null)
  const [mobileShowChat, setMobileShowChat] = useState(false)
  const [drawerMode, setDrawerMode] = useState(null)

  const [typingMap, setTypingMap] = useState(() => ({}))
  const [viewingStatus, setViewingStatus] = useState(null)
  const [newChatModal, setNewChatModal] = useState({ open: false, mode: 'direct' })
  const [pollChatId, setPollChatId] = useState(null)
  const [forwardMsg, setForwardMsg] = useState(null)
  const [statusComposerOpen, setStatusComposerOpen] = useState(false)
  const [lightbox, setLightbox] = useState(null)
  const [toast, setToast] = useState(null)
  const [smartReplies, setSmartReplies] = useState([])

  // Live WebRTC Call State (signaled via Supabase Realtime Broadcast)
  const [activeCall, setActiveCall] = useState(null)
  const [callPhase, setCallPhase] = useState('calling')
  const [localStream, setLocalStream] = useState(null)
  const [remoteStream, setRemoteStream] = useState(null)
  const [mediaError, setMediaError] = useState('')
  const [callMuted, setCallMuted] = useState(false)
  const [callCamOn, setCallCamOn] = useState(false)

  const pcRef = useRef(null)
  const localStreamRef = useRef(null)
  const rtcChannelRef = useRef(null)
  const chatChannelsRef = useRef(new Map())
  const activeChatIdRef = useRef(null)
  const myIdRef = useRef(null)
  const soundRef = useRef(settings.sound)
  const toastTimerRef = useRef(null)
  const typingStopTimerRef = useRef(null)
  const contactsRef = useRef([])

  useEffect(() => { activeChatIdRef.current = activeChatId }, [activeChatId])
  useEffect(() => { myIdRef.current = session?.user?.id || null }, [session?.user?.id])
  useEffect(() => { soundRef.current = settings.sound }, [settings.sound])
  useEffect(() => { contactsRef.current = contacts }, [contacts])

  const showToast = useCallback((msg) => {
    clearTimeout(toastTimerRef.current)
    setToast(msg)
    toastTimerRef.current = setTimeout(() => setToast(null), 2800)
  }, [])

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

  // Watch Supabase Auth session
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session || null)
      setAuthReady(true)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession || null)
      setAuthReady(true)
    })
    return () => listener?.subscription?.unsubscribe()
  }, [])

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

  const sendRtcSignal = useCallback(async (toUserId, event, payload) => {
    const ch = supabase.channel(`rtc:${toUserId}`)
    await ch.subscribe()
    await ch.send({ type: 'broadcast', event, payload })
    supabase.removeChannel(ch)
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

  const createPeerConnection = useCallback(
    (remoteUserId, callId) => {
      const pc = new RTCPeerConnection(ICE_CONFIG)
      pcRef.current = pc
      const remote = new MediaStream()
      setRemoteStream(remote)
      pc.ontrack = (event) => {
        event.streams[0]?.getTracks().forEach((track) => remote.addTrack(track))
      }
      pc.onicecandidate = (event) => {
        if (event.candidate) {
          sendRtcSignal(remoteUserId, 'ice', { callId, candidate: event.candidate })
        }
      }
      return pc
    },
    [sendRtcSignal]
  )

  const ensureProfile = useCallback(async (user) => {
    const { data: existing } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle()

    if (existing) return existing

    const fallbackName =
      user.user_metadata?.display_name || user.email?.split('@')[0] || 'Apex User'
    const fallbackUsername =
      sanitizeUsername(user.user_metadata?.username || fallbackName) || `user_${user.id.slice(0, 6)}`
    const { data: created } = await supabase
      .from('profiles')
      .upsert({
        id: user.id,
        username: fallbackUsername.length >= 3 ? fallbackUsername : `usr_${user.id.slice(0, 6)}`,
        display_name: fallbackName,
      })
      .select('*')
      .single()
    return created
  }, [])

  const loadMessagesForChat = useCallback(async (chatId, myId, otherLastReadMs = 0) => {
    const { data: rows } = await supabase
      .from('messages')
      .select('*')
      .eq('conversation_id', chatId)
      .order('created_at', { ascending: true })
      .limit(200)
    if (!rows) return []
    return Promise.all(rows.map((r) => mapDbMessage(r, myId, otherLastReadMs)))
  }, [])

  const loadStatuses = useCallback(async (profilesMap) => {
    const { data: rows } = await supabase
      .from('statuses')
      .select('*')
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: true })
    if (!rows) return []

    const grouped = new Map()
    for (const r of rows) {
      const user = profilesMap[r.user_id]
      if (!grouped.has(r.user_id)) {
        grouped.set(r.user_id, {
          id: `st_${r.user_id}`,
          contactId: r.user_id,
          name: user?.name || 'User',
          avatarUrl: user?.avatarUrl || null,
          avatarColor: user?.avatarColor || colorForId(r.user_id),
          viewed: false,
          items: [],
        })
      }
      let img = null
      if (r.kind === 'image' && r.media_path) {
        img = await getSignedMediaUrl('status-media', r.media_path)
      }
      grouped.get(r.user_id).items.push({
        id: r.id,
        type: r.kind === 'image' ? 'image' : 'text',
        text: r.body || '',
        caption: r.kind === 'image' ? r.body || '' : '',
        imageUrl: img,
        bg: r.bg_color || 'linear-gradient(135deg, #008069 0%, #00a884 100%)',
        timestamp: new Date(r.created_at).getTime(),
      })
    }
    return Array.from(grouped.values())
  }, [])

  const loadAllData = useCallback(
    async (user) => {
      setDataLoading(true)
      try {
        const myProfRow = await ensureProfile(user)
        const myAvatarUrl = myProfRow?.avatar_path
          ? await getSignedMediaUrl('avatars', myProfRow.avatar_path)
          : null

        const myProfileObj = {
          id: user.id,
          name: myProfRow?.display_name || myProfRow?.username || 'Me',
          username: myProfRow?.username || '',
          phone: user.email || '',
          about: myProfRow?.about || 'Hey there! I am using Apex Chat.',
          avatarUrl: myAvatarUrl,
          avatarColor: colorForId(user.id),
        }
        setProfile(myProfileObj)

        const { data: allProfiles } = await supabase
          .from('profiles')
          .select('*')
          .neq('id', user.id)
          .order('display_name', { ascending: true })

        const mappedContacts = await Promise.all(
          (allProfiles || []).map(async (p) => ({
            id: p.id,
            name: p.display_name || p.username,
            username: p.username,
            phone: `@${p.username}`,
            about: p.about || 'Hey there! I am using Apex Chat.',
            avatarUrl: p.avatar_path ? await getSignedMediaUrl('avatars', p.avatar_path) : null,
            avatarColor: colorForId(p.id),
            online: false,
            lastSeen: new Date(p.created_at).getTime(),
          }))
        )
        setContacts(mappedContacts)

        const profilesMap = { [user.id]: myProfileObj }
        mappedContacts.forEach((c) => { profilesMap[c.id] = c })

        // Load direct chats via get_inbox RPC
        const [{ data: dmRows }, { data: grpRows }] = await Promise.all([
          supabase.rpc('get_inbox'),
          supabase.rpc('get_conversations', { kind_filter: 'group' }),
        ])

        const dmChats = await Promise.all(
          (dmRows || []).map(async (r) => {
            const otherReadMs = r.other_last_read_at
              ? new Date(r.other_last_read_at).getTime()
              : 0
            const msgs = await loadMessagesForChat(r.conversation_id, user.id, otherReadMs)
            const avatarUrl = r.other_avatar_path
              ? await getSignedMediaUrl('avatars', r.other_avatar_path)
              : null
            return {
              id: r.conversation_id,
              type: 'direct',
              contactId: r.other_id,
              name: r.other_display_name || r.other_username,
              avatarUrl,
              avatarColor: colorForId(r.other_id),
              memberIds: ['me', r.other_id],
              admins: [],
              pinned: false,
              muted: false,
              archived: false,
              favorite: false,
              unreadCount: Number(r.unread_count || 0),
              disappearing: false,
              draft: '',
              messages: msgs,
            }
          })
        )

        const groupChats = await Promise.all(
          (grpRows || []).map(async (g) => {
            const msgs = await loadMessagesForChat(g.conversation_id, user.id, 0)
            return {
              id: g.conversation_id,
              type: 'group',
              contactId: null,
              name: g.title || 'Group',
              description: `${g.member_count || 0} members`,
              avatarUrl: null,
              avatarColor: colorForId(g.conversation_id),
              memberIds: ['me'],
              admins: ['me'],
              pinned: false,
              muted: false,
              archived: false,
              favorite: false,
              unreadCount: Number(g.unread_count || 0),
              disappearing: false,
              draft: '',
              messages: msgs,
            }
          })
        )

        const combined = [...dmChats, ...groupChats]
        setChats(combined)
        if (combined.length > 0 && !activeChatIdRef.current) {
          setActiveChatId(combined[0].id)
        }

        const stList = await loadStatuses(profilesMap)
        setStatuses(stList)

        // Optional call logs table (won't error if not yet created in Supabase)
        const { data: callRows } = await supabase
          .from('apex_calls')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(30)
        if (callRows) {
          setCalls(
            callRows.map((cl) => {
              const otherId = cl.caller_id === user.id ? cl.callee_id : cl.caller_id
              const other = profilesMap[otherId]
              const m = Math.floor((cl.duration_sec || 0) / 60)
              const s = (cl.duration_sec || 0) % 60
              return {
                id: cl.id,
                contactId: otherId,
                name: other?.name || 'User',
                avatarUrl: other?.avatarUrl || null,
                avatarColor: other?.avatarColor || colorForId(otherId),
                type: cl.call_type,
                direction: cl.caller_id === user.id ? 'outgoing' : 'incoming',
                missed: Boolean(cl.missed),
                duration: cl.duration_sec > 0 ? `${m}:${s < 10 ? '0' : ''}${s}` : '',
                timestamp: new Date(cl.created_at).getTime(),
              }
            })
          )
        }
      } finally {
        setDataLoading(false)
      }
    },
    [ensureProfile, loadMessagesForChat, loadStatuses]
  )

  // Load data & subscribe to Supabase Realtime when signed in
  useEffect(() => {
    const user = session?.user
    if (!user) return

    const t = setTimeout(() => {
      loadAllData(user)
    }, 0)

    // 1. Global Presence
    const presenceCh = supabase.channel('apex:presence', {
      config: { presence: { key: user.id } },
    })
    presenceCh
      .on('presence', { event: 'sync' }, () => {
        const state = presenceCh.presenceState()
        setOnlineIds(new Set(Object.keys(state)))
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await presenceCh.track({ user_id: user.id, online_at: new Date().toISOString() })
        }
      })

    // 2. Realtime Postgres Changes for messages
    const msgCh = supabase
      .channel('apex:messages')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        async (payload) => {
          const row = payload.new
          const mapped = await mapDbMessage(row, user.id, 0)
          const isMine = mapped.senderId === 'me'
          const viewing = activeChatIdRef.current === row.conversation_id && !document.hidden

          setChats((prev) => {
            const exists = prev.some((c) => c.id === row.conversation_id)
            if (!exists) {
              loadAllData(user)
              return prev
            }
            return prev.map((c) => {
              if (c.id !== row.conversation_id) return c
              if (c.messages.some((m) => m.id === mapped.id)) return c
              return {
                ...c,
                unreadCount: isMine || viewing ? 0 : (c.unreadCount || 0) + 1,
                messages: [...c.messages, mapped],
              }
            })
          })

          if (!isMine) {
            if (soundRef.current) playChime('receive')
            if (viewing) {
              supabase.rpc('mark_read', { conv: row.conversation_id })
            } else {
              const sender = contactsRef.current.find((c) => c.id === row.sender_id)
              showLocalNotification({
                title: sender?.name || 'New message on Apex Chat',
                body: mapped.type === 'image' ? 'Sent a photo' : mapped.text,
                chatId: row.conversation_id,
              })
            }
          }
        }
      )
      .subscribe()

    // 3. WebRTC Signaling channel for this user
    const rtcCh = supabase
      .channel(`rtc:${user.id}`)
      .on('broadcast', { event: 'offer' }, ({ payload }) => {
        if (soundRef.current) playChime('call')
        setCallPhase('incoming')
        setActiveCall({
          callId: payload.callId,
          contactId: payload.fromUser.id,
          name: payload.fromUser.name,
          avatarUrl: payload.fromUser.avatarUrl,
          avatarColor: payload.fromUser.avatarColor,
          type: payload.callType,
          offer: payload.offer,
        })
        showLocalNotification({
          title: `Incoming ${payload.callType} call`,
          body: `${payload.fromUser.name} is calling you on Apex Chat`,
          tag: `call-${payload.callId}`,
        })
      })
      .on('broadcast', { event: 'answer' }, async ({ payload }) => {
        if (pcRef.current && payload.answer) {
          await pcRef.current.setRemoteDescription(new RTCSessionDescription(payload.answer))
          setCallPhase('connected')
        }
      })
      .on('broadcast', { event: 'ice' }, async ({ payload }) => {
        if (pcRef.current && payload.candidate) {
          try {
            await pcRef.current.addIceCandidate(new RTCIceCandidate(payload.candidate))
          } catch {
            // ignore late ICE
          }
        }
      })
      .on('broadcast', { event: 'reject' }, () => {
        cleanupMediaAndPc()
        setActiveCall(null)
        showToast('Call declined')
      })
      .on('broadcast', { event: 'hangup' }, () => {
        cleanupMediaAndPc()
        setActiveCall(null)
        showToast('Call ended')
      })
      .subscribe()
    rtcChannelRef.current = rtcCh

    return () => {
      clearTimeout(t)
      supabase.removeChannel(presenceCh)
      supabase.removeChannel(msgCh)
      supabase.removeChannel(rtcCh)
      rtcChannelRef.current = null
      cleanupMediaAndPc()
    }
  }, [session?.user, loadAllData, cleanupMediaAndPc, showToast])

  // Subscribe to typing broadcast on active chat
  useEffect(() => {
    if (!activeChatId || !session?.user) return
    const channelsMap = chatChannelsRef.current
    const chName = `chat:${activeChatId}`
    if (channelsMap.has(chName)) return

    const ch = supabase
      .channel(chName)
      .on('broadcast', { event: 'typing' }, ({ payload }) => {
        if (payload.userId === session.user.id) return
        setTypingMap((prev) => {
          const nextSet = new Set(prev[activeChatId] || [])
          if (payload.isTyping) nextSet.add(payload.userId)
          else nextSet.delete(payload.userId)
          return { ...prev, [activeChatId]: nextSet }
        })
      })
      .subscribe()

    channelsMap.set(chName, ch)

    return () => {
      supabase.removeChannel(ch)
      channelsMap.delete(chName)
    }
  }, [activeChatId, session?.user])

  const contactsWithPresence = useMemo(
    () => contacts.map((c) => ({ ...c, online: onlineIds.has(c.id) })),
    [contacts, onlineIds]
  )

  const contactsMap = useMemo(() => {
    const map = {}
    contactsWithPresence.forEach((c) => { map[c.id] = c })
    if (profile) map[profile.id] = profile
    return map
  }, [contactsWithPresence, profile])

  const activeChat = useMemo(
    () => chats.find((c) => c.id === activeChatId) || null,
    [chats, activeChatId]
  )

  const lastMsg = activeChat?.messages?.[activeChat.messages.length - 1]
  const lastMsgId = lastMsg?.id || null
  const lastMsgIncoming = Boolean(lastMsg && lastMsg.senderId !== 'me' && lastMsg.text)

  useEffect(() => {
    let cancelled = false
    if (!activeChat || !lastMsgIncoming) {
      const t = setTimeout(() => {
        if (!cancelled) setSmartReplies([])
      }, 0)
      return () => {
        cancelled = true
        clearTimeout(t)
      }
    }
    const recent = activeChat.messages
      .filter((m) => !m.deleted && m.text)
      .slice(-6)
      .map((m) => ({
        role: m.senderId === 'me' ? 'assistant' : 'user',
        content: m.text,
      }))
    getSmartReplies(recent).then((replies) => {
      if (!cancelled) setSmartReplies(replies)
    })
    return () => {
      cancelled = true
    }
  }, [activeChatId, lastMsgId, lastMsgIncoming]) // eslint-disable-line react-hooks/exhaustive-deps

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

  const handleLogout = async () => {
    cleanupMediaAndPc()
    await supabase.auth.signOut()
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
    supabase.rpc('mark_read', { conv: chatId })
  }

  const broadcastTyping = (chatId, isTyping) => {
    const ch = chatChannelsRef.current.get(`chat:${chatId}`)
    if (ch && profile) {
      ch.send({ type: 'broadcast', event: 'typing', payload: { userId: profile.id, isTyping } })
    }
  }

  const handleSendText = async (chatId, text) => {
    if (!session?.user) return
    broadcastTyping(chatId, false)
    if (soundRef.current) playChime('send')
    const { error } = await supabase.from('messages').insert({
      conversation_id: chatId,
      sender_id: session.user.id,
      kind: 'text',
      body: text,
    })
    if (error) showToast(error.message)
  }

  const handleSendImage = async (chatId, dataUrl, caption = '') => {
    if (!session?.user) return
    try {
      const res = await fetch(dataUrl)
      const blob = await res.blob()
      const file = new File([blob], `${caption || 'photo'}.jpg`, { type: blob.type || 'image/jpeg' })
      const path = await uploadChatMedia(session.user.id, file)
      const { error } = await supabase.from('messages').insert({
        conversation_id: chatId,
        sender_id: session.user.id,
        kind: 'image',
        body: caption || '',
        media_path: path,
        media_type: file.type,
        media_size: file.size,
      })
      if (error) throw error
      showToast('Photo sent')
    } catch (err) {
      showToast(err.message || 'Failed to send photo')
    }
  }

  const handleSendDocument = (chatId, fileName, fileSize) => {
    handleSendText(chatId, `Document: ${fileName} (${fileSize})`)
  }

  const handleSendAudio = (chatId, duration) => {
    handleSendText(chatId, `Voice message (${formatDuration(duration)})`)
  }

  const handleCreatePoll = (question, optionTexts) => {
    if (!pollChatId) return
    handleSendText(pollChatId, `Poll: ${question}\n${optionTexts.map((o, i) => `${i + 1}. ${o}`).join('\n')}`)
    showToast('Poll sent')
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
            const idx = list.findIndex((r) => r.emoji === emoji)
            if (idx >= 0) {
              const target = list[idx]
              const hasMe = target.by.includes('me')
              const nextBy = hasMe ? target.by.filter((id) => id !== 'me') : [...target.by, 'me']
              if (nextBy.length === 0) list.splice(idx, 1)
              else list[idx] = { ...target, by: nextBy }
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
    setChats((prev) =>
      prev.map((c) =>
        c.id === chatId
          ? { ...c, messages: c.messages.map((m) => (m.id === msgId ? { ...m, starred: !m.starred } : m)) }
          : c
      )
    )
  }

  const handleEditSave = (chatId, msgId, newText) => {
    setChats((prev) =>
      prev.map((c) =>
        c.id === chatId
          ? { ...c, messages: c.messages.map((m) => (m.id === msgId ? { ...m, text: newText, edited: true } : m)) }
          : c
      )
    )
    showToast('Message updated')
  }

  const handleDeleteMessage = (chatId, msgId) => {
    setChats((prev) =>
      prev.map((c) =>
        c.id === chatId
          ? { ...c, messages: c.messages.map((m) => (m.id === msgId ? { ...m, deleted: true, reactions: [], starred: false } : m)) }
          : c
      )
    )
    showToast('Message deleted')
  }

  const handleConfirmForward = (targetChatId, message) => {
    handleSendText(targetChatId, message.text || message.caption || 'Forwarded message')
    setActiveChatId(targetChatId)
    setMobileShowChat(true)
  }

  const handleCopy = (text) => {
    navigator.clipboard?.writeText(text).catch(() => {})
    showToast('Copied to clipboard')
  }

  const handleDraftChange = (chatId, value) => {
    setChats((prev) => prev.map((c) => (c.id === chatId ? { ...c, draft: value } : c)))
    broadcastTyping(chatId, Boolean(value))
    clearTimeout(typingStopTimerRef.current)
    if (value) {
      typingStopTimerRef.current = setTimeout(() => broadcastTyping(chatId, false), 2500)
    }
  }

  const handleChatAction = (chatId, action) => {
    const keyMap = { pin: 'pinned', mute: 'muted', favorite: 'favorite', archive: 'archived', disappearing: 'disappearing' }
    if (keyMap[action]) {
      const k = keyMap[action]
      setChats((prev) => prev.map((c) => (c.id === chatId ? { ...c, [k]: !c[k] } : c)))
    } else if (action === 'markRead') {
      setChats((prev) => prev.map((c) => (c.id === chatId ? { ...c, unreadCount: 0 } : c)))
      supabase.rpc('mark_read', { conv: chatId })
    } else if (action === 'markUnread') {
      setChats((prev) => prev.map((c) => (c.id === chatId ? { ...c, unreadCount: 1 } : c)))
    } else if (action === 'clear') {
      setChats((prev) => prev.map((c) => (c.id === chatId ? { ...c, messages: [] } : c)))
    } else if (action === 'delete') {
      setChats((prev) => prev.filter((c) => c.id !== chatId))
      if (activeChatId === chatId) setActiveChatId(null)
    }
  }

  const handleMarkAllRead = () => {
    chats.forEach((c) => {
      if (c.unreadCount > 0) supabase.rpc('mark_read', { conv: c.id })
    })
    setChats((prev) => prev.map((c) => ({ ...c, unreadCount: 0 })))
    showToast('All chats marked as read')
  }

  const handleStartDirectChat = async (contactId) => {
    try {
      const { data: convId, error } = await supabase.rpc('create_dm', { other_user: contactId })
      if (error) throw error
      const existing = chats.find((c) => c.id === convId)
      if (!existing && session?.user) {
        await loadAllData(session.user)
      }
      setActiveChatId(convId)
      setActiveTab('chats')
      setMobileShowChat(true)
    } catch (err) {
      showToast(err.message || 'Could not start chat')
    }
  }

  const handleCreateGroup = async (groupName, memberIds) => {
    try {
      const { data: convId, error } = await supabase.rpc('create_group', {
        title: groupName,
        member_ids: memberIds,
      })
      if (error) throw error
      if (session?.user) await loadAllData(session.user)
      setActiveChatId(convId)
      setActiveTab('chats')
      setMobileShowChat(true)
      showToast(`Group "${groupName}" created`)
    } catch (err) {
      showToast(err.message || 'Could not create group')
    }
  }

  // ===== Live WebRTC Call Controls (Supabase Broadcast Signaling) =====
  const logCall = async (contactId, type, durationSec) => {
    if (!session?.user) return
    await supabase
      .from('apex_calls')
      .insert({
        caller_id: session.user.id,
        callee_id: contactId,
        call_type: type === 'video' ? 'video' : 'voice',
        missed: durationSec === 0,
        duration_sec: Math.max(0, Math.floor(durationSec || 0)),
      })
      .then(() => {}, () => {})
  }

  const handleStartCall = async (contactId, type = 'voice') => {
    const contact = contactsWithPresence.find((c) => c.id === contactId) || contactsWithPresence[0]
    if (!contact || !profile) return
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
    await sendRtcSignal(contact.id, 'offer', {
      callId,
      callType: type,
      offer,
      fromUser: {
        id: profile.id,
        name: profile.name,
        avatarUrl: profile.avatarUrl,
        avatarColor: profile.avatarColor,
      },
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
      await sendRtcSignal(call.contactId, 'answer', { callId: call.callId, answer })
    }
  }

  const handleRejectCall = async (call) => {
    await sendRtcSignal(call.contactId, 'reject', { callId: call.callId })
    cleanupMediaAndPc()
    setActiveCall(null)
  }

  const handleHangUp = async (call, durationSec) => {
    await sendRtcSignal(call.contactId, 'hangup', { callId: call.callId })
    await logCall(call.contactId, call.type, durationSec)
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
    if (!session?.user) return
    const { error } = await supabase.from('statuses').insert({
      user_id: session.user.id,
      kind: 'text',
      body: text,
      bg_color: bg,
    })
    if (error) {
      showToast(error.message)
      return
    }
    const list = await loadStatuses(contactsMap)
    setStatuses(list)
    showToast('Status update posted')
  }

  const handleViewStatus = (st) => {
    setViewingStatus(st)
    if (st.contactId !== profile?.id) {
      setStatuses((prev) => prev.map((s) => (s.id === st.id ? { ...s, viewed: true } : s)))
    }
  }

  const handleReplyToStatus = async (contactId, text) => {
    await handleStartDirectChat(contactId)
    const { data: convId } = await supabase.rpc('create_dm', { other_user: contactId })
    if (convId) await handleSendText(convId, text)
  }

  const handleUpdateProfile = async (patch) => {
    if (!session?.user) return
    const dbPatch = {}
    if (patch.name) dbPatch.display_name = patch.name
    if (typeof patch.about === 'string') dbPatch.about = patch.about
    if (Object.keys(dbPatch).length > 0) {
      const { error } = await supabase
        .from('profiles')
        .update(dbPatch)
        .eq('id', session.user.id)
      if (error) {
        showToast(error.message)
        return
      }
    }
    setProfile((p) => ({ ...p, ...patch }))
    showToast('Profile saved')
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
      document.getElementById(`msg-${msgId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 120)
  }

  if (!authReady) {
    return (
      <div className="auth-page">
        <div className="auth-card" style={{ textAlign: 'center', padding: 48 }}>
          <Loader2 size={32} className="spin" style={{ color: 'var(--accent)' }} />
          <p style={{ marginTop: 14, color: 'var(--text-secondary)' }}>Loading Apex Chat…</p>
        </div>
      </div>
    )
  }

  if (!session) {
    return (
      <>
        <AuthScreen onAuthenticated={(s) => setSession(s)} />
        <Toast message={toast} />
      </>
    )
  }

  if (dataLoading && !profile) {
    return (
      <div className="auth-page">
        <div className="auth-card" style={{ textAlign: 'center', padding: 48 }}>
          <Loader2 size={32} className="spin" style={{ color: 'var(--accent)' }} />
          <p style={{ marginTop: 14, color: 'var(--text-secondary)' }}>Connecting to Supabase…</p>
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
          profile={profile || { name: 'Me', avatarColor: '#008069' }}
          onOpenStarred={() => setDrawerMode((m) => (m === 'starred' ? null : 'starred'))}
          onOpenAi={() => setDrawerMode((m) => (m === 'ai' ? null : 'ai'))}
          aiOpen={drawerMode === 'ai'}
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
            profile={profile || { name: 'Me', about: '', phone: '', avatarColor: '#008069' }}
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
          onVotePoll={() => showToast('Poll votes are local in this version')}
          onOpenImage={(url, caption) => setLightbox({ url, caption })}
          onDownloadDoc={(fileName) => showToast(`Downloaded ${fileName}`)}
          onDraftChange={handleDraftChange}
          onChatAction={handleChatAction}
          onOpenAi={() => setDrawerMode((m) => (m === 'ai' ? null : 'ai'))}
          aiOpen={drawerMode === 'ai'}
          smartReplies={smartReplies}
        />

        {drawerMode && drawerMode !== 'ai' && (
          <RightDrawer
            mode={drawerMode}
            chat={activeChat}
            chats={chats}
            contactsMap={contactsMap}
            profile={profile || { name: 'Me', about: '', avatarColor: '#008069' }}
            onClose={() => setDrawerMode(null)}
            onStartCall={handleStartCall}
            onChatAction={handleChatAction}
            onOpenImage={(url, caption) => setLightbox({ url, caption })}
            onDownloadDoc={(fileName) => showToast(`Downloaded ${fileName}`)}
            onJumpToStarred={handleJumpToStarred}
          />
        )}

        <AiPanel
          open={drawerMode === 'ai'}
          chat={activeChat}
          onClose={() => setDrawerMode(null)}
          onCopy={handleCopy}
          onInsertReply={(text) => {
            if (activeChat) {
              handleSendText(activeChat.id, text)
              showToast('Sent AI reply to chat')
            }
          }}
        />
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
        contacts={contactsWithPresence}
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
