import { useState, useRef, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  X,
  Sparkles,
  SendHorizontal,
  Copy,
  CornerDownLeft,
  Loader2,
  Trash2,
  Wand2,
  FileText,
  Languages,
} from 'lucide-react'
import { askApexAi } from '../utils/ai'

const QUICK_PROMPTS = [
  { id: 'summarize', label: 'Summarize chat', icon: FileText, prompt: 'Summarize the recent messages in this chat concisely with key takeaways.' },
  { id: 'reply', label: 'Draft reply', icon: CornerDownLeft, prompt: 'Draft a friendly, clear reply to the latest message in this chat.' },
  { id: 'polish', label: 'Make professional', icon: Wand2, prompt: 'Suggest a polite, professional reply to the latest message in this chat.' },
  { id: 'translate', label: 'Translate', icon: Languages, prompt: 'Translate the latest message in this chat into clear English (or explain its meaning).' },
]

export function AiPanel({ open, chat, onClose, onInsertReply, onCopy }) {
  const [messages, setMessages] = useState([
    {
      id: 'ai_welcome',
      role: 'assistant',
      content: 'Hi! I’m Apex AI. Ask me anything, summarize this conversation, or draft your next reply.',
    },
  ])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const scrollRef = useRef(null)

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
    }
  }, [messages, loading])

  const buildChatContext = () => {
    if (!chat || !chat.messages?.length) return ''
    return chat.messages
      .filter((m) => !m.deleted && (m.text || m.caption))
      .slice(-14)
      .map((m) => `${m.senderId === 'me' ? 'Me' : chat.name}: ${m.text || m.caption}`)
      .join('\n')
  }

  const sendPrompt = async (rawPrompt) => {
    const prompt = rawPrompt.trim()
    if (!prompt || loading) return

    const userMsg = { id: `u_${Date.now()}`, role: 'user', content: prompt }
    const nextHistory = [...messages, userMsg]
    setMessages(nextHistory)
    setInput('')
    setLoading(true)

    try {
      const ctx = buildChatContext()
      const apiMessages = []
      if (ctx) {
        apiMessages.push({
          role: 'system',
          content: `You are Apex AI, a concise, helpful messaging assistant inside Apex Chat. Here is the active conversation context:\n${ctx}`,
        })
      }
      nextHistory.slice(-8).forEach((m) => {
        if (m.id !== 'ai_welcome') {
          apiMessages.push({ role: m.role, content: m.content })
        }
      })

      const reply = await askApexAi(apiMessages)
      setMessages((prev) => [
        ...prev,
        { id: `a_${Date.now()}`, role: 'assistant', content: reply || 'Done!' },
      ])
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e_${Date.now()}`,
          role: 'assistant',
          content: err.message || 'Sorry, I could not reach Apex AI right now.',
          isError: true,
        },
      ])
    } finally {
      setLoading(false)
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          className="right-drawer ai-panel"
          aria-label="Apex AI assistant"
          initial={{ x: 64, opacity: 0, rotateY: -8 }}
          animate={{ x: 0, opacity: 1, rotateY: 0 }}
          exit={{ x: 64, opacity: 0, rotateY: -6 }}
          transition={{ type: 'spring', stiffness: 320, damping: 30 }}
          style={{ transformPerspective: 1100, transformOrigin: 'right center' }}
        >
          <header className="drawer-header ai-header">
            <div className="ai-title-group">
              <div className="ai-orb-icon">
                <Sparkles size={16} />
              </div>
              <div>
                <h2>Apex AI</h2>
                <span className="ai-sub">Cloudflare Workers AI</span>
              </div>
            </div>
            <div className="header-actions">
              <button
                className="icon-btn small"
                onClick={() =>
                  setMessages([
                    {
                      id: 'ai_welcome',
                      role: 'assistant',
                      content: 'Chat cleared. How can I help?',
                    },
                  ])
                }
                title="Clear AI chat"
                aria-label="Clear AI chat"
              >
                <Trash2 size={16} />
              </button>
              <button className="icon-btn small" onClick={onClose} aria-label="Close AI panel">
                <X size={20} />
              </button>
            </div>
          </header>

          <div className="ai-quick-grid">
            {QUICK_PROMPTS.map((item) => {
              const Icon = item.icon
              return (
                <motion.button
                  key={item.id}
                  type="button"
                  whileHover={{ y: -2, scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                  className="ai-quick-chip"
                  disabled={loading}
                  onClick={() => sendPrompt(item.prompt)}
                >
                  <Icon size={13} />
                  <span>{item.label}</span>
                </motion.button>
              )
            })}
          </div>

          <div className="ai-messages-scroll" ref={scrollRef}>
            {messages.map((m) => (
              <motion.div
                key={m.id}
                initial={{ opacity: 0, y: 10, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                className={`ai-msg ${m.role} ${m.isError ? 'error' : ''}`}
              >
                <div className="ai-msg-text">{m.content}</div>
                {m.role === 'assistant' && !m.isError && m.id !== 'ai_welcome' && (
                  <div className="ai-msg-actions">
                    <button type="button" onClick={() => onCopy(m.content)}>
                      <Copy size={12} /> Copy
                    </button>
                    {chat && (
                      <button type="button" onClick={() => onInsertReply(m.content)}>
                        <SendHorizontal size={12} /> Send to chat
                      </button>
                    )}
                  </div>
                )}
              </motion.div>
            ))}

            {loading && (
              <div className="ai-msg assistant loading">
                <Loader2 size={15} className="spin" />
                <span>Thinking…</span>
              </div>
            )}
          </div>

          <form
            className="ai-input-bar"
            onSubmit={(e) => {
              e.preventDefault()
              sendPrompt(input)
            }}
          >
            <input
              id="ai-prompt-input"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask Apex AI anything…"
              disabled={loading}
            />
            <motion.button
              type="submit"
              whileTap={{ scale: 0.92 }}
              className="send-fab small"
              disabled={!input.trim() || loading}
              aria-label="Send to Apex AI"
            >
              <SendHorizontal size={16} />
            </motion.button>
          </form>
        </motion.aside>
      )}
    </AnimatePresence>
  )
}
