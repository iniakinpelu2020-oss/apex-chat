import http from 'node:http'
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import express from 'express'
import cors from 'cors'
import { Server } from 'socket.io'
import {
  db,
  initDb,
  sanitizeUser,
  formatMessageRow,
  getUserChats,
  getOrCreateDirectChat,
  getUserCalls,
  getAllStatuses,
} from './db.js'
import { hashPassword, verifyPassword, signToken, verifyToken } from './auth.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.PORT || 3001)

initDb()

const app = express()
app.use(cors())
app.use(express.json({ limit: '10mb' }))

const server = http.createServer(app)
const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST', 'PATCH', 'DELETE'] },
})

// Track online users: userId -> Set<socketId>
const onlineUsers = new Map()

function getOnlineSet() {
  return new Set(onlineUsers.keys())
}

function addOnline(userId, socketId) {
  if (!onlineUsers.has(userId)) onlineUsers.set(userId, new Set())
  onlineUsers.get(userId).add(socketId)
}

function removeOnline(userId, socketId) {
  const set = onlineUsers.get(userId)
  if (!set) return false
  set.delete(socketId)
  if (set.size === 0) {
    onlineUsers.delete(userId)
    db.prepare('UPDATE users SET last_seen = ? WHERE id = ?').run(Date.now(), userId)
    return true
  }
  return false
}

function authMiddleware(req, res, next) {
  const header = req.headers.authorization || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : null
  const payload = verifyToken(token)
  if (!payload?.sub) return res.status(401).json({ error: 'Unauthorized' })
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(payload.sub)
  if (!user) return res.status(401).json({ error: 'User not found' })
  req.user = user
  next()
}

function normalizeIdentifier(raw = '') {
  const trimmed = raw.trim()
  if (trimmed.includes('@')) return { email: trimmed.toLowerCase(), phone: null }
  return { email: null, phone: trimmed.replace(/\s+/g, '') }
}

function makeId(prefix = 'id') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, online: onlineUsers.size, timestamp: Date.now() })
})

// Demo accounts list (no passwords) for easy quick-login buttons
app.get('/api/auth/demo-users', (_req, res) => {
  const rows = db
    .prepare(`SELECT id, name, email, phone, about, avatar_color, last_seen FROM users WHERE email LIKE '%@apexchat.dev' ORDER BY name ASC`)
    .all()
  res.json({ users: rows.map((r) => sanitizeUser(r, getOnlineSet())) })
})

