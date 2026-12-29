import { supabase } from './supabase'

const AI_URL =
  import.meta.env.VITE_AI_URL || 'https://pulse-chat-ai.iniakinpelu2020.workers.dev'

async function getAccessToken() {
  const { data } = await supabase.auth.getSession()
  return data?.session?.access_token || null
}

export async function askApexAi(messages) {
  const token = await getAccessToken()
  if (!token) throw new Error('Sign in to use Apex AI.')

  const res = await fetch(`${AI_URL}/`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ mode: 'chat', messages }),
  })

  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.error || `AI request failed (${res.status})`)
  }
  return data.text || ''
}

export async function getSmartReplies(recentMessages) {
  if (!recentMessages || recentMessages.length === 0) return []
  const token = await getAccessToken()
  if (!token) return []

  try {
    const res = await fetch(`${AI_URL}/`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ mode: 'smart_replies', messages: recentMessages }),
    })
    if (!res.ok) return []
    const data = await res.json().catch(() => ({}))
    return Array.isArray(data.replies) ? data.replies.slice(0, 3) : []
  } catch {
    return []
  }
}
