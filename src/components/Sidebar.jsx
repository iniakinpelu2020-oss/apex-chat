import { useState } from 'react'
import {
  Plus,
  Phone,
  Video,
  ArrowDownLeft,
  ArrowUpRight,
  Users,
  ChevronRight,
  Check,
  Palette,
  Volume2,
  VolumeX,
  CornerDownLeft,
  Eye,
  ShieldCheck,
  Pencil,
  UserPlus,
  Bell,
  LogOut,
} from 'lucide-react'
import { ChatList } from './ChatList'
import { Avatar } from './Avatar'
import { formatChatListTime, WALLPAPER_PRESETS } from '../utils/helpers'

export function Sidebar({
  activeTab,
  chats,
  contactsMap,
  activeChatId,
  typingChatIds,
  statuses,
  myStatus,
  communities,
  calls,
  settings,
  profile,
  theme,
  onSelectChat,
  onNewChat,
  onNewGroup,
  onOpenStarred,
  onMarkAllRead,
  onToggleTheme,
  onChatAction,
  onViewStatus,
  onComposeStatus,
  onStartCall,
  onUpdateSettings,
  onUpdateProfile,
  notificationPermission,
  onRequestNotifications,
  onLogout,
}) {
  const [editingField, setEditingField] = useState(null)
  const [fieldDraft, setFieldDraft] = useState('')

  if (activeTab === 'chats') {
    return (
      <ChatList
        chats={chats}
        contactsMap={contactsMap}
        activeChatId={activeChatId}
        typingChatIds={typingChatIds}
        onSelectChat={onSelectChat}
        onNewChat={onNewChat}
        onNewGroup={onNewGroup}
        onOpenStarred={onOpenStarred}
        onMarkAllRead={onMarkAllRead}
        onToggleTheme={onToggleTheme}
        theme={theme}
        onChatAction={onChatAction}
      />
    )
  }

  if (activeTab === 'status') {
    const recent = statuses.filter((s) => !s.viewed)
    const viewed = statuses.filter((s) => s.viewed)

    return (
      <div className="sidebar-pane">
        <header className="sidebar-header">
          <h1 className="sidebar-title">Status</h1>
          <button
            id="btn-add-status"
            className="icon-btn"
            onClick={onComposeStatus}
            title="Add status update"
            aria-label="Add status update"
          >
            <Plus size={21} />
          </button>
        </header>

        <div className="sidebar-scroll">
          <div className="status-row" onClick={myStatus ? () => onViewStatus(myStatus) : onComposeStatus} role="button" tabIndex={0}>
            <div className="status-avatar-plus">
              <Avatar
                name={profile.name}
                src={profile.avatarUrl}
                color={profile.avatarColor}
                size={48}
                statusRing={myStatus ? 'unviewed' : null}
              />
              {!myStatus && (
                <span className="status-plus-badge">
                  <Plus size={12} strokeWidth={3} />
                </span>
              )}
            </div>
            <div className="chat-row-body">
              <div className="chat-row-name">My status</div>
              <div className="status-sub">
                {myStatus
                  ? `${myStatus.items.length} update${myStatus.items.length > 1 ? 's' : ''} · Tap to view`
                  : 'Click to share a status update'}
              </div>
            </div>
            <button
              className="icon-btn small"
              onClick={(e) => {
                e.stopPropagation()
                onComposeStatus()
              }}
              title="New status"
              aria-label="New status"
            >
              <Pencil size={15} />
            </button>
          </div>

          {recent.length > 0 && (
            <>
              <div className="section-label">Recent updates</div>
              {recent.map((st) => (
                <button
                  key={st.id}
                  id={`status-item-${st.id}`}
                  className="status-row"
                  onClick={() => onViewStatus(st)}
                >
                  <Avatar
                    name={st.name}
                    src={st.avatarUrl}
                    color={st.avatarColor}
                    size={48}
                    statusRing="unviewed"
                  />
                  <div className="chat-row-body">
                    <div className="chat-row-name">{st.name}</div>
                    <div className="status-sub">
                      {formatChatListTime(st.items[st.items.length - 1]?.timestamp)}
                    </div>
                  </div>
                </button>
              ))}
            </>
          )}

          {viewed.length > 0 && (
            <>
              <div className="section-label">Viewed updates</div>
              {viewed.map((st) => (
                <button
                  key={st.id}
                  className="status-row"
                  onClick={() => onViewStatus(st)}
                >
                  <Avatar
                    name={st.name}
                    src={st.avatarUrl}
                    color={st.avatarColor}
                    size={48}
                    statusRing="viewed"
                  />
                  <div className="chat-row-body">
                    <div className="chat-row-name">{st.name}</div>
                    <div className="status-sub">
                      {formatChatListTime(st.items[st.items.length - 1]?.timestamp)}
                    </div>
                  </div>
                </button>
              ))}
            </>
          )}

          <div className="encrypted-note">
            <ShieldCheck size={14} />
            <span>Your status updates are end-to-end encrypted</span>
          </div>
        </div>
      </div>
    )
  }

  if (activeTab === 'communities') {
    return (
      <div className="sidebar-pane">
        <header className="sidebar-header">
          <h1 className="sidebar-title">Communities</h1>
          <button
            className="icon-btn"
            onClick={onNewGroup}
            title="New group"
            aria-label="Create group"
          >
            <UserPlus size={20} />
          </button>
        </header>

        <div className="sidebar-scroll">
          {communities.length === 0 ? (
            <div className="sidebar-empty">
              <p className="sidebar-empty-title">No communities yet</p>
              <button className="text-btn" onClick={onNewGroup}>
                Create a group
              </button>
            </div>
          ) : (
            communities.map((comm) => (
              <div key={comm.id} className="community-card">
                <div className="community-card-head">
                  <div className="community-avatar" style={{ backgroundColor: comm.color }}>
                    <Users size={22} color="#fff" />
                  </div>
                  <div className="chat-row-body">
                    <div className="chat-row-name">{comm.name}</div>
                    <div className="status-sub">{comm.memberCount} members</div>
                  </div>
                </div>
                <p className="community-desc">{comm.description}</p>
                <div className="community-channels">
                  {comm.channels.map((ch) => (
                    <button
                      key={ch.id}
                      className="community-channel-row"
                      onClick={() => onSelectChat(ch.linkedChatId || ch.id)}
                    >
                      <div className="chat-row-body">
                        <div className="channel-title">{ch.label}</div>
                        <div className="status-sub">{ch.subtitle}</div>
                      </div>
                      {ch.unread > 0 ? (
                        <span className="unread-pill tabular-nums">{ch.unread}</span>
                      ) : (
                        <ChevronRight size={16} className="meta-muted-icon" />
                      )}
                    </button>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    )
  }

  if (activeTab === 'calls') {
    return (
      <div className="sidebar-pane">
        <header className="sidebar-header">
          <h1 className="sidebar-title">Calls</h1>
          <button
            className="icon-btn"
            onClick={onNewChat}
            title="New call"
            aria-label="Start new call"
          >
            <Phone size={19} />
          </button>
        </header>

        <div className="sidebar-scroll">
          <div className="section-label">Recent</div>
          {calls.map((call) => {
            const isVideo = call.type === 'video'
            return (
              <div key={call.id} className="call-row">
                <Avatar
                  name={call.name}
                  src={call.avatarUrl}
                  color={call.avatarColor}
                  size={44}
                />
                <div className="chat-row-body">
                  <div className={`chat-row-name ${call.missed ? 'missed-text' : ''}`}>
                    {call.name}
                  </div>
                  <div className="call-meta">
                    {call.direction === 'incoming' ? (
                      <ArrowDownLeft
                        size={14}
                        className={call.missed ? 'missed-text' : 'call-ok'}
                      />
                    ) : (
                      <ArrowUpRight size={14} className="call-ok" />
                    )}
                    <span>
                      {call.missed
                        ? 'Missed'
                        : call.duration
                          ? `${call.direction === 'incoming' ? 'Incoming' : 'Outgoing'} · ${call.duration}`
                          : call.direction}
                    </span>
                    <span className="call-dot">·</span>
                    <span>{formatChatListTime(call.timestamp)}</span>
                  </div>
                </div>
                <button
                  className="icon-btn small accent-icon"
                  onClick={() => onStartCall(call.contactId, isVideo ? 'video' : 'voice')}
                  title={isVideo ? 'Video call' : 'Voice call'}
                  aria-label={`Call ${call.name}`}
                >
                  {isVideo ? <Video size={18} /> : <Phone size={17} />}
                </button>
              </div>
            )
          })}
        </div>
      </div>
    )
  }

  if (activeTab === 'settings') {
    return (
      <div className="sidebar-pane">
        <header className="sidebar-header">
          <h1 className="sidebar-title">Settings</h1>
        </header>

        <div className="sidebar-scroll settings-scroll">
          <div className="settings-section">
            <div className="section-label">Appearance</div>
            <div className="settings-row">
              <div className="settings-row-info">
                <Palette size={18} />
                <div>
                  <div className="settings-row-title">Theme</div>
                  <div className="status-sub">
                    Currently using {theme === 'dark' ? 'Dark' : 'Light'} mode
                  </div>
                </div>
              </div>
              <button
                id="settings-theme-toggle"
                className={`toggle-switch ${theme === 'dark' ? 'on' : ''}`}
                onClick={onToggleTheme}
                aria-label="Toggle dark mode"
                aria-pressed={theme === 'dark'}
              >
                <span className="toggle-knob" />
              </button>
            </div>

            <div className="wallpaper-picker-block">
              <div className="settings-row-title">Chat wallpaper</div>
              <div className="wallpaper-grid">
                {WALLPAPER_PRESETS.map((wp) => {
                  const swatch = theme === 'dark' ? wp.dark : wp.light
                  const active = settings.wallpaper === wp.id
                  return (
                    <button
                      key={wp.id}
                      className={`wallpaper-swatch ${active ? 'active' : ''}`}
                      style={{ backgroundColor: swatch }}
                      onClick={() => onUpdateSettings({ wallpaper: wp.id })}
                      title={wp.label}
                      aria-label={`${wp.label} wallpaper`}
                    >
                      {active && <Check size={16} color="var(--accent-strong)" strokeWidth={3} />}
                      <span>{wp.label}</span>
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          <div className="settings-section">
            <div className="section-label">Messaging</div>

            <div className="settings-row">
              <div className="settings-row-info">
                {settings.sound ? <Volume2 size={18} /> : <VolumeX size={18} />}
                <div>
                  <div className="settings-row-title">Notification sounds</div>
                  <div className="status-sub">Play subtle chimes on send & receive</div>
                </div>
              </div>
              <button
                className={`toggle-switch ${settings.sound ? 'on' : ''}`}
                onClick={() => onUpdateSettings({ sound: !settings.sound })}
                aria-label="Toggle notification sounds"
                aria-pressed={settings.sound}
              >
                <span className="toggle-knob" />
              </button>
            </div>

            <div className="settings-row">
              <div className="settings-row-info">
                <CornerDownLeft size={18} />
                <div>
                  <div className="settings-row-title">Enter key sends</div>
                  <div className="status-sub">Use Shift+Enter for a new line</div>
                </div>
              </div>
              <button
                className={`toggle-switch ${settings.enterToSend ? 'on' : ''}`}
                onClick={() => onUpdateSettings({ enterToSend: !settings.enterToSend })}
                aria-label="Toggle enter to send"
                aria-pressed={settings.enterToSend}
              >
                <span className="toggle-knob" />
              </button>
            </div>

            <div className="settings-row">
              <div className="settings-row-info">
                <Eye size={18} />
                <div>
                  <div className="settings-row-title">Read receipts</div>
                  <div className="status-sub">Show blue checkmarks when messages are read</div>
                </div>
              </div>
              <button
                className={`toggle-switch ${settings.readReceipts ? 'on' : ''}`}
                onClick={() => onUpdateSettings({ readReceipts: !settings.readReceipts })}
                aria-label="Toggle read receipts"
                aria-pressed={settings.readReceipts}
              >
                <span className="toggle-knob" />
              </button>
            </div>
            <div className="settings-row">
              <div className="settings-row-info">
                <Bell size={18} />
                <div>
                  <div className="settings-row-title">Push notifications</div>
                  <div className="status-sub">
                    {notificationPermission === 'granted'
                      ? 'Enabled for background messages & calls'
                      : notificationPermission === 'denied'
                        ? 'Blocked in browser settings'
                        : 'Click to enable browser alerts'}
                  </div>
                </div>
              </div>
              <button
                id="settings-notif-btn"
                className={`toggle-switch ${notificationPermission === 'granted' ? 'on' : ''}`}
                onClick={onRequestNotifications}
                aria-label="Enable push notifications"
                aria-pressed={notificationPermission === 'granted'}
              >
                <span className="toggle-knob" />
              </button>
            </div>
          </div>

          <div className="settings-section">
            <div className="section-label">Account</div>
            <button id="btn-logout" className="danger-outline-btn" onClick={onLogout}>
              <LogOut size={16} />
              Sign out
            </button>
          </div>
        </div>
      </div>
    )
  }

  // Profile tab
  const startEdit = (field, value) => {
    setEditingField(field)
    setFieldDraft(value)
  }

  const commitEdit = () => {
    if (editingField && fieldDraft.trim()) {
      onUpdateProfile({ [editingField]: fieldDraft.trim() })
    }
    setEditingField(null)
  }

  const avatarColors = ['#008069', '#1f7aec', '#d3396d', '#0e7a8a', '#b85d00', '#4e8a16', '#9c3b8e']

  return (
    <div className="sidebar-pane">
      <header className="sidebar-header">
        <h1 className="sidebar-title">Profile</h1>
      </header>

      <div className="sidebar-scroll profile-scroll">
        <div className="profile-hero">
          <Avatar
            name={profile.name}
            src={profile.avatarUrl}
            color={profile.avatarColor}
            size={112}
          />
          <div className="color-dot-row">
            {avatarColors.map((col) => (
              <button
                key={col}
                className={`color-dot ${profile.avatarColor === col ? 'active' : ''}`}
                style={{ backgroundColor: col }}
                onClick={() => onUpdateProfile({ avatarColor: col })}
                aria-label={`Choose color ${col}`}
              />
            ))}
          </div>
        </div>

        <div className="profile-field">
          <label className="profile-label">Your name</label>
          {editingField === 'name' ? (
            <div className="inline-edit-row">
              <input
                type="text"
                value={fieldDraft}
                onChange={(e) => setFieldDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitEdit()
                  if (e.key === 'Escape') setEditingField(null)
                }}
                autoFocus
                maxLength={40}
              />
              <button className="icon-btn small accent-icon" onClick={commitEdit} aria-label="Save name">
                <Check size={18} />
              </button>
            </div>
          ) : (
            <div className="profile-value-row">
              <span>{profile.name}</span>
              <button
                className="icon-btn small"
                onClick={() => startEdit('name', profile.name)}
                aria-label="Edit name"
              >
                <Pencil size={15} />
              </button>
            </div>
          )}
          <p className="status-sub">This name is visible to your Apex Chat contacts.</p>
        </div>

        <div className="profile-field">
          <label className="profile-label">About</label>
          {editingField === 'about' ? (
            <div className="inline-edit-row">
              <input
                type="text"
                value={fieldDraft}
                onChange={(e) => setFieldDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitEdit()
                  if (e.key === 'Escape') setEditingField(null)
                }}
                autoFocus
                maxLength={120}
              />
              <button className="icon-btn small accent-icon" onClick={commitEdit} aria-label="Save about">
                <Check size={18} />
              </button>
            </div>
          ) : (
            <div className="profile-value-row">
              <span>{profile.about}</span>
              <button
                className="icon-btn small"
                onClick={() => startEdit('about', profile.about)}
                aria-label="Edit about"
              >
                <Pencil size={15} />
              </button>
            </div>
          )}
        </div>

        <div className="profile-field">
          <label className="profile-label">Phone</label>
          <div className="profile-value-row">
            <span className="tabular-nums">{profile.phone}</span>
          </div>
        </div>
      </div>
    </div>
  )
}