// Register with email OR phone + password
app.post('/api/auth/register', (req, res) => {
  const { name, identifier, password, about } = req.body || {}
  if (!name?.trim() || !identifier?.trim() || !password || password.length < 6) {
    return res.status(400).json({ error: 'Name, email/phone, and password (6+ chars) are required.' })
  }
  const { email, phone } = normalizeIdentifier(identifier)
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'Please enter a valid email address.' })
  }
  if (phone && !/^\+?\d{7,15}$/.test(phone)) {
    return res.status(400).json({ error: 'Please enter a valid phone number.' })
  }

  const existing = email
    ? db.prepare('SELECT id FROM users WHERE email = ?').get(email)
    : db.prepare('SELECT id FROM users WHERE phone = ?').get(phone)
  if (existing) {
    return res.status(409).json({ error: 'An account with that email or phone already exists.' })
  }

  const palette = ['#008069', '#1f7aec', '#d3396d', '#0e7a8a', '#b85d00', '#4e8a16', '#9c3b8e']
  const color = palette[Math.floor(Math.random() * palette.length)]
  const id = makeId('u')
  const now = Date.now()
  db.prepare(`
    INSERT INTO users (id, name, email, phone, password_hash, about, avatar_color, last_seen, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    name.trim(),
    email,
    phone,
    hashPassword(password),
    about?.trim() || 'Hey there! I am using Apex Chat.',
    color,
    now,
    now
  )

  // Auto-add new user to the Apex Product Squad welcome group if it exists
  const welcomeGroup = db.prepare(`SELECT id FROM chats WHERE id = 'chat_product_squad'`).get()
  if (welcomeGroup) {
    db.prepare(`INSERT OR IGNORE INTO chat_members (chat_id, user_id, role) VALUES ('chat_product_squad', ?, 'member')`).run(id)
  }

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id)
  const token = signToken({ sub: user.id })

  // Broadcast new contact to connected clients
  io.emit('contact:new', sanitizeUser(user, getOnlineSet()))

  res.status(201).json({ token, user: sanitizeUser(user, getOnlineSet()) })
})

// Login with email OR phone + password
app.post('/api/auth/login', (req, res) => {
  const { identifier, password } = req.body || {}
  if (!identifier?.trim() || !password) {
    return res.status(400).json({ error: 'Email/phone and password are required.' })
  }
  const { email, phone } = normalizeIdentifier(identifier)
  const user = email
    ? db.prepare('SELECT * FROM users WHERE email = ?').get(email)
    : db.prepare('SELECT * FROM users WHERE phone = ?').get(phone)

  if (!user || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid credentials.' })
  }

  const token = signToken({ sub: user.id })
  res.json({ token, user: sanitizeUser(user, getOnlineSet()) })
})

app.get('/api/auth/me', authMiddleware, (req, res) => {
  res.json({ user: sanitizeUser(req.user, getOnlineSet()) })
})

// Bootstrap full state for authenticated user
app.get('/api/bootstrap', authMiddleware, (req, res) => {
  const online = getOnlineSet()
  const allUsers = db.prepare('SELECT * FROM users WHERE id != ? ORDER BY name ASC').all(req.user.id)
  res.json({
    profile: sanitizeUser(req.user, online),
    contacts: allUsers.map((u) => sanitizeUser(u, online)),
    chats: getUserChats(req.user.id, online),
    statuses: getAllStatuses(),
    calls: getUserCalls(req.user.id),
  })
})

// Update profile
app.patch('/api/profile', authMiddleware, (req, res) => {
  const { name, about, avatarColor } = req.body || {}
  if (name?.trim()) {
    db.prepare('UPDATE users SET name = ? WHERE id = ?').run(name.trim().slice(0, 40), req.user.id)
  }
  if (typeof about === 'string') {
    db.prepare('UPDATE users SET about = ? WHERE id = ?').run(about.trim().slice(0, 120), req.user.id)
  }
  if (avatarColor) {
    db.prepare('UPDATE users SET avatar_color = ? WHERE id = ?').run(avatarColor, req.user.id)
  }
  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id)
  const sanitized = sanitizeUser(updated, getOnlineSet())
  io.emit('contact:update', sanitized)
  res.json({ user: sanitized })
})

// Start or fetch direct chat
app.post('/api/chats/direct', authMiddleware, (req, res) => {
  const { contactId } = req.body || {}
  const other = db.prepare('SELECT * FROM users WHERE id = ?').get(contactId)
  if (!other) return res.status(404).json({ error: 'Contact not found' })
  const chatId = getOrCreateDirectChat(req.user.id, contactId)
  const chat = getUserChats(req.user.id, getOnlineSet()).find((c) => c.id === chatId)

  // Notify the other user if online
  const otherChat = getUserChats(contactId, getOnlineSet()).find((c) => c.id === chatId)
  io.to(`user:${contactId}`).emit('chat:upsert', otherChat)
  io.to(`user:${req.user.id}`).emit('chat:upsert', chat)
  res.json({ chat })
})

// Create group chat
app.post('/api/chats/group', authMiddleware, (req, res) => {
  const { name, memberIds, description } = req.body || {}
  if (!name?.trim() || !Array.isArray(memberIds) || memberIds.length === 0) {
    return res.status(400).json({ error: 'Group name and at least one member are required.' })
  }
  const chatId = makeId('grp')
  const now = Date.now()
  const uniqueMembers = Array.from(new Set([req.user.id, ...memberIds]))
  db.prepare(`
    INSERT INTO chats (id, type, name, description, avatar_color, created_by, created_at)
    VALUES (?, 'group', ?, ?, '#008069', ?, ?)
  `).run(chatId, name.trim(), description?.trim() || 'Created on Apex Chat.', req.user.id, now)

  const addMem = db.prepare(`INSERT OR IGNORE INTO chat_members (chat_id, user_id, role) VALUES (?, ?, ?)`)
  for (const uid of uniqueMembers) {
    addMem.run(chatId, uid, uid === req.user.id ? 'admin' : 'member')
  }

  // Welcome message
  const msgId = makeId('msg')
  db.prepare(`
    INSERT INTO messages (id, chat_id, sender_id, type, text, status, timestamp)
    VALUES (?, ?, ?, 'text', ?, 'sent', ?)
  `).run(msgId, chatId, req.user.id, `Welcome to ${name.trim()}!`, now)

  const online = getOnlineSet()
  for (const uid of uniqueMembers) {
    const userChat = getUserChats(uid, online).find((c) => c.id === chatId)
    if (userChat) io.to(`user:${uid}`).emit('chat:upsert', userChat)
  }

  const myChat = getUserChats(req.user.id, online).find((c) => c.id === chatId)
  res.status(201).json({ chat: myChat })
})

// Update per-user chat flags (pin, mute, archived, favorite, unread, draft)
app.patch('/api/chats/:chatId/prefs', authMiddleware, (req, res) => {
  const { chatId } = req.params
  const row = db.prepare('SELECT * FROM chat_members WHERE chat_id = ? AND user_id = ?').get(chatId, req.user.id)
  if (!row) return res.status(404).json({ error: 'Chat not found' })

  const { pinned, muted, archived, favorite, unreadCount, draft, disappearing } = req.body || {}
  if (typeof pinned === 'boolean') db.prepare('UPDATE chat_members SET pinned = ? WHERE chat_id = ? AND user_id = ?').run(pinned ? 1 : 0, chatId, req.user.id)
  if (typeof muted === 'boolean') db.prepare('UPDATE chat_members SET muted = ? WHERE chat_id = ? AND user_id = ?').run(muted ? 1 : 0, chatId, req.user.id)
  if (typeof archived === 'boolean') db.prepare('UPDATE chat_members SET archived = ? WHERE chat_id = ? AND user_id = ?').run(archived ? 1 : 0, chatId, req.user.id)
  if (typeof favorite === 'boolean') db.prepare('UPDATE chat_members SET favorite = ? WHERE chat_id = ? AND user_id = ?').run(favorite ? 1 : 0, chatId, req.user.id)
  if (typeof unreadCount === 'number') db.prepare('UPDATE chat_members SET unread_count = ? WHERE chat_id = ? AND user_id = ?').run(unreadCount, chatId, req.user.id)
  if (typeof draft === 'string') db.prepare('UPDATE chat_members SET draft = ? WHERE chat_id = ? AND user_id = ?').run(draft, chatId, req.user.id)
  if (typeof disappearing === 'boolean') db.prepare('UPDATE chats SET disappearing = ? WHERE id = ?').run(disappearing ? 1 : 0, chatId)

  res.json({ ok: true })
})

app.post('/api/chats/:chatId/clear', authMiddleware, (req, res) => {
  const { chatId } = req.params
  const member = db.prepare('SELECT 1 FROM chat_members WHERE chat_id = ? AND user_id = ?').get(chatId, req.user.id)
  if (!member) return res.status(404).json({ error: 'Chat not found' })
  db.prepare('DELETE FROM messages WHERE chat_id = ?').run(chatId)
  io.to(`chat:${chatId}`).emit('chat:cleared', { chatId })
  res.json({ ok: true })
})

app.delete('/api/chats/:chatId', authMiddleware, (req, res) => {
  const { chatId } = req.params
  db.prepare('DELETE FROM chat_members WHERE chat_id = ? AND user_id = ?').run(chatId, req.user.id)
  res.json({ ok: true })
})

// Mark all read
app.post('/api/chats/mark-all-read', authMiddleware, (req, res) => {
  db.prepare('UPDATE chat_members SET unread_count = 0 WHERE user_id = ?').run(req.user.id)
  res.json({ ok: true })
})

// Post status
app.post('/api/statuses', authMiddleware, (req, res) => {
  const { type = 'text', text, bg, imageUrl, caption } = req.body || {}
  const id = makeId('st')
  const now = Date.now()
  db.prepare(`
    INSERT INTO statuses (id, user_id, type, text, bg, image_url, caption, timestamp)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(id, req.user.id, type, text || '', bg || 'linear-gradient(135deg, #008069 0%, #00a884 100%)', imageUrl || null, caption || '', now)

  io.emit('status:updated', { statuses: getAllStatuses() })
  res.status(201).json({ statuses: getAllStatuses() })
})

