import { useEffect, useState } from 'react'
import { NavLink } from 'react-router-dom'
import { getUser } from '../../auth/authStore'
import UserMenu from '../UserMenu'
import {
  IconLayoutGrid,
  IconList,
  IconFileChart,
  IconChartBar,
  IconUsers,
  IconMapPin,
  IconAdjustmentsHorizontal,
  IconFileDescription,
  IconX,
} from '@tabler/icons-react'

const iconProps = {
  size: 20,
  strokeWidth: 1.8,
  'aria-hidden': true,
}

export default function Sidebar({ variant = 'desktop', onClose, onOpenProfile, onOpenChangePassword }) {
  const user = getUser()
  const isSupervisor = user?.role === 'supervisor'
  const [avatar, setAvatar] = useState(user?.avatar || '')

  const operations = isSupervisor
    ? [
        { name: 'Command Center', path: '/supervisor-dashboard', icon: IconLayoutGrid },
        { name: 'Assignments', path: '/assignments', icon: IconList },
      ]
    : [
        { name: 'Command Center', path: '/dashboard', icon: IconLayoutGrid },
        { name: 'Assignments', path: '/assignments', icon: IconList },
      ]

  const evidence = [
    { name: 'Patrol Logs', path: '/patrols', icon: IconList },
    { name: 'Reports', path: '/reports', icon: IconFileChart },
    { name: 'Analytics', path: '/analytics', icon: IconChartBar },
  ]

  const setup = [
    { name: isSupervisor ? 'Guards' : 'Staff', path: '/guards', icon: IconUsers },
    { name: 'Checkpoints', path: '/checkpoints', icon: IconMapPin },
    // Settings and Activity Log hidden for supervisors — admin and super-admin only
    ...(!isSupervisor ? [
      { name: 'Activity Log', path: '/activity-log', icon: IconFileDescription },
      { name: 'Settings', path: '/settings', icon: IconAdjustmentsHorizontal }
    ] : []),
  ]

  const groups = [
    { label: 'Operations', items: operations },
    { label: 'Evidence', items: evidence },
    { label: 'Setup', items: setup },
  ]

  // Listen for profile updates
  useEffect(() => {
    function handleProfileUpdate() {
      const updatedUser = getUser()
      setAvatar(updatedUser?.avatar || '')
    }

    window.addEventListener('profile:updated', handleProfileUpdate)
    return () => window.removeEventListener('profile:updated', handleProfileUpdate)
  }, [])

  function handleNavItemClick() {
    if (typeof onClose === 'function') {
      onClose()
    }
  }

  return (
    <nav
      aria-label="Main"
      className={`
        ${variant === 'desktop' ? 'sidebar-desktop' : 'sidebar-mobile'}
        sidebar-nav
      `}
    >
      {/* Header */}
      <div className="sidebar-header">
        <div className="sidebar-logo-tile">
          <img src="/patrolscanimg.png" alt="" className="sidebar-logo-img" />
        </div>
        <div>
          <p className="sidebar-brand-name">PatrolScan</p>
          <p className="sidebar-brand-tagline">Operations</p>
        </div>
        {variant === 'mobile' && (
          <button
            type="button"
            onClick={onClose}
            className="sidebar-close"
            aria-label="Close menu"
            autoFocus
          >
            <IconX size={22} aria-hidden />
          </button>
        )}
      </div>

      {/* Nav sections */}
      <div className="sidebar-scroll">
        {groups.map(group => (
          <section key={group.label} className="sidebar-section">
            <h2 className="sidebar-section-heading">{group.label}</h2>
            <div className="sidebar-nav-list">
              {group.items.map(({ name, path, icon: Icon }) => (
                <NavLink
                  key={path}
                  to={path}
                  onClick={handleNavItemClick}
                  className={({ isActive }) =>
                    `sidebar-nav-item ${isActive ? 'is-active' : ''}`
                  }
                  aria-current={({ isActive }) => (isActive ? 'page' : undefined)}
                >
                  <Icon {...iconProps} />
                  <span>{name}</span>
                </NavLink>
              ))}
            </div>
          </section>
        ))}
      </div>

      {/* Footer */}
      <div className="sidebar-footer">
        <UserMenu 
          onOpenProfile={onOpenProfile}
          onOpenChangePassword={onOpenChangePassword}
        />
      </div>
    </nav>
  )
}
