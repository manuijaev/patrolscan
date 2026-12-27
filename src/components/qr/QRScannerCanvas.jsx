import { useEffect, useRef, useState } from 'react'
import { mapVideoPointToStage } from '../../utils/qrGeometry'

function CornerBracket({ x, y, dx, dy }) {
  const length = 18
  return (
    <path
      d={`M ${x + dx * length} ${y} L ${x} ${y} L ${x} ${y + dy * length}`}
      fill="none"
      stroke="#c1121f"
      strokeWidth="3"
      strokeLinecap="square"
    />
  )
}

/**
 * QR Scanner overlay with corner brackets and sweeping line
 */
export default function QRScannerCanvas({
  videoRef,
  scannerSize = 250,
  isScanning,
  lockedCorners = null,
  videoSize = null
}) {
  const stageRef = useRef(null)
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 })

  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return undefined

    const updateSize = () => {
      setStageSize({
        width: stage.clientWidth,
        height: stage.clientHeight
      })
    }

    updateSize()
    const observer = new ResizeObserver(updateSize)
    observer.observe(stage)
    return () => observer.disconnect()
  }, [])

  const mappedCorners = lockedCorners && videoSize && stageSize.width
    ? lockedCorners.map(corner => mapVideoPointToStage(corner, videoSize, stageSize))
    : null

  return (
    <div ref={stageRef} className="relative w-full h-full overflow-hidden rounded-2xl bg-black">
      <video
        ref={videoRef}
        className="absolute inset-0 w-full h-full object-cover"
        playsInline
        muted
        autoPlay
      />

      <div className="absolute inset-0 flex items-center justify-center">
        <div className="absolute inset-0 bg-black/40" />

        {!mappedCorners && (
          <div
            className="relative bg-transparent border-2 border-white/20"
            style={{
              width: scannerSize,
              height: scannerSize,
              boxShadow: '0 0 0 9999px rgba(0,0,0,0.5)'
            }}
          >
            <div className="qr-bracket qr-bracket-tl" />
            <div className="qr-bracket qr-bracket-tr" />
            <div className="qr-bracket qr-bracket-bl" />
            <div className="qr-bracket qr-bracket-br" />

            {isScanning && <div className="qr-sweep-line" />}

            <div className="absolute -bottom-16 left-1/2 -translate-x-1/2 whitespace-nowrap text-sm text-white/90 font-medium">
              {isScanning ? 'Position QR code in frame' : 'Initializing camera...'}
            </div>
          </div>
        )}

        {mappedCorners && (
          <svg className="absolute inset-0 w-full h-full pointer-events-none" aria-hidden="true">
            <CornerBracket x={mappedCorners[0].x} y={mappedCorners[0].y} dx={1} dy={1} />
            <CornerBracket x={mappedCorners[1].x} y={mappedCorners[1].y} dx={-1} dy={1} />
            <CornerBracket x={mappedCorners[2].x} y={mappedCorners[2].y} dx={-1} dy={-1} />
            <CornerBracket x={mappedCorners[3].x} y={mappedCorners[3].y} dx={1} dy={-1} />
          </svg>
        )}
      </div>
    </div>
  )
}
