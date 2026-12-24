import { useEffect, useState } from 'react'
import { applyTheme, isDarkTheme, persistTheme } from '../../utils/theme'

export default function ThemeToggle() {
  const [dark, setDark] = useState(() => isDarkTheme())

  useEffect(() => {
    applyTheme(dark)
  }, [dark])

  return (
    <button
      type="button"
      onClick={() => {
        const next = !dark
        setDark(next)
        persistTheme(next)
      }}
      className="theme-toggle-pro px-2 text-[11px] font-semibold uppercase tracking-wide"
      data-theme={dark ? 'dark' : 'light'}
      aria-label="Toggle theme"
      aria-pressed={dark}
    >
      {dark ? 'Light' : 'Dark'}
    </button>
  )
}
