import { useState, useRef, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { getUser, logout } from '../auth/authStore'
import { IconChevronUp, IconUser, IconKey, IconLogout } from '@tabler/icons-react'

export default function UserMenu({ onOpenProfile, onOpenChangePassword }) {
  const [isOpen, setIsOpen] = useState(false)
  const menuRef = useRef(null)
  const buttonRef = useRef(null)
  const navigate = useNavigate()
  const user = getUser()
  const [avatar, setAvatar] = useState(user?.avatar || '')

  const userName = user?.name || user?.email?.split('@')[0] || 'User'
  const userInitials = user?.name
    ? user.name
        .split(' ')
        .map(part => part[0])
        .join('')
        .toUpperCase()
        .slice(0, 2)
    : user?.email
    ? user.email.slice(0, 2).toUpperCase()
    : '??'

  const userRoleLabel =
    user?.role === 'super-admin'
      ? 'Super Admin'
      : user?.role === 'supervisor'
      ? 'Supervisor'
      : user?.role === 'admin'
      ? 'Admin'
      : 'User'

  // Listen for profile updates
  useEffect(() => {
    function handleProfileUpdate() {
      const updatedUser = getUser()
      setAvatar(updatedUser?.avatar || '')
    }

    window.addEventListener('profile:updated', handleProfileUpdate)
    return () => window.removeEventListener('profile:updated', handleProfileUpdate)
  }, [])

  useEffect(() => {
    function handleClickOutside(event) {
      if (
        menuRef.current &&
        !menuRef.current.contains(event.target) &&
        buttonRef.current &&
        !buttonRef.current.contains(event.target)
      ) {
        setIsOpen(false)
      }
    }

    function handleEscape(event) {
      if (event.key === 'Escape') {
        setIsOpen(false)
        buttonRef.current?.focus()
      }
    }

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside)
      document.addEventListener('keydown', handleEscape)
      return () => {
        document.removeEventListener('mousedown', handleClickOutside)
        document.removeEventListener('keydown', handleEscape)
      }
    }
  }, [isOpen])

  function handleLogout() {
    logout()
    window.location.href = '/admin-login'
  }

  function handleMyProfile() {
    setIsOpen(false)
    if (onOpenProfile) onOpenProfile()
  }

  function handleChangePassword() {
    setIsOpen(false)
    if (onOpenChangePassword) onOpenChangePassword()
  }

  return (
    <div className="relative">
      {/* Menu Dropdown */}
      {isOpen && (
        <div
          ref={menuRef}
          className="absolute bottom-full left-0 right-0 mb-2 bg-[color:var(--panel)] border border-[color:var(--border)] rounded-lg shadow-lg overflow-hidden"
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-[color:var(--border)]">
            <p className="font-semibold text-sm text-[color:var(--text)]">{userName}</p>
            <p className="text-xs text-[color:var(--text-muted)] mt-0.5">{user?.email}</p>
            <span className="inline-block mt-1.5 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide bg-[color:var(--accent-soft)] text-[color:var(--accent)] rounded">
              {userRoleLabel}
            </span>
          </div>

          {/* Menu Items */}
          <div className="py-1">
            <button
              onClick={handleMyProfile}
              className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-[color:var(--text)] hover:bg-[color:var(--bg-muted)] transition-colors"
            >
              <IconUser size={18} />
              <span>My profile</span>
            </button>
            <button
              onClick={handleChangePassword}
              className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-[color:var(--text)] hover:bg-[color:var(--bg-muted)] transition-colors"
            >
              <IconKey size={18} />
              <span>Change password</span>
            </button>
          </div>

          {/* Divider + Logout */}
          <div className="border-t border-[color:var(--border)] py-1">
            <button
              onClick={handleLogout}
              className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-[color:var(--danger)] hover:bg-[color:var(--danger-soft)] transition-colors"
            >
              <IconLogout size={18} />
              <span>Log out</span>
            </button>
          </div>
        </div>
      )}

      {/* User Button */}
      <button
        ref={buttonRef}
        onClick={() => setIsOpen(!isOpen)}
        className="sidebar-nav-item"
        aria-expanded={isOpen}
        aria-haspopup="true"
      >
        {avatar ? (
          <img 
            src={avatar} 
            alt="" 
            className="sidebar-avatar object-cover"
            aria-hidden="true"
          />
        ) : (
          <div className="sidebar-avatar" aria-hidden="true">
            {userInitials}
          </div>
        )}
        <div className="sidebar-user-info">
          <p className="sidebar-user-name">{userName}</p>
          <p className="sidebar-user-role">{userRoleLabel}</p>
        </div>
        <IconChevronUp
          size={16}
          className={`ml-auto transition-transform ${isOpen ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>
    </div>
  )
}
