import { createClient } from '@supabase/supabase-js'

const supabaseUrl =
  import.meta.env.VITE_SUPABASE_URL || 'https://wdohxkzgcylzuphkkgpv.supabase.co'
const supabaseAnonKey =
  import.meta.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_cAsMvTEKKE1jVKRNkup4hg_wSB2Y1jt'

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
})

const signedUrlCache = new Map()

export async function getSignedMediaUrl(bucket, path, expiresIn = 3600) {
  if (!path) return null
  if (/^https?:\/\//.test(path) || path.startsWith('data:')) return path
  const cacheKey = `${bucket}:${path}`
  const cached = signedUrlCache.get(cacheKey)
  if (cached && cached.expiresAt > Date.now() + 30000) {
    return cached.url
  }
  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(path, expiresIn)
  if (error || !data?.signedUrl) return null
  signedUrlCache.set(cacheKey, {
    url: data.signedUrl,
    expiresAt: Date.now() + expiresIn * 1000,
  })
  return data.signedUrl
}

export function sanitizeUsername(raw = '') {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 20)
}

export function colorForId(id = '') {
  const palette = ['#008069', '#1f7aec', '#d3396d', '#0e7a8a', '#b85d00', '#4e8a16', '#9c3b8e']
  let sum = 0
  for (let i = 0; i < id.length; i++) sum += id.charCodeAt(i)
  return palette[sum % palette.length]
}

export async function uploadChatMedia(userId, file) {
  const ext = (file.name?.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '')
  const safeName = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}.${ext || 'bin'}`
  const path = `${userId}/${safeName}`

  const { error } = await supabase.storage.from('chat-media').upload(path, file, {
    cacheControl: '3600',
    upsert: false,
    contentType: file.type || 'application/octet-stream',
  })
  if (error) throw error
  return path
}
