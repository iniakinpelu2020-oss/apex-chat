import { useState } from 'react'
import { Lock, Mail, User, AtSign, KeyRound, ArrowRight, Loader2 } from 'lucide-react'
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
        // Upsert profile row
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
    <div className="auth-page">
      <div className="app-top-strip" aria-hidden="true" />
      <div className="auth-card">
        <div className="auth-brand">
          <div className="auth-logo-wrap">
            <ApexLogo size={42} />
          </div>
          <div>
            <h1 className="auth-title">
              Apex <span className="accent-text">Chat</span>
            </h1>
            <p className="auth-subtitle">Powered by Supabase Auth, Realtime &amp; WebRTC</p>
          </div>
        </div>

        <div className="auth-mode-tabs" role="tablist">
          <button
            id="auth-tab-login"
            role="tab"
            aria-selected={mode === 'login'}
            className={mode === 'login' ? 'active' : ''}
            onClick={() => {
              setMode('login')
              setError('')
              setNotice('')
            }}
          >
            Sign in
          </button>
          <button
            id="auth-tab-register"
            role="tab"
            aria-selected={mode === 'register'}
            className={mode === 'register' ? 'active' : ''}
            onClick={() => {
              setMode('register')
              setError('')
              setNotice('')
            }}
          >
            Create account
          </button>
        </div>

        <form className="auth-form" onSubmit={handleSubmit}>
          {mode === 'register' && (
            <>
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
            </>
          )}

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
            <div
              className="auth-error"
              style={{ background: 'var(--accent-soft)', color: 'var(--accent-strong)' }}
              role="status"
            >
              {notice}
            </div>
          )}

          {error && (
            <div className="auth-error" role="alert">
              {error}
            </div>
          )}

          <button id="auth-submit-btn" type="submit" className="auth-submit-btn" disabled={loading}>
            {loading ? (
              <Loader2 size={18} className="spin" />
            ) : (
              <>
                <span>{mode === 'register' ? 'Create account' : 'Sign in'}</span>
                <ArrowRight size={17} />
              </>
            )}
          </button>
        </form>

        <div className="auth-footer-note">
          <Lock size={13} />
          <span>Secured by Supabase Auth with Row-Level Security.</span>
        </div>
      </div>
    </div>
  )
}
