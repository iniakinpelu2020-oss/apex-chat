import { DatabaseSync } from 'node:sqlite'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DATA_DIR = path.join(__dirname, 'data')
fs.mkdirSync(DATA_DIR, { recursive: true })

const DB_PATH = process.env.APEX_DB_PATH || path.join(DATA_DIR, 'apex-chat.sqlite')
export const db = new DatabaseSync(DB_PATH)

db.exec(`PRAGMA journal_mode = WAL;`)
db.exec(`PRAGMA foreign_keys = ON;`)

export function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT UNIQUE,
      phone TEXT UNIQUE,
      password_hash TEXT NOT NULL,
      about TEXT DEFAULT 'Hey there! I am using Apex Chat.',
      avatar_color TEXT DEFAULT '#008069',
      avatar_url TEXT,
      last_seen INTEGER DEFAULT 0,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS chats (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL CHECK(type IN ('direct', 'group')),
      name TEXT,
      description TEXT,
      avatar_color TEXT DEFAULT '#008069',
      avatar_url TEXT,
      created_by TEXT,
      disappearing INTEGER DEFAULT 0,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS chat_members (
      chat_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      role TEXT DEFAULT 'member',
      pinned INTEGER DEFAULT 0,
      muted INTEGER DEFAULT 0,
      archived INTEGER DEFAULT 0,
      favorite INTEGER DEFAULT 0,
      unread_count INTEGER DEFAULT 0,
      draft TEXT DEFAULT '',
      PRIMARY KEY (chat_id, user_id),
      FOREIGN KEY (chat_id) REFERENCES chats(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      chat_id TEXT NOT NULL,
      sender_id TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'text',
      text TEXT,
      caption TEXT,
      image_url TEXT,
      file_name TEXT,
      file_size TEXT,
      duration INTEGER,
      waveform_json TEXT,
      poll_json TEXT,
      call_type TEXT,
      reply_to_id TEXT,
      forwarded INTEGER DEFAULT 0,
      edited INTEGER DEFAULT 0,
      deleted INTEGER DEFAULT 0,
      status TEXT DEFAULT 'sent',
      reactions_json TEXT DEFAULT '[]',
      starred_by_json TEXT DEFAULT '[]',
      timestamp INTEGER NOT NULL,
      FOREIGN KEY (chat_id) REFERENCES chats(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_messages_chat_ts ON messages(chat_id, timestamp);

    CREATE TABLE IF NOT EXISTS statuses (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'text',
      text TEXT,
      bg TEXT,
      image_url TEXT,
      caption TEXT,
      timestamp INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS calls (
      id TEXT PRIMARY KEY,
      caller_id TEXT NOT NULL,
      callee_id TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('voice', 'video')),
      missed INTEGER DEFAULT 0,
      duration_sec INTEGER DEFAULT 0,
      timestamp INTEGER NOT NULL
    );
  `)
}

export function sanitizeUser(row, onlineSet = new Set()) {
  if (!row) return null
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    about: row.about,
    avatarColor: row.avatar_color,
    avatarUrl: row.avatar_url || null,
    lastSeen: row.last_seen,
    online: onlineSet.has(row.id),
  }
}

export function formatMessageRow(row, currentUserId) {
  let reactions = []
  let starredBy = []
  let waveform = null
  let poll = null
  try { reactions = JSON.parse(row.reactions_json || '[]') } catch { reactions = [] }
  try { starredBy = JSON.parse(row.starred_by_json || '[]') } catch { starredBy = [] }
  try { waveform = row.waveform_json ? JSON.parse(row.waveform_json) : null } catch { waveform = null }
  try { poll = row.poll_json ? JSON.parse(row.poll_json) : null } catch { poll = null }

  const base = {
    id: row.id,
    chatId: row.chat_id,
    senderId: row.sender_id,
    type: row.type,
    text: row.text || '',
    caption: row.caption || '',
    imageUrl: row.image_url || null,
    fileName: row.file_name || null,
    fileSize: row.file_size || null,
    duration: row.duration || null,
    waveform,
    callType: row.call_type || null,
    replyToId: row.reply_to_id || null,
    forwarded: Boolean(row.forwarded),
    edited: Boolean(row.edited),
    deleted: Boolean(row.deleted),
    status: row.status || 'sent',
    reactions,
    starred: currentUserId ? starredBy.includes(currentUserId) : false,
    timestamp: row.timestamp,
  }
  if (poll) {
    base.question = poll.question
    base.options = poll.options
  }
  return base
}

export function getUserChats(userId, onlineSet = new Set()) {
  const memberRows = db.prepare(`
    SELECT c.*, cm.role, cm.pinned, cm.muted, cm.archived, cm.favorite, cm.unread_count, cm.draft
    FROM chats c
    JOIN chat_members cm ON cm.chat_id = c.id
    WHERE cm.user_id = ?
  `).all(userId)

  return memberRows.map((c) => {
    const members = db.prepare(`
      SELECT u.*, cm.role
      FROM chat_members cm
      JOIN users u ON u.id = cm.user_id
      WHERE cm.chat_id = ?
    `).all(c.id)

    const messages = db.prepare(`
      SELECT * FROM messages WHERE chat_id = ? ORDER BY timestamp ASC
    `).all(c.id).map((m) => formatMessageRow(m, userId))

    const other = c.type === 'direct' ? members.find((m) => m.id !== userId) : null
    return {
      id: c.id,
      type: c.type,
      contactId: other ? other.id : null,
      name: c.type === 'direct' ? (other?.name || 'Direct Chat') : (c.name || 'Group'),
      description: c.description || '',
      avatarUrl: c.type === 'direct' ? (other?.avatar_url || null) : (c.avatar_url || null),
      avatarColor: c.type === 'direct' ? (other?.avatar_color || '#008069') : (c.avatar_color || '#008069'),
      memberIds: members.map((m) => m.id),
      admins: members.filter((m) => m.role === 'admin').map((m) => m.id),
      pinned: Boolean(c.pinned),
      muted: Boolean(c.muted),
      archived: Boolean(c.archived),
      favorite: Boolean(c.favorite),
      unreadCount: c.unread_count || 0,
      disappearing: Boolean(c.disappearing),
      draft: c.draft || '',
      messages,
      online: other ? onlineSet.has(other.id) : false,
    }
  })
}

export function getOrCreateDirectChat(userA, userB) {
  const existing = db.prepare(`
    SELECT c.id FROM chats c
    JOIN chat_members m1 ON m1.chat_id = c.id AND m1.user_id = ?
    JOIN chat_members m2 ON m2.chat_id = c.id AND m2.user_id = ?
    WHERE c.type = 'direct'
    LIMIT 1
  `).get(userA, userB)
  if (existing) return existing.id

  const id = `chat_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
  db.prepare(`
    INSERT INTO chats (id, type, created_by, created_at) VALUES (?, 'direct', ?, ?)
  `).run(id, userA, Date.now())
  db.prepare(`INSERT INTO chat_members (chat_id, user_id, role) VALUES (?, ?, 'member')`).run(id, userA)
  db.prepare(`INSERT INTO chat_members (chat_id, user_id, role) VALUES (?, ?, 'member')`).run(id, userB)
  return id
}

export function getUserCalls(userId) {
  const rows = db.prepare(`
    SELECT cl.*, u.name AS other_name, u.avatar_color AS other_color, u.avatar_url AS other_url,
           CASE WHEN cl.caller_id = ? THEN cl.callee_id ELSE cl.caller_id END AS other_id
    FROM calls cl
    JOIN users u ON u.id = CASE WHEN cl.caller_id = ? THEN cl.callee_id ELSE cl.caller_id END
    WHERE cl.caller_id = ? OR cl.callee_id = ?
    ORDER BY cl.timestamp DESC
    LIMIT 50
  `).all(userId, userId, userId, userId)

  return rows.map((r) => {
    const min = Math.floor((r.duration_sec || 0) / 60)
    const sec = (r.duration_sec || 0) % 60
    return {
      id: r.id,
      contactId: r.other_id,
      name: r.other_name,
      avatarColor: r.other_color,
      avatarUrl: r.other_url || null,
      type: r.type,
      direction: r.caller_id === userId ? 'outgoing' : 'incoming',
      missed: Boolean(r.missed),
      duration: r.duration_sec > 0 ? `${min}:${sec < 10 ? '0' : ''}${sec}` : '',
      timestamp: r.timestamp,
    }
  })
}

export function getAllStatuses() {
  const rows = db.prepare(`
    SELECT s.*, u.name AS user_name, u.avatar_color, u.avatar_url
    FROM statuses s
    JOIN users u ON u.id = s.user_id
    ORDER BY s.timestamp ASC
  `).all()

  const map = new Map()
  for (const r of rows) {
    if (!map.has(r.user_id)) {
      map.set(r.user_id, {
        id: `st_${r.user_id}`,
        contactId: r.user_id,
        name: r.user_name,
        avatarColor: r.avatar_color,
        avatarUrl: r.avatar_url || null,
        viewed: false,
        items: [],
      })
    }
    map.get(r.user_id).items.push({
      id: r.id,
      type: r.type,
      text: r.text || '',
      bg: r.bg || 'linear-gradient(135deg, #008069 0%, #00a884 100%)',
      imageUrl: r.image_url || null,
      caption: r.caption || '',
      timestamp: r.timestamp,
    })
  }
  return Array.from(map.values())
}
