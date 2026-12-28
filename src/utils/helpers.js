// Formatting, parsing, sound chimes, and UI helper utilities

export function formatTime(ts) {
  if (!ts) return ''
  const d = new Date(ts)
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

export function formatChatListTime(ts) {
  if (!ts) return ''
  const d = new Date(ts)
  const now = new Date()
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const msgStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const diffDays = Math.round((todayStart - msgStart) / 86400000)

  if (diffDays === 0) return formatTime(ts)
  if (diffDays === 1) return 'Yesterday'
  if (diffDays < 7) {
    return d.toLocaleDateString([], { weekday: 'short' })
  }
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' })
}

export function formatDateDivider(ts) {
  const d = new Date(ts)
  const now = new Date()
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const msgStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const diffDays = Math.round((todayStart - msgStart) / 86400000)

  if (diffDays === 0) return 'TODAY'
  if (diffDays === 1) return 'YESTERDAY'
  if (diffDays < 7) {
    return d.toLocaleDateString([], { weekday: 'long' }).toUpperCase()
  }
  return d
    .toLocaleDateString([], { month: 'long', day: 'numeric', year: 'numeric' })
    .toUpperCase()
}

export function isSameDay(tsA, tsB) {
  const a = new Date(tsA)
  const b = new Date(tsB)
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

export function formatDuration(seconds) {
  const s = Math.max(0, Math.floor(seconds || 0))
  const m = Math.floor(s / 60)
  const rem = s % 60
  return `${m}:${rem < 10 ? '0' : ''}${rem}`
}

export function isEmojiOnly(text) {
  if (!text) return false
  const trimmed = text.trim()
  if (!trimmed || trimmed.length > 18) return false
  // Strip emoji sequences, variation selectors, ZWJ, and whitespace
  const withoutEmoji = trimmed.replace(
    /[\p{Extended_Pictographic}\p{Emoji_Component}\u200d\ufe0f\s]/gu,
    ''
  )
  if (withoutEmoji.length > 0) return false
  const count = Array.from(trimmed.replace(/\s+/g, '')).filter((ch) =>
    /\p{Extended_Pictographic}/u.test(ch)
  ).length
  return count >= 1 && count <= 3
}

export function getInitials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

export function generateWaveform(seed = 1, bars = 28) {
  const arr = []
  let x = seed * 9301 + 49297
  for (let i = 0; i < bars; i++) {
    x = (x * 9301 + 49297) % 233280
    const rand = x / 233280
    const wave = Math.sin((i / bars) * Math.PI) * 0.55 + 0.45
    arr.push(Math.max(18, Math.round((rand * 0.72 + 0.28) * wave * 100)))
  }
  return arr
}

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
}

// Gentle synthesized notification chime using Web Audio API
let audioCtx = null
export function playChime(type = 'receive') {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext
    if (!AudioContextClass) return
    if (!audioCtx) audioCtx = new AudioContextClass()
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {})
    }
    const now = audioCtx.currentTime
    const osc = audioCtx.createOscillator()
    const gain = audioCtx.createGain()
    osc.connect(gain)
    gain.connect(audioCtx.destination)

    if (type === 'send') {
      osc.type = 'sine'
      osc.frequency.setValueAtTime(520, now)
      osc.frequency.exponentialRampToValueAtTime(760, now + 0.08)
      gain.gain.setValueAtTime(0.04, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12)
      osc.start(now)
      osc.stop(now + 0.13)
    } else if (type === 'receive') {
      osc.type = 'triangle'
      osc.frequency.setValueAtTime(660, now)
      osc.frequency.setValueAtTime(880, now + 0.08)
      gain.gain.setValueAtTime(0.05, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26)
      osc.start(now)
      osc.stop(now + 0.28)
    } else if (type === 'call') {
      osc.type = 'sine'
      osc.frequency.setValueAtTime(440, now)
      gain.gain.setValueAtTime(0.03, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35)
      osc.start(now)
      osc.stop(now + 0.36)
    }
  } catch {
    // Audio playback may be blocked prior to user interaction
  }
}

export function getMessagePreview(msg, membersMap = {}) {
  if (!msg) return 'No messages yet'
  if (msg.deleted) return 'This message was deleted'
  const prefix =
    msg.senderId && msg.senderId !== 'me' && membersMap[msg.senderId]
      ? `${membersMap[msg.senderId].split(' ')[0]}: `
      : ''

  if (msg.type === 'image') {
    return `${prefix}Photo${msg.caption ? ` · ${msg.caption}` : ''}`
  }
  if (msg.type === 'audio') {
    return `${prefix}Voice message (${formatDuration(msg.duration || 12)})`
  }
  if (msg.type === 'document') {
    return `${prefix}${msg.fileName || 'Document'}`
  }
  if (msg.type === 'poll') {
    return `${prefix}Poll: ${msg.question}`
  }
  if (msg.type === 'call') {
    return msg.text
  }
  return `${prefix}${msg.text || ''}`
}

export const WALLPAPER_PRESETS = [
  { id: 'default', label: 'Classic', light: '#efeae2', dark: '#0b141a' },
  { id: 'sage', label: 'Mint Mist', light: '#e4efe9', dark: '#0d1917' },
  { id: 'sky', label: 'Cool Slate', light: '#e4edf2', dark: '#0c151d' },
  { id: 'sand', label: 'Warm Sand', light: '#f4ebe1', dark: '#171412' },
  { id: 'rose', label: 'Soft Clay', light: '#f3e7e5', dark: '#191214' },
  { id: 'minimal', label: 'Clean', light: '#f5f6f6', dark: '#111b21' },
]

export const SENDER_COLORS = [
  '#008069',
  '#d3396d',
  '#1f7aec',
  '#b85d00',
  '#0e7a8a',
  '#9c3b8e',
  '#4e8a16',
]
