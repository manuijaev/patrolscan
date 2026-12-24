import { useEffect, useRef, useState } from 'react'

const SPLASH_KEY = 'patrolscan_splash_seen'
const PHONE_QUERY = '(max-width: 768px), (orientation: portrait)'

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function pickSplash() {
  const phone = window.matchMedia(PHONE_QUERY).matches
  return phone
    ? {
        video: '/splash/patrolscan-splash-phone.mp4',
        poster: '/splash/patrolscan-splash-phone.jpg',
      }
    : {
        video: '/splash/patrolscan-splash-desktop.mp4',
        poster: '/splash/patrolscan-splash-desktop.jpg',
      }
}

export function shouldShowSplash() {
  try {
    return sessionStorage.getItem(SPLASH_KEY) !== '1'
  } catch {
    return true
  }
}

export function markSplashSeen() {
  try {
    sessionStorage.setItem(SPLASH_KEY, '1')
  } catch {
    // Ignore storage failures and continue into the app.
  }
}

export default function AppSplash({ onDone }) {
  const videoRef = useRef(null)
  const doneRef = useRef(false)
  const [assets, setAssets] = useState(() => pickSplash())
  const [leaving, setLeaving] = useState(false)
  const reducedMotion = prefersReducedMotion()

  function complete(delay = 280) {
    if (doneRef.current) return
    doneRef.current = true
    setLeaving(true)
    window.setTimeout(() => {
      markSplashSeen()
      onDone()
    }, delay)
  }

  useEffect(() => {
    const media = window.matchMedia(PHONE_QUERY)
    const sync = () => setAssets(pickSplash())
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [])

  useEffect(() => {
    if (reducedMotion) {
      const timer = window.setTimeout(() => complete(180), 700)
      return () => window.clearTimeout(timer)
    }

    const video = videoRef.current
    const fallback = window.setTimeout(() => complete(), 3600)

    const play = async () => {
      if (!video) return
      try {
        video.muted = true
        await video.play()
      } catch {
        complete()
      }
    }

    play()

    return () => {
      window.clearTimeout(fallback)
    }
  }, [assets.video, reducedMotion])

  return (
    <div
      className={`app-splash ${leaving ? 'is-leaving' : ''}`}
      role="dialog"
      aria-label="PatrolScan splash"
      onClick={() => complete(180)}
    >
      {reducedMotion ? (
        <img src={assets.poster} alt="PatrolScan" className="app-splash-media" />
      ) : (
        <video
          ref={videoRef}
          className="app-splash-media"
          src={assets.video}
          poster={assets.poster}
          muted
          playsInline
          autoPlay
          preload="auto"
          onEnded={() => complete()}
          onError={() => complete()}
        />
      )}
    </div>
  )
}
