import { useEffect, useState } from 'react'

/**
 * GPS Location Capture Animation
 * Shows radar circles, accuracy indicator, and progress states
 */
export default function LocationRadar({ accuracy, isCapturing, onComplete }) {
  const [displayAccuracy, setDisplayAccuracy] = useState(140)
  const [status, setStatus] = useState('Stand at the checkpoint')

  useEffect(() => {
    if (!isCapturing) {
      setDisplayAccuracy(140)
      setStatus('Stand at the checkpoint')
      return
    }

    // Simulate progressive accuracy improvement
    const stages = [
      { accuracy: 140, status: 'Finding satellites…', delay: 0 },
      { accuracy: 110, status: 'Getting closer…', delay: 900 },
      { accuracy: 78, status: 'Improving accuracy…', delay: 1800 },
      { accuracy: 52, status: 'Hold still…', delay: 2700 },
      { accuracy: 34, status: 'Location locked', delay: 3600 }
    ]

    const timers = stages.map((stage, i) => 
      setTimeout(() => {
        setDisplayAccuracy(stage.accuracy)
        setStatus(stage.status)
        
        // Call completion on last stage
        if (i === stages.length - 1 && onComplete) {
          setTimeout(() => onComplete(), 500)
        }
      }, stage.delay)
    )

    return () => timers.forEach(clearTimeout)
  }, [isCapturing, onComplete])

  // Use real accuracy if provided and better than display
  const finalAccuracy = accuracy && accuracy < displayAccuracy ? accuracy : displayAccuracy
  const isDone = finalAccuracy <= 34
  const color = isDone ? '#1f9d68' : '#e11d2e'

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  return (
    <div className="flex flex-col items-center justify-center p-6">
      <h2 className="text-lg font-semibold mb-4 text-white">Capture location</h2>
      
      {/* Radar SVG */}
      <svg 
        viewBox="0 0 300 300" 
        className="w-full max-w-[300px] mb-4"
        aria-hidden="true"
      >
        {/* Grid circles */}
        <g fill="none" stroke="var(--grid, #333)" opacity="0.3">
          <circle cx="150" cy="150" r="140"/>
          <circle cx="150" cy="150" r="95"/>
          <circle cx="150" cy="150" r="50"/>
          <path d="M150 10V290M10 150H290"/>
        </g>

        {/* Accuracy circle */}
        <circle 
          cx="150" 
          cy="150" 
          r={finalAccuracy}
          fill={`${color}22`}
          stroke={color}
          strokeWidth="2"
          style={{
            transition: prefersReducedMotion ? 'none' : 'r 0.7s cubic-bezier(0.2, 0.8, 0.2, 1), stroke 0.4s, fill 0.4s'
          }}
        />

        {/* Scanning animation */}
        {isCapturing && !isDone && !prefersReducedMotion && (
          <g>
            {/* Ping wave */}
            <circle 
              cx="150" 
              cy="150" 
              r="140"
              fill="none"
              stroke="#ff4d5a"
              strokeWidth="2"
              opacity="0"
              style={{
                transformOrigin: '150px 150px',
                animation: 'radar-ping 1.8s ease-out infinite'
              }}
            />
            
            {/* Sweep line */}
            <g style={{
              transformOrigin: '150px 150px',
              animation: 'radar-spin 1.8s linear infinite'
            }}>
              <path 
                d="M150 150V10A140 140 0 0 1 249 51Z" 
                fill="#ff4d5a" 
                opacity="0.16"
              />
              <path 
                d="M150 150L249 51" 
                stroke="#ff4d5a" 
                strokeWidth="2"
              />
            </g>
          </g>
        )}

        {/* Center dot */}
        <circle 
          cx="150" 
          cy="150" 
          r="16"
          fill={color}
        />

        {/* Success checkmark */}
        {isDone && (
          <path 
            d="M141 150l6 7 12-14" 
            fill="none" 
            stroke="#fff" 
            strokeWidth="3.5" 
            strokeLinecap="round" 
            strokeLinejoin="round"
            strokeDasharray="60"
            style={{
              animation: prefersReducedMotion ? 'none' : 'radar-draw 0.5s ease-out'
            }}
          />
        )}
      </svg>

      {/* Status text */}
      <div className="text-center" aria-live="polite">
        <div className="text-2xl font-semibold text-white mb-1">
          {finalAccuracy > 100 ? '—' : `±${Math.round(finalAccuracy)} m`}
        </div>
        <div className="text-sm text-zinc-400">
          {status}
        </div>
      </div>

      <style jsx>{`
        @keyframes radar-spin {
          to { transform: rotate(360deg); }
        }
        
        @keyframes radar-ping {
          from { 
            transform: scale(0.2); 
            opacity: 0.8; 
          }
          to { 
            transform: scale(1); 
            opacity: 0; 
          }
        }
        
        @keyframes radar-draw {
          from { stroke-dashoffset: 60; }
        }
        
        @media (prefers-reduced-motion: reduce) {
          * {
            animation: none !important;
            transition: none !important;
          }
        }
      `}</style>
    </div>
  )
}
