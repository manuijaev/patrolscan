import { useEffect, useRef, useState } from 'react'
import { prefersReducedMotion } from '../../utils/qrGeometry'

const STAGES = [
  { accuracy: 140, status: 'Finding satellites…', delay: 0 },
  { accuracy: 110, status: 'Getting closer…', delay: 900 },
  { accuracy: 78, status: 'Improving accuracy…', delay: 1800 },
  { accuracy: 52, status: 'Hold still…', delay: 2700 },
  { accuracy: 34, status: 'Location locked', delay: 3600 }
]

/**
 * GPS Location Capture Animation
 * Shows radar circles, accuracy indicator, and progress states
 */
export default function LocationRadar({ accuracy, isCapturing, onComplete }) {
  const [displayAccuracy, setDisplayAccuracy] = useState(140)
  const [status, setStatus] = useState('Finding satellites…')
  const [locked, setLocked] = useState(false)
  const onCompleteRef = useRef(onComplete)
  const startedRef = useRef(false)

  onCompleteRef.current = onComplete

  useEffect(() => {
    if (!isCapturing) {
      if (startedRef.current) {
        setDisplayAccuracy(34)
        setStatus('Location locked')
        setLocked(true)
      }
      return undefined
    }

    startedRef.current = true
    setLocked(false)
    setDisplayAccuracy(140)
    setStatus('Finding satellites…')

    const reduced = prefersReducedMotion()
    const timers = STAGES.map((stage, index) =>
      setTimeout(() => {
        setDisplayAccuracy(stage.accuracy)
        setStatus(stage.status)

        if (index === STAGES.length - 1) {
          setLocked(true)
          setTimeout(() => onCompleteRef.current?.(), reduced ? 80 : 500)
        }
      }, reduced ? Math.min(stage.delay, 80 * index) : stage.delay)
    )

    return () => timers.forEach(clearTimeout)
  }, [isCapturing])

  const shownAccuracy = locked
    ? (accuracy && accuracy < 34 ? accuracy : 34)
    : displayAccuracy
  const color = locked ? '#f5f5f5' : '#c1121f'
  const reduced = prefersReducedMotion()

  return (
    <div className="flex flex-col items-center justify-center p-6">
      <h2 className="text-lg font-semibold mb-4 text-white">Capture location</h2>

      <svg
        viewBox="0 0 300 300"
        className="w-full max-w-[300px] mb-4"
        aria-hidden="true"
      >
        <g fill="none" stroke="#5c5c5c" opacity="0.45">
          <circle cx="150" cy="150" r="140" />
          <circle cx="150" cy="150" r="95" />
          <circle cx="150" cy="150" r="50" />
          <path d="M150 10V290M10 150H290" />
        </g>

        <circle
          className="location-radar-accuracy"
          cx="150"
          cy="150"
          r={shownAccuracy}
          fill={`${color}22`}
          stroke={color}
          strokeWidth="2"
          style={{ r: `${shownAccuracy}px` }}
        />

        {isCapturing && !locked && !reduced && (
          <g>
            <circle
              className="location-radar-ping"
              cx="150"
              cy="150"
              r="140"
              fill="none"
              stroke="#c1121f"
              strokeWidth="2"
            />

            <g className="location-radar-sweep">
              <path
                d="M150 150V10A140 140 0 0 1 249 51Z"
                fill="#c1121f"
                opacity="0.16"
              />
              <path
                d="M150 150L249 51"
                stroke="#c1121f"
                strokeWidth="2"
              />
            </g>
          </g>
        )}

        <circle
          cx="150"
          cy="150"
          r="16"
          fill={color}
        />

        {locked && (
          <path
            className="location-radar-check"
            d="M141 150l6 7 12-14"
            fill="none"
            stroke="#fff"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </svg>

      <div className="text-center" aria-live="polite">
        <div className="text-2xl font-semibold text-white mb-1">
          {locked || shownAccuracy <= 100 ? `±${Math.round(shownAccuracy)} m` : '—'}
        </div>
        <div className="text-sm text-zinc-300">
          {locked ? 'Location locked' : status}
        </div>
      </div>
    </div>
  )
}
