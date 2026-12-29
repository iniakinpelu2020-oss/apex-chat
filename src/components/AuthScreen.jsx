import { useState, useRef } from 'react'
import { motion, useMotionValue, useSpring, useTransform, AnimatePresence } from 'framer-motion'
import { Lock, Mail, User, AtSign, KeyRound, ArrowRight, Loader2, Sparkles } from 'lucide-react'
import { ApexLogo } from './ApexLogo'
import { supabase, sanitizeUsername } from '../utils/supabase'

export function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState('login') // 'login' | 'register'
  const [displayName, setDisplayName] = useState('')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(false)

  // Interactive 3D tilt tracking
  const cardRef = useRef(null)
  const mouseX = useMotionValue(0)
  const mouseY = useMotionValue(0)
  const rotateX = useSpring(useTransform(mouseY, [-0.5, 0.5], [7, -7]), { stiffness: 180, damping: 20 })
  const rotateY = useSpring(useTransform(mouseX, [-0.5, 0.5], [-7, 7]), { stiffness: 180, damping: 20 })

  const handleMouseMove = (e) => {
    const rect = cardRef.current?.getBoundingClientRect()
    if (!rect) return
    mouseX.set((e.clientX - rect.left) / rect.width - 0.5)
    mouseY.set((e.clientY - rect.top) / rect.height - 0.5)
  }

  const handleMouseLeave = () => {
    mouseX.set(0)
    mouseY.set(0)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setNotice('')
    setLoading(true)

    try {
      if (mode === 'register') {
        const cleanUser = sanitizeUsername(username || displayName || email.split('@')[0])
        if (cleanUser.length < 3) {
          throw new Error('Username must be at least 3 characters (letters, numbers, underscores).')
        }
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: email.trim().toLowerCase(),
          password,
          options: {
            data: {
              display_name: displayName.trim() || cleanUser,
              username: cleanUser,
            },
          },
        })
        if (signUpError) {
          if (/already registered/i.test(signUpError.message)) {
            throw new Error(
              'This email address is already registered (it is not a username error). Switch to Sign in with that email, or use a different email.'
            )
          }
          throw signUpError
        }
        if (!data.session) {
          setNotice('Account created! Please check your email to confirm your account, then sign in.')
          setMode('login')
          return
        }
        const { error: profileError } = await supabase.from('profiles').upsert({
          id: data.session.user.id,
          username: cleanUser,
          display_name: displayName.trim() || cleanUser,
        })
        if (profileError && /duplicate|unique/i.test(profileError.message)) {
          throw new Error('That username is already taken. Please pick a different username.')
        }
        onAuthenticated(data.session)
      } else {
        const { data, error: signInError } = await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password,
        })
        if (signInError) throw signInError
        onAuthenticated(data.session)
      }
    } catch (err) {
      setError(err.message || 'Authentication failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-page auth-3d-stage">
      <div className="auth-ambient-orbs" aria-hidden="true">
        <span className="orb orb-1" />
        <span className="orb orb-2" />
        <span className="orb orb-3" />
      </div>

      <motion.div
        ref={cardRef}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        className="auth-card auth-card-3d"
        initial={{ opacity: 0, y: 26, scale: 0.96, rotateX: 8 }}
        animate={{ opacity: 1, y: 0, scale: 1, rotateX: 0 }}
        transition={{ type: 'spring', stiffness: 210, damping: 24 }}
        style={{
          rotateX,
          rotateY,
          transformPerspective: 1200,
          transformStyle: 'preserve-3d',
        }}
      >
        <div className="auth-brand" style={{ transform: 'translateZ(26px)' }}>
          <motion.div
            className="auth-logo-wrap logo-3d-float"
            animate={{ y: [0, -5, 0], rotateY: [0, 8, 0, -8, 0] }}
            transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
          >
            <ApexLogo size={42} />
          </motion.div>
          <div>
            <h1 className="auth-title">
              Apex <span className="accent-text">Chat</span>
            </h1>
            <p className="auth-subtitle">
              <Sparkles size={12} className="inline-sparkle" />
              Real-time messaging, WebRTC &amp; Apex AI
            </p>
          </div>
        </div>

        <div className="auth-mode-tabs" role="tablist" style={{ transform: 'translateZ(18px)' }}>
          {['login', 'register'].map((tab) => (
            <button
              key={tab}
              id={`auth-tab-${tab}`}
              role="tab"
              aria-selected={mode === tab}
              className={`auth-tab-btn ${mode === tab ? 'active' : ''}`}
              onClick={() => {
                setMode(tab)
                setError('')
                setNotice('')
              }}
            >
              {mode === tab && (
                <motion.span
                  layoutId="auth-tab-pill"
                  className="auth-tab-indicator"
                  transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                />
              )}
              <span className="auth-tab-label">
                {tab === 'login' ? 'Sign in' : 'Create account'}
              </span>
            </button>
          ))}
        </div>

        <form className="auth-form" onSubmit={handleSubmit} style={{ transform: 'translateZ(20px)' }}>
          <AnimatePresence initial={false} mode="popLayout">
            {mode === 'register' && (
              <motion.div
                key="register-fields"
                className="auth-register-fields"
                initial={{ opacity: 0, height: 0, y: -6 }}
                animate={{ opacity: 1, height: 'auto', y: 0 }}
                exit={{ opacity: 0, height: 0, y: -6 }}
                transition={{ duration: 0.22 }}
              >
                <label className="auth-field">
                  <span>Display name</span>
                  <div className="auth-input-wrap">
                    <User size={16} />
                    <input
                      id="auth-name"
                      type="text"
                      placeholder="Enter your name"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      required
                      maxLength={40}
                    />
                  </div>
                </label>

                <label className="auth-field">
                  <span>Username</span>
                  <div className="auth-input-wrap">
                    <AtSign size={16} />
                    <input
                      id="auth-username"
                      type="text"
                      placeholder="e.g. alex_morgan"
                      value={username}
                      onChange={(e) =>
                        setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20))
                      }
                      required
                      minLength={3}
                      maxLength={20}
                    />
                  </div>
                </label>
              </motion.div>
            )}
          </AnimatePresence>

          <label className="auth-field">
            <span>Email address</span>
            <div className="auth-input-wrap">
              <Mail size={16} />
              <input
                id="auth-identifier"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
              />
            </div>
          </label>

          <label className="auth-field">
            <span>Password</span>
            <div className="auth-input-wrap">
              <KeyRound size={16} />
              <input
                id="auth-password"
                type="password"
                placeholder={mode === 'register' ? 'At least 6 characters' : 'Enter your password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={mode === 'register' ? 6 : 1}
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
              />
            </div>
          </label>

          {notice && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              className="auth-error"
              style={{ background: 'var(--accent-soft)', color: 'var(--accent-strong)' }}
              role="status"
            >
              {notice}
            </motion.div>
          )}

          {error && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              className="auth-error"
              role="alert"
            >
              {error}
            </motion.div>
          )}

          <motion.button
            id="auth-submit-btn"
            type="submit"
            whileHover={{ y: -1, scale: 1.01 }}
            whileTap={{ scale: 0.98 }}
            className="auth-submit-btn"
            disabled={loading}
          >
            {loading ? (
              <Loader2 size={18} className="spin" />
            ) : (
              <>
                <span>{mode === 'register' ? 'Create account' : 'Sign in'}</span>
                <ArrowRight size={17} />
              </>
            )}
          </motion.button>
        </form>

        <div className="auth-footer-note" style={{ transform: 'translateZ(12px)' }}>
          <Lock size={13} />
          <span>Secured by Supabase Auth with Row-Level Security.</span>
        </div>
      </motion.div>
    </div>
  )
}
