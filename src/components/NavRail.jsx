import {
  MessageSquareText,
  CircleDashed,
  Users,
  Phone,
  Settings,
  Sun,
  Moon,
  Star,
  Sparkles,
} from 'lucide-react'
import { ApexLogo } from './ApexLogo'
import { Avatar } from './Avatar'

export function NavRail({
  activeTab,
  onSelectTab,
  totalUnread,
  hasUnviewedStatus,
  starredCount,
  theme,
  onToggleTheme,
  profile,
  onOpenStarred,
  onOpenAi,
  aiOpen,
}) {
  const navItems = [
    {
      id: 'chats',
      label: 'Chats',
      icon: MessageSquareText,
      badge: totalUnread > 0 ? totalUnread : null,
    },
    {
      id: 'status',
      label: 'Status',
      icon: CircleDashed,
      dot: hasUnviewedStatus,
    },
    {
      id: 'communities',
      label: 'Communities',
      icon: Users,
    },
    {
      id: 'calls',
      label: 'Calls',
      icon: Phone,
    },
  ]

  return (
    <nav className="nav-rail" aria-label="Primary navigation">
      <div className="nav-rail-top">
        <button
          id="rail-logo-btn"
          className="nav-rail-brand"
          onClick={() => onSelectTab('chats')}
          title="Apex Chat"
          aria-label="Apex Chat home"
        >
          <ApexLogo size={28} />
        </button>

        <div className="nav-rail-divider" />

        {navItems.map((item) => {
          const Icon = item.icon
          const active = activeTab === item.id
          return (
            <button
              key={item.id}
              id={`rail-tab-${item.id}`}
              className={`nav-rail-btn ${active ? 'active' : ''}`}
              onClick={() => onSelectTab(item.id)}
              title={item.label}
              aria-label={item.label}
              aria-current={active ? 'page' : undefined}
            >
              <Icon size={21} strokeWidth={active ? 2.2 : 1.85} />
              {item.badge && (
                <span className="nav-badge tabular-nums">
                  {item.badge > 99 ? '99+' : item.badge}
                </span>
              )}
              {item.dot && !item.badge && <span className="nav-dot" />}
            </button>
          )
        })}

        <button
          id="rail-starred-btn"
          className="nav-rail-btn"
          onClick={onOpenStarred}
          title={`Starred messages (${starredCount})`}
          aria-label="Starred messages"
        >
          <Star size={20} strokeWidth={1.85} />
        </button>

        <button
          id="rail-ai-btn"
          className={`nav-rail-btn ai-rail-btn ${aiOpen ? 'active' : ''}`}
          onClick={onOpenAi}
          title="Apex AI assistant"
          aria-label="Apex AI assistant"
        >
          <Sparkles size={20} strokeWidth={aiOpen ? 2.2 : 1.9} />
        </button>
      </div>

      <div className="nav-rail-bottom">
        <button
          id="rail-theme-btn"
          className="nav-rail-btn"
          onClick={onToggleTheme}
          title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          {theme === 'dark' ? <Sun size={20} strokeWidth={1.9} /> : <Moon size={20} strokeWidth={1.9} />}
        </button>

        <button
          id="rail-settings-btn"
          className={`nav-rail-btn ${activeTab === 'settings' ? 'active' : ''}`}
          onClick={() => onSelectTab('settings')}
          title="Settings"
          aria-label="Settings"
          aria-current={activeTab === 'settings' ? 'page' : undefined}
        >
          <Settings size={21} strokeWidth={activeTab === 'settings' ? 2.2 : 1.85} />
        </button>

        <button
          id="rail-profile-btn"
          className={`nav-rail-profile ${activeTab === 'profile' ? 'active' : ''}`}
          onClick={() => onSelectTab('profile')}
          title={profile.name}
          aria-label="Open profile"
        >
          <Avatar
            name={profile.name}
            src={profile.avatarUrl}
            color={profile.avatarColor}
            size={32}
          />
        </button>
      </div>
    </nav>
  )
}
