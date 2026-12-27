import { IconMenu2 } from '@tabler/icons-react'

export default function GuardHeader({ user, isOnline, hasGPS, onMenuClick, refreshing }) {
  function getInitials(name) {
    if (!name) return 'G'
    return name
      .split(' ')
      .map(n => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2)
  }

  return (
    <header className="bg-zinc-900 border-b border-zinc-800 p-4 sticky top-0 z-30">
      <div className="flex items-center justify-between max-w-md mx-auto">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-white font-bold text-lg flex-shrink-0">
            {getInitials(user?.name)}
          </div>
          <div>
            <h1 className="text-base font-semibold">{user?.name || 'Guard'}</h1>
            <div className="flex items-center gap-2 text-sm text-zinc-400">
              <div className={`w-2 h-2 rounded-full ${isOnline ? 'bg-green-500' : 'bg-orange-500'}`}></div>
              <span>
                {isOnline ? 'Online' : 'Offline'}
                {' · '}
                GPS {hasGPS ? 'ready' : 'waiting'}
              </span>
              {refreshing && <span className="text-xs">...</span>}
            </div>
          </div>
        </div>

        <button
          onClick={onMenuClick}
          className="p-2 rounded-lg hover:bg-zinc-800 transition-colors"
          title="Menu"
        >
          <IconMenu2 size={24} />
        </button>
      </div>
    </header>
  )
}
