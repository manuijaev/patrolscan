import { useState, useEffect } from 'react'
import { toast } from 'react-hot-toast'
import api from '../api/axios'
import { getUser, saveAuth, getToken } from '../auth/authStore'
import { IconX, IconCamera } from '@tabler/icons-react'

export default function MyProfilePanel({ isOpen, onClose }) {
  const currentUser = getUser()
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [avatar, setAvatar] = useState('')
  const [previewAvatar, setPreviewAvatar] = useState('')

  useEffect(() => {
    if (isOpen && currentUser) {
      loadProfile()
    }
  }, [isOpen])

  async function loadProfile() {
    setLoading(true)
    try {
      const res = await api.get('/profile/me')
      setName(res.data.name || '')
      setPhone(res.data.phone || '')
      setAvatar(res.data.avatar || '')
      setPreviewAvatar(res.data.avatar || '')
    } catch (err) {
      toast.error('Failed to load profile')
    } finally {
      setLoading(false)
    }
  }

  async function handleSave() {
    if (!name.trim()) {
      toast.error('Name is required')
      return
    }

    setSaving(true)
    try {
      const res = await api.put('/profile/me', {
        name: name.trim(),
        phone: phone.trim() || null,
        avatar: avatar || null
      })

      // Update authStore with new user data
      const updatedUser = { ...currentUser, ...res.data }
      saveAuth(getToken(), updatedUser, true)

      toast.success('Profile updated successfully')
      onClose()
      
      // Trigger page refresh to update sidebar
      window.dispatchEvent(new Event('profile:updated'))
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update profile')
    } finally {
      setSaving(false)
    }
  }

  function handleAvatarChange(e) {
    const file = e.target.files?.[0]
    if (!file) return

    // Validate file type
    if (!file.type.startsWith('image/')) {
      toast.error('Please select an image file')
      return
    }

    // Validate file size (2MB)
    if (file.size > 2 * 1024 * 1024) {
      toast.error('Image must be less than 2MB')
      return
    }

    // Convert to base64
    const reader = new FileReader()
    reader.onloadend = () => {
      const base64 = reader.result
      setAvatar(base64)
      setPreviewAvatar(base64)
    }
    reader.readAsDataURL(file)
  }

  function handleRemoveAvatar() {
    setAvatar('')
    setPreviewAvatar('')
  }

  if (!isOpen) return null

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/50 z-40"
        onClick={onClose}
      />

      {/* Panel */}
      <div className="fixed inset-y-0 right-0 w-full max-w-md bg-[color:var(--panel)] border-l border-[color:var(--border)] z-50 flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[color:var(--border)]">
          <h2 className="text-lg font-semibold text-[color:var(--text)]">My Profile</h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-[color:var(--bg-muted)] rounded transition-colors"
            aria-label="Close"
          >
            <IconX size={20} />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {loading ? (
            <div className="text-center py-8 text-[color:var(--text-muted)]">
              Loading...
            </div>
          ) : (
            <>
              {/* Avatar */}
              <div className="flex flex-col items-center gap-4">
                <div className="relative">
                  {previewAvatar ? (
                    <img
                      src={previewAvatar}
                      alt="Profile"
                      className="w-24 h-24 rounded-full object-cover border-2 border-[color:var(--border)]"
                    />
                  ) : (
                    <div className="w-24 h-24 rounded-full bg-[color:var(--bg-muted)] flex items-center justify-center text-2xl font-semibold text-[color:var(--text)]">
                      {currentUser?.name
                        ? currentUser.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)
                        : currentUser?.email?.slice(0, 2).toUpperCase() || '??'}
                    </div>
                  )}
                  <label className="absolute bottom-0 right-0 p-2 bg-[color:var(--accent)] text-white rounded-full cursor-pointer hover:bg-[color:var(--accent-strong)] transition-colors">
                    <IconCamera size={16} />
                    <input
                      type="file"
                      accept="image/jpeg,image/jpg,image/png"
                      onChange={handleAvatarChange}
                      className="hidden"
                    />
                  </label>
                </div>
                {previewAvatar && (
                  <button
                    onClick={handleRemoveAvatar}
                    className="text-xs text-[color:var(--danger)] hover:text-[color:var(--danger)] font-medium"
                  >
                    Remove photo
                  </button>
                )}
                <p className="text-xs text-[color:var(--text-muted)] text-center">
                  JPG or PNG, max 2MB
                </p>
              </div>

              {/* Full Name */}
              <div className="space-y-2">
                <label className="text-sm font-medium text-[color:var(--text)]">
                  Full Name <span className="text-[color:var(--danger)]">*</span>
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  className="ui-input"
                  placeholder="Your full name"
                  required
                />
              </div>

              {/* Phone */}
              <div className="space-y-2">
                <label className="text-sm font-medium text-[color:var(--text)]">
                  Phone
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={e => setPhone(e.target.value)}
                  className="ui-input"
                  placeholder="+1 (555) 000-0000"
                />
              </div>

              {/* Email (Read-only) */}
              <div className="space-y-2">
                <label className="text-sm font-medium text-[color:var(--text-muted)]">
                  Email
                </label>
                <input
                  type="email"
                  value={currentUser?.email || ''}
                  className="ui-input opacity-60 cursor-not-allowed"
                  disabled
                />
                <p className="text-xs text-[color:var(--text-muted)]">
                  Contact an administrator to change your email
                </p>
              </div>

              {/* Role (Read-only) */}
              <div className="space-y-2">
                <label className="text-sm font-medium text-[color:var(--text-muted)]">
                  Role
                </label>
                <input
                  type="text"
                  value={
                    currentUser?.role === 'super-admin'
                      ? 'Super Admin'
                      : currentUser?.role === 'admin'
                      ? 'Admin'
                      : currentUser?.role === 'supervisor'
                      ? 'Supervisor'
                      : 'User'
                  }
                  className="ui-input opacity-60 cursor-not-allowed"
                  disabled
                />
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex gap-3 px-6 py-4 border-t border-[color:var(--border)]">
          <button
            onClick={onClose}
            className="ui-btn ui-btn-secondary flex-1"
            disabled={saving}
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            className="ui-btn ui-btn-primary flex-1"
            disabled={saving || loading || !name.trim()}
          >
            {saving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </div>
    </>
  )
}
