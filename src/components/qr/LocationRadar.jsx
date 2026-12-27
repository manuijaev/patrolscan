import { useEffect, useState } from 'react'
import { prefersReducedMotion } from '../../utils/qrGeometry'
import { IconCheck, IconAlertCircle, IconX, IconLoader2 } from '@tabler/icons-react'

/**
 * GPS Location Capture Animation
 * Shows radar during search, then reveals lat/lng/accuracy sequentially
 */
export default function LocationRadar({ 
  captureState, 
  latitude, 
  longitude, 
  accuracy,
  error,
  onRetry,
  onUseAnyway,
  onClose
}) {
  const reduced = prefersReducedMotion()

  // Error states: show immediately without rows
  if (captureState === 'error' && error) {
    const isPermissionDenied = error.type === 'denied'
    const isNoReading = error.type === 'no-reading'
    
    return (
      <div className="flex flex-col items-center justify-center p-6">
        <div className="w-16 h-16 rounded-full bg-red-500/20 flex items-center justify-center mb-4">
          {isPermissionDenied ? (
            <IconX size={32} className="text-red-500" />
          ) : (
            <IconAlertCircle size={32} className="text-red-500" />
          )}
        </div>
        
        <h2 className="text-lg font-semibold mb-2 text-white">
          {isPermissionDenied ? 'Permission denied' : 'No location found'}
        </h2>
        
        <p className="text-sm text-zinc-300 text-center mb-6 max-w-sm">
          {error.message}
        </p>
        
        <div className="flex gap-3 w-full">
          <button
            onClick={onRetry}
            className="flex-1 py-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold transition"
          >
            Retry
          </button>
          <button
            onClick={onClose}
            className="flex-1 py-2.5 rounded-lg border border-zinc-600 hover:bg-zinc-800 text-white font-semibold transition"
          >
            Cancel
          </button>
        </div>
      </div>
    )
  }

  // Searching state: show radar
  if (captureState === 'searching') {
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
            cx="150"
            cy="150"
            r="140"
            fill="#ef444422"
            stroke="#ef4444"
            strokeWidth="2"
          />

          {!reduced && (
            <g>
              <circle
                className="location-radar-ping"
                cx="150"
                cy="150"
                r="140"
                fill="none"
                stroke="#ef4444"
                strokeWidth="2"
              />

              <g className="location-radar-sweep">
                <path
                  d="M150 150V10A140 140 0 0 1 249 51Z"
                  fill="#ef4444"
                  opacity="0.16"
                />
                <path
                  d="M150 150L249 51"
                  stroke="#ef4444"
                  strokeWidth="2"
                />
              </g>
            </g>
          )}

          <circle cx="150" cy="150" r="16" fill="#ef4444" />
        </svg>

        <div className="text-center" aria-live="polite">
          <div className="text-lg font-medium text-white">Finding your location…</div>
          <div className="text-sm text-zinc-400 mt-1">This may take up to 15 seconds</div>
        </div>
      </div>
    )
  }

  // Revealing or Complete: show rows sequentially
  const isRevealing = captureState === 'revealing'
  const isComplete = captureState === 'complete'
  const isGood = accuracy != null && accuracy <= 10
  const isWeak = accuracy != null && accuracy > 10

  return (
    <div className="flex flex-col items-center justify-center p-6">
      <h2 className="text-lg font-semibold mb-6 text-white">Location captured</h2>

      {/* Sequential reveal rows */}
      <div className="w-full max-w-sm space-y-3 mb-6">
        {/* Latitude row */}
        <div className="flex items-center gap-3 p-3 rounded-lg bg-zinc-800/50">
          <div className="flex-shrink-0 w-5 h-5">
            {latitude != null ? (
              <IconCheck size={20} className="text-green-500" />
            ) : (
              <IconLoader2 size={20} className="text-zinc-500 animate-spin" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-xs text-zinc-400">Latitude</div>
            <div className="text-sm font-mono text-white">
              {latitude != null ? latitude.toFixed(6) : '—'}
            </div>
          </div>
        </div>

        {/* Longitude row */}
        <div className="flex items-center gap-3 p-3 rounded-lg bg-zinc-800/50">
          <div className="flex-shrink-0 w-5 h-5">
            {longitude != null ? (
              <IconCheck size={20} className="text-green-500" />
            ) : (
              <IconLoader2 size={20} className="text-zinc-500 animate-spin" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-xs text-zinc-400">Longitude</div>
            <div className="text-sm font-mono text-white">
              {longitude != null ? longitude.toFixed(6) : '—'}
            </div>
          </div>
        </div>

        {/* Accuracy row */}
        <div className="flex items-center gap-3 p-3 rounded-lg bg-zinc-800/50">
          <div className="flex-shrink-0 w-5 h-5">
            {accuracy != null ? (
              <IconCheck size={20} className={isGood ? 'text-green-500' : 'text-yellow-500'} />
            ) : (
              <IconLoader2 size={20} className="text-zinc-500 animate-spin" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-xs text-zinc-400">Accuracy</div>
            <div className={`text-sm font-mono ${isGood ? 'text-green-400' : isWeak ? 'text-yellow-400' : 'text-white'}`}>
              {accuracy != null ? `±${Math.round(accuracy)} m` : '—'}
            </div>
          </div>
        </div>
      </div>

      {/* Complete state: show result and actions */}
      {isComplete && (
        <div className="w-full max-w-sm">
          {isGood && (
            <div className="text-center mb-4">
              <div className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-green-500/20 text-green-400 text-sm font-medium">
                <IconCheck size={16} />
                Location captured
              </div>
            </div>
          )}
          
          {isWeak && (
            <>
              <div className="text-center mb-4">
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-yellow-500/20 text-yellow-400 text-sm font-medium">
                  <IconAlertCircle size={16} />
                  Weak GPS signal
                </div>
              </div>
              
              <div className="flex gap-3">
                <button
                  onClick={onUseAnyway}
                  className="flex-1 py-2.5 rounded-lg bg-yellow-600 hover:bg-yellow-700 text-white font-semibold transition"
                >
                  Use anyway
                </button>
                <button
                  onClick={onRetry}
                  className="flex-1 py-2.5 rounded-lg border border-zinc-600 hover:bg-zinc-800 text-white font-semibold transition"
                >
                  Retry
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
