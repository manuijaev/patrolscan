export function getStoredTheme() {
  try {
    return localStorage.getItem('theme')
  } catch {
    return null
  }
}

export function isDarkTheme() {
  const stored = getStoredTheme()
  if (stored === 'dark') return true
  if (stored === 'light') return false
  return false
}

export function applyTheme(dark = isDarkTheme()) {
  document.documentElement.classList.toggle('dark', dark)
  document.documentElement.classList.toggle('light', !dark)
  return dark
}

export function persistTheme(dark) {
  try {
    localStorage.setItem('theme', dark ? 'dark' : 'light')
  } catch {
    // Ignore storage failures and keep the in-memory theme.
  }
  return applyTheme(dark)
}
