import { useEffect, useState } from 'react'
import { useLocation, useOutlet } from 'react-router-dom'
import Sidebar from './Sidebar'
import Topbar from './Topbar'
import MyProfilePanel from '../MyProfilePanel'
import ChangePasswordPanel from '../ChangePasswordPanel'
import { syncOfflineScans } from '../../offline/snyc'
import { applyTheme } from '../../utils/theme'

export default function Layout() {
  const location = useLocation()
  const outlet = useOutlet()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [profilePanelOpen, setProfilePanelOpen] = useState(false)
  const [passwordPanelOpen, setPasswordPanelOpen] = useState(false)
  const [displayedPath, setDisplayedPath] = useState(
    `${location.pathname}${location.search}`
  )
  const [displayedOutlet, setDisplayedOutlet] = useState(outlet)
  const [routeStage, setRouteStage] = useState('route-stage-enter')

  useEffect(() => {
    applyTheme()
  }, [])

  useEffect(() => {
    const onOnline = () => {
      syncOfflineScans()
    }

    window.addEventListener('online', onOnline)
    return () => window.removeEventListener('online', onOnline)
  }, [])

  useEffect(() => {
    const nextPath = `${location.pathname}${location.search}`
    if (nextPath === displayedPath) return

    setRouteStage('route-stage-exit')

    const swapTimer = setTimeout(() => {
      setDisplayedPath(nextPath)
      setDisplayedOutlet(outlet)
      setRouteStage('route-stage-enter')
    }, 120)

    return () => clearTimeout(swapTimer)
  }, [location.pathname, location.search, displayedPath, outlet])

  useEffect(() => {
    if (routeStage !== 'route-stage-enter') return
    const idleTimer = setTimeout(() => setRouteStage('route-stage-idle'), 180)
    return () => clearTimeout(idleTimer)
  }, [routeStage])

  useEffect(() => {
    setSidebarOpen(false)
  }, [location.pathname, location.search])

  return (
    <div className="min-h-screen w-full overflow-hidden bg-[color:var(--bg)] text-[color:var(--text)]">
      <div className="flex min-h-screen">
        <Sidebar 
          onOpenProfile={() => setProfilePanelOpen(true)}
          onOpenChangePassword={() => setPasswordPanelOpen(true)}
        />

        {sidebarOpen && (
          <div className="fixed inset-0 z-50 flex md:hidden">
            <button
              type="button"
              className="flex-1 bg-black/50"
              onClick={() => setSidebarOpen(false)}
              aria-label="Close navigation"
            />
            <Sidebar
              variant="mobile"
              onClose={() => setSidebarOpen(false)}
              onOpenProfile={() => {
                setSidebarOpen(false)
                setProfilePanelOpen(true)
              }}
              onOpenChangePassword={() => {
                setSidebarOpen(false)
                setPasswordPanelOpen(true)
              }}
            />
          </div>
        )}

        <div className="flex flex-col flex-1 min-w-0 overflow-hidden relative">
          <Topbar onToggleSidebar={() => setSidebarOpen(true)} />

          <main className="flex-1 overflow-y-auto relative z-0">
            <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-5 lg:py-6">
              <div className={`route-transition-shell ${routeStage}`}>
                {displayedOutlet}
              </div>
            </div>
          </main>
        </div>
      </div>

      {/* Profile Panels */}
      <MyProfilePanel 
        isOpen={profilePanelOpen}
        onClose={() => setProfilePanelOpen(false)}
      />
      <ChangePasswordPanel 
        isOpen={passwordPanelOpen}
        onClose={() => setPasswordPanelOpen(false)}
      />
    </div>
  )
}
