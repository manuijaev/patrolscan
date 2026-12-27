import { useEffect, useRef } from 'react'

/**
 * QR Scanner overlay with corner brackets and sweeping line
 */
export default function QRScannerCanvas({ videoRef, scannerSize = 250, isScanning }) {
  const overlayRef = useRef(null)
  const sweepRef = useRef(null)

  useEffect(() => {
    if (!isScanning || !sweepRef.current) return

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (prefersReducedMotion) return

    // Animate sweep line
    sweepRef.current.style.animation = 'qr-sweep 2s ease-in-out infinite'

    return () => {
      if (sweepRef.current) {
        sweepRef.current.style.animation = 'none'
      }
    }
  }, [isScanning])

  const bracketSize = 20
  const bracketThickness = 3

  return (
    <div className="relative w-full h-full overflow-hidden rounded-2xl bg-black">
      {/* Video element */}
      <video
        ref={videoRef}
        className="absolute inset-0 w-full h-full object-cover"
        playsInline
        muted
      />

      {/* Overlay */}
      <div 
        ref={overlayRef}
        className="absolute inset-0 flex items-center justify-center"
      >
        {/* Darkened edges */}
        <div className="absolute inset-0 bg-black/40" />

        {/* Scan area */}
        <div 
          className="relative bg-transparent border-2 border-white/20"
          style={{ 
            width: scannerSize, 
            height: scannerSize,
            boxShadow: '0 0 0 9999px rgba(0,0,0,0.5)'
          }}
        >
          {/* Corner brackets - Top Left */}
          <div 
            className="absolute"
            style={{
              top: -bracketThickness/2,
              left: -bracketThickness/2,
              width: bracketSize,
              height: bracketSize,
              borderTop: `${bracketThickness}px solid #ff4d5a`,
              borderLeft: `${bracketThickness}px solid #ff4d5a`,
            }}
          />

          {/* Corner brackets - Top Right */}
          <div 
            className="absolute"
            style={{
              top: -bracketThickness/2,
              right: -bracketThickness/2,
              width: bracketSize,
              height: bracketSize,
              borderTop: `${bracketThickness}px solid #ff4d5a`,
              borderRight: `${bracketThickness}px solid #ff4d5a`,
            }}
          />

          {/* Corner brackets - Bottom Left */}
          <div 
            className="absolute"
            style={{
              bottom: -bracketThickness/2,
              left: -bracketThickness/2,
              width: bracketSize,
              height: bracketSize,
              borderBottom: `${bracketThickness}px solid #ff4d5a`,
              borderLeft: `${bracketThickness}px solid #ff4d5a`,
            }}
          />

          {/* Corner brackets - Bottom Right */}
          <div 
            className="absolute"
            style={{
              bottom: -bracketThickness/2,
              right: -bracketThickness/2,
              width: bracketSize,
              height: bracketSize,
              borderBottom: `${bracketThickness}px solid #ff4d5a`,
              borderRight: `${bracketThickness}px solid #ff4d5a`,
            }}
          />

          {/* Sweeping scan line */}
          {isScanning && (
            <div
              ref={sweepRef}
              className="absolute left-0 right-0 h-0.5 bg-gradient-to-r from-transparent via-red-500 to-transparent"
              style={{
                top: '0%',
                boxShadow: '0 0 10px rgba(239, 68, 68, 0.8)'
              }}
            />
          )}

          {/* Instructions */}
          <div className="absolute -bottom-16 left-1/2 -translate-x-1/2 whitespace-nowrap text-sm text-white/90 font-medium">
            {isScanning ? 'Position QR code in frame' : 'Initializing camera...'}
          </div>
        </div>
      </div>

      <style jsx>{`
        @keyframes qr-sweep {
          0%, 100% {
            top: 0%;
            opacity: 0;
          }
          10% {
            opacity: 1;
          }
          90% {
            opacity: 1;
          }
          50% {
            top: 100%;
          }
        }

        @media (prefers-reduced-motion: reduce) {
          * {
            animation: none !important;
          }
        }
      `}</style>
    </div>
  )
}
