import { useState, useEffect } from 'react'
import { Lock, Mail, Phone, User, KeyRound, ArrowRight, Loader2 } from 'lucide-react'
import { ApexLogo } from './ApexLogo'
import { Avatar } from './Avatar'
import { apiRequest } from '../utils/api'

export function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState('login') // 'login' | 'register'
  const [name, setName] = useState('')
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [demoUsers, setDemoUsers] = useState([])

  useEffect(() => {
    apiRequest('/api/auth/demo-users')
      .then((res) => setDemoUsers(res.users || []))
      .catch(() => setDemoUsers([]))
  }, [])

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login'
      const payload =
        mode === 'register'
          ? { name: name.trim(), identifier: identifier.trim(), password }
          : { identifier: identifier.trim(), password }
      const data = await apiRequest(endpoint, { method: 'POST', body: payload, token: null })
      onAuthenticated(data.token, data.user)
    } catch (err) {
      setError(err.message || 'Authentication failed')
    } finally {
      setLoading(false)
    }
  }

  const handleQuickLogin = async (email) => {
    setError('')
    setLoading(true)
    try {
      const data = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: { identifier: email, password: 'password123' },
        token: null,
      })
      onAuthenticated(data.token, data.user)
    } catch (err) {
      setError(err.message || 'Quick login failed')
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
            <p className="auth-subtitle">Real-time messaging with WebSockets &amp; live WebRTC calls</p>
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
            }}
          >
            Create account
          </button>
        </div>

        <form className="auth-form" onSubmit={handleSubmit}>
          {mode === 'register' && (
            <label className="auth-field">
              <span>Full name</span>
              <div className="auth-input-wrap">
                <User size={16} />
                <input
                  id="auth-name"
                  type="text"
                  placeholder="e.g. Jordan Rivera"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  maxLength={40}
                />
              </div>
            </label>
          )}

          <label className="auth-field">
            <span>Email or phone number</span>
            <div className="auth-input-wrap">
              {identifier.includes('@') ? <Mail size={16} /> : <Phone size={16} />}
              <input
                id="auth-identifier"
                type="text"
                placeholder="you@example.com or +2348035550192"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                required
                autoComplete="username"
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

        {demoUsers.length > 0 && (
          <div className="auth-demo-section">
            <div className="auth-demo-label">Quick demo accounts (password: password123)</div>
            <div className="auth-demo-grid">
              {demoUsers.slice(0, 4).map((u) => (
                <button
                  key={u.id}
                  id={`demo-login-${u.id}`}
                  type="button"
                  className="auth-demo-chip"
                  disabled={loading}
                  onClick={() => handleQuickLogin(u.email)}
                >
                  <Avatar name={u.name} color={u.avatarColor} size={28} />
                  <span>{u.name.split(' ')[0]}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="auth-footer-note">
          <Lock size={13} />
          <span>Sign in as two accounts in different browser tabs to test live chat &amp; calls.</span>
        </div>
      </div>
    </div>
  )
}