// Socket.IO auth
io.use((socket, next) => {
  const token = socket.handshake.auth?.token
  const payload = verifyToken(token)
  if (!payload?.sub) return next(new Error('Unauthorized'))
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(payload.sub)
  if (!user) return next(new Error('User not found'))
  socket.user = user
  next()
})

io.on('connection', (socket) => {
  const userId = socket.user.id
  addOnline(userId, socket.id)

  // Join personal room & all chat rooms
  socket.join(`user:${userId}`)
  const memberships = db.prepare('SELECT chat_id FROM chat_members WHERE user_id = ?').all(userId)
  for (const m of memberships) socket.join(`chat:${m.chat_id}`)

  // Broadcast presence online
  io.emit('presence:update', { userId, online: true, lastSeen: Date.now() })

  // Keep user rooms synced if added to a new chat
  socket.on('chat:join', ({ chatId }) => {
    if (chatId) socket.join(`chat:${chatId}`)
  })

  // Send message (persisted in SQLite + real-time fanout)
  socket.on('message:send', (payload, ack) => {
    try {
      const { chatId, type = 'text', text, caption, imageUrl, fileName, fileSize, duration, waveform, question, options, replyToId, forwarded, callType } = payload || {}
      const isMember = db.prepare('SELECT 1 FROM chat_members WHERE chat_id = ? AND user_id = ?').get(chatId, userId)
      if (!isMember) return ack?.({ error: 'Not a member of this chat' })

      const msgId = makeId('msg')
      const now = Date.now()
      const pollJson = type === 'poll' && question
        ? JSON.stringify({
            question,
            options: (options || []).map((t, i) => ({ id: `opt_${i}_${now}`, text: t, votes: [] })),
          })
        : null

      const recipients = db.prepare('SELECT user_id FROM chat_members WHERE chat_id = ? AND user_id != ?').all(chatId, userId)
      const anyOnline = recipients.some((r) => onlineUsers.has(r.user_id))
      const initialStatus = anyOnline ? 'delivered' : 'sent'

      db.prepare(`
        INSERT INTO messages (
          id, chat_id, sender_id, type, text, caption, image_url, file_name, file_size,
          duration, waveform_json, poll_json, call_type, reply_to_id, forwarded, status, timestamp
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        msgId,
        chatId,
        userId,
        type,
        text || null,
        caption || null,
        imageUrl || null,
        fileName || null,
        fileSize || null,
        duration || null,
        waveform ? JSON.stringify(waveform) : null,
        pollJson,
        callType || null,
        replyToId || null,
        forwarded ? 1 : 0,
        initialStatus,
        now
      )

      // Increment unread count & unarchive for recipients
      db.prepare(`
        UPDATE chat_members SET unread_count = unread_count + 1, archived = 0
        WHERE chat_id = ? AND user_id != ?
      `).run(chatId, userId)
      db.prepare(`UPDATE chat_members SET archived = 0, unread_count = 0 WHERE chat_id = ? AND user_id = ?`).run(chatId, userId)

      const row = db.prepare('SELECT * FROM messages WHERE id = ?').get(msgId)
      const formatted = formatMessageRow(row, userId)

      // Emit to every member's personal room so even newly joined tabs get it
      const allMembers = db.prepare('SELECT user_id FROM chat_members WHERE chat_id = ?').all(chatId)
      for (const m of allMembers) {
        io.to(`user:${m.user_id}`).emit('message:new', {
          chatId,
          message: { ...formatted, starred: false },
          senderName: socket.user.name,
        })
      }

      ack?.({ ok: true, message: formatted })
    } catch (err) {
      ack?.({ error: err.message })
    }
  })

  // Typing indicators
  socket.on('typing:start', ({ chatId }) => {
    socket.to(`chat:${chatId}`).emit('typing:update', { chatId, userId, isTyping: true })
  })
  socket.on('typing:stop', ({ chatId }) => {
    socket.to(`chat:${chatId}`).emit('typing:update', { chatId, userId, isTyping: false })
  })

  // Read receipts
  socket.on('receipt:read', ({ chatId }) => {
    db.prepare('UPDATE chat_members SET unread_count = 0 WHERE chat_id = ? AND user_id = ?').run(chatId, userId)
    db.prepare(`
      UPDATE messages SET status = 'read'
      WHERE chat_id = ? AND sender_id != ? AND status != 'read'
    `).run(chatId, userId)
    socket.to(`chat:${chatId}`).emit('receipt:read', { chatId, readerId: userId })
  })

  // Reactions
  socket.on('message:react', ({ chatId, messageId, emoji }) => {
    const row = db.prepare('SELECT reactions_json FROM messages WHERE id = ? AND chat_id = ?').get(messageId, chatId)
    if (!row) return
    let list = []
    try { list = JSON.parse(row.reactions_json || '[]') } catch { list = [] }
    const idx = list.findIndex((r) => r.emoji === emoji)
    if (idx >= 0) {
      const target = list[idx]
      const hasMe = target.by.includes(userId)
      const nextBy = hasMe ? target.by.filter((id) => id !== userId) : [...target.by, userId]
      if (nextBy.length === 0) list.splice(idx, 1)
      else list[idx] = { ...target, by: nextBy }
    } else {
      list.push({ emoji, by: [userId] })
    }
    db.prepare('UPDATE messages SET reactions_json = ? WHERE id = ?').run(JSON.stringify(list), messageId)
    io.to(`chat:${chatId}`).emit('message:reactions', { chatId, messageId, reactions: list })
  })

  // Edit message
  socket.on('message:edit', ({ chatId, messageId, text }) => {
    const row = db.prepare('SELECT sender_id FROM messages WHERE id = ? AND chat_id = ?').get(messageId, chatId)
    if (!row || row.sender_id !== userId || !text?.trim()) return
    db.prepare('UPDATE messages SET text = ?, edited = 1 WHERE id = ?').run(text.trim(), messageId)
    io.to(`chat:${chatId}`).emit('message:edited', { chatId, messageId, text: text.trim() })
  })

  // Delete message
  socket.on('message:delete', ({ chatId, messageId }) => {
    const row = db.prepare('SELECT sender_id FROM messages WHERE id = ? AND chat_id = ?').get(messageId, chatId)
    if (!row) return
    db.prepare(`UPDATE messages SET deleted = 1, reactions_json = '[]' WHERE id = ?`).run(messageId)
    io.to(`chat:${chatId}`).emit('message:deleted', { chatId, messageId })
  })

  // Star message (per-user)
  socket.on('message:star', ({ chatId, messageId }) => {
    const row = db.prepare('SELECT starred_by_json FROM messages WHERE id = ? AND chat_id = ?').get(messageId, chatId)
    if (!row) return
    let list = []
    try { list = JSON.parse(row.starred_by_json || '[]') } catch { list = [] }
    const next = list.includes(userId) ? list.filter((id) => id !== userId) : [...list, userId]
    db.prepare('UPDATE messages SET starred_by_json = ? WHERE id = ?').run(JSON.stringify(next), messageId)
    socket.emit('message:starred', { chatId, messageId, starred: next.includes(userId) })
  })

  // Poll vote
  socket.on('poll:vote', ({ chatId, messageId, optionId }) => {
    const row = db.prepare('SELECT poll_json FROM messages WHERE id = ? AND chat_id = ?').get(messageId, chatId)
    if (!row?.poll_json) return
    let poll = null
    try { poll = JSON.parse(row.poll_json) } catch { return }
    poll.options = poll.options.map((opt) => {
      const withoutMe = opt.votes.filter((v) => v !== userId)
      if (opt.id === optionId) {
        const already = opt.votes.includes(userId)
        return { ...opt, votes: already ? withoutMe : [...withoutMe, userId] }
      }
      return { ...opt, votes: withoutMe }
    })
    db.prepare('UPDATE messages SET poll_json = ? WHERE id = ?').run(JSON.stringify(poll), messageId)
    io.to(`chat:${chatId}`).emit('poll:updated', { chatId, messageId, options: poll.options })
  })

  // ===== WebRTC Live Signaling =====
  socket.on('webrtc:offer', ({ toUserId, callType, offer, callId }) => {
    io.to(`user:${toUserId}`).emit('webrtc:incoming', {
      callId,
      fromUser: sanitizeUser(socket.user, getOnlineSet()),
      callType,
      offer,
    })
  })

  socket.on('webrtc:answer', ({ toUserId, callId, answer }) => {
    io.to(`user:${toUserId}`).emit('webrtc:answer', { callId, answer })
  })

  socket.on('webrtc:ice', ({ toUserId, callId, candidate }) => {
    io.to(`user:${toUserId}`).emit('webrtc:ice', { callId, candidate })
  })

  socket.on('webrtc:reject', ({ toUserId, callId }) => {
    io.to(`user:${toUserId}`).emit('webrtc:rejected', { callId })
  })

  socket.on('webrtc:hangup', ({ toUserId, callId, callType, durationSec }) => {
    io.to(`user:${toUserId}`).emit('webrtc:hangup', { callId })
    if (toUserId) {
      const id = makeId('call')
      const now = Date.now()
      const dur = Math.max(0, Math.floor(durationSec || 0))
      db.prepare(`
        INSERT INTO calls (id, caller_id, callee_id, type, missed, duration_sec, timestamp)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(id, userId, toUserId, callType === 'video' ? 'video' : 'voice', dur === 0 ? 1 : 0, dur, now)

      io.to(`user:${userId}`).emit('calls:updated', { calls: getUserCalls(userId) })
      io.to(`user:${toUserId}`).emit('calls:updated', { calls: getUserCalls(toUserId) })

      // Also drop a call log message in direct chat
      const directChatId = getOrCreateDirectChat(userId, toUserId)
      const min = Math.floor(dur / 60)
      const sec = dur % 60
      const label =
        dur > 0
          ? `${callType === 'video' ? 'Video' : 'Voice'} call · ${min}:${sec < 10 ? '0' : ''}${sec}`
          : `No answer · ${callType === 'video' ? 'Video' : 'Voice'} call`
      const msgId = makeId('msg')
      db.prepare(`
        INSERT INTO messages (id, chat_id, sender_id, type, call_type, text, status, timestamp)
        VALUES (?, ?, ?, 'call', ?, ?, 'read', ?)
      `).run(msgId, directChatId, userId, callType === 'video' ? 'video' : 'voice', label, now)
      const msgRow = db.prepare('SELECT * FROM messages WHERE id = ?').get(msgId)
      io.to(`user:${userId}`).emit('message:new', { chatId: directChatId, message: formatMessageRow(msgRow, userId), senderName: socket.user.name })
      io.to(`user:${toUserId}`).emit('message:new', { chatId: directChatId, message: formatMessageRow(msgRow, toUserId), senderName: socket.user.name })
    }
  })

  socket.on('disconnect', () => {
    const wentOffline = removeOnline(userId, socket.id)
    if (wentOffline) {
      io.emit('presence:update', { userId, online: false, lastSeen: Date.now() })
    }
  })
})

// Serve built frontend in production
const distDir = path.join(__dirname, '..', 'dist')
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir))
  app.use((req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) return next()
    res.sendFile(path.join(distDir, 'index.html'))
  })
}

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Apex Chat server listening on http://localhost:${PORT}`)
})
