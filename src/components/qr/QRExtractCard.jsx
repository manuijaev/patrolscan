import { useEffect, useRef, useState } from 'react'
import { IconCheck, IconX, IconClock } from '@tabler/icons-react'
import { mapVideoPointToStage, prefersReducedMotion } from '../../utils/qrGeometry'

/**
 * Extracted QR code card with perspective transform and flip animation.
 * Shows checking state, then flips to the result.
 */
export default function QRExtractCard({
  corners,
  imageData,
  videoSize,
  result,
  resultMessage
}) {
  const stageRef = useRef(null)
  const cardRef = useRef(null)
  const innerRef = useRef(null)
  const cutCanvasRef = useRef(null)
  const extractDoneRef = useRef(false)
  const animatedKeyRef = useRef('')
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

  useEffect(() => {
    if (!corners || !imageData || !cutCanvasRef.current) return undefined

    const animationKey = corners.map(corner => `${corner.x},${corner.y}`).join('|')
    if (animatedKeyRef.current === animationKey) return undefined

    extractDoneRef.current = false
    const frame = requestAnimationFrame(() => {
      const stage = stageRef.current
      const measuredStage = {
        width: stage?.clientWidth || stageSize.width,
        height: stage?.clientHeight || stageSize.height
      }
      if (!measuredStage.width) return

      animatedKeyRef.current = animationKey
      extractQRCode(corners, imageData, cutCanvasRef.current)
      animateCard(corners, videoSize, measuredStage)
    })

    return () => cancelAnimationFrame(frame)
  }, [corners, imageData, videoSize, stageSize])

  useEffect(() => {
    if (!result || result === 'checking' || !innerRef.current) return undefined

    const reduced = prefersReducedMotion()
    const delay = extractDoneRef.current ? 80 : (reduced ? 1 : 820)
    const timer = setTimeout(() => {
      if (!innerRef.current) return
      innerRef.current.classList.add('is-flipped')
      if (result === 'success' && 'vibrate' in navigator) {
        navigator.vibrate(60)
      }
    }, delay)

    return () => clearTimeout(timer)
  }, [result])

  function extractQRCode(sourceCorners, sourceImage, canvas) {
    const ctx = canvas.getContext('2d')
    const size = 240
    canvas.width = size
    canvas.height = size

    const mapper = createPerspectiveMapper(sourceCorners)
    const output = ctx.createImageData(size, size)
    const srcData = sourceImage.data
    const srcWidth = sourceImage.width
    const srcHeight = sourceImage.height

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const [sampleX, sampleY] = mapper(x / (size - 1), y / (size - 1))
        const srcX = Math.min(srcWidth - 1, Math.max(0, Math.floor(sampleX)))
        const srcY = Math.min(srcHeight - 1, Math.max(0, Math.floor(sampleY)))
        const srcIdx = (srcY * srcWidth + srcX) * 4
        const dstIdx = (y * size + x) * 4

        output.data[dstIdx] = srcData[srcIdx]
        output.data[dstIdx + 1] = srcData[srcIdx + 1]
        output.data[dstIdx + 2] = srcData[srcIdx + 2]
        output.data[dstIdx + 3] = 255
      }
    }

    ctx.putImageData(output, 0, 0)
  }

  function createPerspectiveMapper(sourceCorners) {
    const [a, b, c, d] = sourceCorners
    const sx = a.x - b.x + c.x - d.x
    const sy = a.y - b.y + c.y - d.y
    const x1 = b.x - c.x
    const x2 = d.x - c.x
    const y1 = b.y - c.y
    const y2 = d.y - c.y
    const den = x1 * y2 - x2 * y1 || 1
    const p = (sx * y2 - x2 * sy) / den
    const q = (x1 * sy - sx * y1) / den

    return (u, v) => {
      const w = p * u + q * v + 1
      return [
        ((b.x - a.x + p * b.x) * u + (d.x - a.x + q * d.x) * v + a.x) / w,
        ((b.y - a.y + p * b.y) * u + (d.y - a.y + q * d.y) * v + a.y) / w
      ]
    }
  }

  function animateCard(sourceCorners, sourceVideoSize, currentStageSize) {
    if (!cardRef.current) return

    const mapped = sourceCorners.map(corner =>
      mapVideoPointToStage(corner, sourceVideoSize, currentStageSize)
    )
    const cx = (mapped[0].x + mapped[2].x) / 2 - currentStageSize.width / 2
    const cy = (mapped[0].y + mapped[2].y) / 2 - currentStageSize.height / 2
    const side = Math.hypot(mapped[1].x - mapped[0].x, mapped[1].y - mapped[0].y)
    const rotation = Math.atan2(mapped[1].y - mapped[0].y, mapped[1].x - mapped[0].x)
    const cardSize = Math.min(currentStageSize.width, currentStageSize.height) * 0.6
    const scale = Math.max(0.18, side / Math.max(cardSize, 1))

    const from = `translate3d(${cx}px, ${cy}px, 0) rotate(${rotation}rad) scale(${scale})`
    const mid = 'translate3d(0px, 0px, 0) rotate(0rad) scale(1)'
    const reduced = prefersReducedMotion()
    const duration = reduced ? 1 : 800

    cardRef.current.style.display = 'block'
    cardRef.current.style.transform = from

    const animation = cardRef.current.animate(
      [
        { transform: from },
        { transform: mid }
      ],
      {
        duration,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'forwards'
      }
    )

    animation.onfinish = () => {
      extractDoneRef.current = true
      if (cardRef.current) {
        cardRef.current.style.transform = mid
      }
    }
  }

  const getResultColor = () => {
    switch (result) {
      case 'success': return { bg: '#111111', text: '#ffffff', icon: IconCheck }
      case 'failed': return { bg: '#c1121f', text: '#ffffff', icon: IconX }
      case 'offline': return { bg: '#5c5c5c', text: '#ffffff', icon: IconClock }
      default: return { bg: '#111111', text: '#ffffff', icon: IconClock }
    }
  }

  const colors = getResultColor()
  const Icon = colors.icon
  const showChecking = result === 'checking'

  return (
    <div ref={stageRef} className="absolute inset-0 pointer-events-none" style={{ perspective: '900px' }}>
      <div
        ref={cardRef}
        className="qr-extract-card absolute left-[20%] top-[20%] w-[60%] h-[60%]"
        style={{
          display: 'none',
          willChange: 'transform'
        }}
      >
        <div ref={innerRef} className="qr-extract-inner">
          <div className="qr-extract-face qr-extract-front">
            <canvas
              ref={cutCanvasRef}
              width="240"
              height="240"
              className="w-full h-full"
            />
            {showChecking && (
              <div className="qr-extract-checking">
                <span className="ui-spinner ui-spinner-lg" />
                <span>Validating...</span>
              </div>
            )}
          </div>

          <div
            className="qr-extract-face qr-extract-back"
            style={{
              backgroundColor: colors.bg,
              color: colors.text
            }}
          >
            <Icon size={64} strokeWidth={2.5} className="mb-2" />
            <div className="text-base px-4 text-center">
              {result === 'success' && (resultMessage || 'Checkpoint captured')}
              {result === 'failed' && (resultMessage || 'Scan failed')}
              {result === 'offline' && (resultMessage || 'Saved offline')}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
