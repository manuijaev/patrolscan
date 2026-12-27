import { useEffect, useRef, useState } from 'react'
import { IconCheck, IconX, IconClock } from '@tabler/icons-react'

/**
 * Extracted QR code card with perspective transform and flip animation
 * Shows checking state then flips to result
 */
export default function QRExtractCard({ 
  corners, 
  imageData, 
  stageSize,
  result, // null | 'checking' | 'success' | 'failed' | 'offline'
  resultMessage 
}) {
  const cardRef = useRef(null)
  const cutCanvasRef = useRef(null)
  const [isVisible, setIsVisible] = useState(false)

  useEffect(() => {
    if (!corners || !imageData || !cutCanvasRef.current) return

    // Extract and straighten the QR code
    extractQRCode(corners, imageData, cutCanvasRef.current)

    // Start animation
    setIsVisible(true)
    animateCard(corners, stageSize)
  }, [corners, imageData, stageSize])

  useEffect(() => {
    if (result && result !== 'checking' && cardRef.current) {
      // Trigger flip animation after a brief delay
      setTimeout(() => {
        if (cardRef.current) {
          cardRef.current.style.transform = 'translate(0px, 0px) rotate(0rad) scale(1) rotateY(180deg)'
        }
        
        // Vibrate on success
        if (result === 'success' && 'vibrate' in navigator) {
          navigator.vibrate(60)
        }
      }, 300)
    }
  }, [result])

  function extractQRCode(corners, imageData, canvas) {
    const ctx = canvas.getContext('2d')
    const size = 240
    canvas.width = size
    canvas.height = size

    // Create mapper for perspective transform
    const mapper = createPerspectiveMapper(corners)
    
    // Extract pixels
    const output = ctx.createImageData(size, size)
    const srcData = imageData.data
    const srcWidth = imageData.width

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const [X, Y] = mapper(x / (size - 1), y / (size - 1))
        const srcX = Math.min(srcWidth - 1, Math.max(0, Math.floor(X)))
        const srcY = Math.min(imageData.height - 1, Math.max(0, Math.floor(Y)))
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

  function createPerspectiveMapper(corners) {
    const [a, b, c, d] = corners
    const sx = a.x - b.x + c.x - d.x
    const sy = a.y - b.y + c.y - d.y
    const x1 = b.x - c.x
    const x2 = d.x - c.x
    const y1 = b.y - c.y
    const y2 = d.y - c.y
    const den = x1 * y2 - x2 * y1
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

  function animateCard(corners, stageSize) {
    if (!cardRef.current) return

    // Calculate source position and rotation
    const cx = (corners[0].x + corners[2].x) / 2 - stageSize.width / 2
    const cy = (corners[0].y + corners[2].y) / 2 - stageSize.height / 2
    const side = Math.hypot(corners[1].x - corners[0].x, corners[1].y - corners[0].y)
    const rotation = Math.atan2(corners[1].y - corners[0].y, corners[1].x - corners[0].x)
    const scale = side / 288 // 288 = card size with padding

    // Start from code location
    const from = `translate(${cx}px, ${cy}px) rotate(${rotation}rad) scale(${scale}) rotateY(0deg)`
    // Move to center
    const mid = 'translate(0px, 0px) rotate(0rad) scale(1) rotateY(0deg)'

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const duration = prefersReducedMotion ? 1 : 1200

    cardRef.current.style.display = 'block'
    cardRef.current.style.transform = from

    // Animate to center
    const animation = cardRef.current.animate([
      { transform: from },
      { transform: mid, offset: 0.5 },
      { transform: mid }
    ], {
      duration,
      easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
      fill: 'forwards'
    })

    animation.onfinish = () => {
      if (cardRef.current) {
        cardRef.current.style.transform = mid
      }
    }
  }

  const getResultColor = () => {
    switch (result) {
      case 'success': return { bg: '#3ecf8e', text: '#06291b', icon: IconCheck }
      case 'failed': return { bg: '#ef4444', text: '#fff', icon: IconX }
      case 'offline': return { bg: '#f59e0b', text: '#fff', icon: IconClock }
      default: return { bg: '#3b82f6', text: '#fff', icon: IconClock }
    }
  }

  const colors = getResultColor()
  const Icon = colors.icon

  return (
    <div
      ref={cardRef}
      className="absolute left-[20%] top-[20%] w-[60%] h-[60%]"
      style={{
        transformStyle: 'preserve-3d',
        display: 'none',
        willChange: 'transform'
      }}
    >
      {/* Front: Extracted QR code */}
      <div 
        className="absolute inset-0 w-full h-full rounded-2xl overflow-hidden border-6 border-white bg-white"
        style={{ backfaceVisibility: 'hidden' }}
      >
        <canvas 
          ref={cutCanvasRef}
          width="240"
          height="240"
          className="w-full h-full"
        />
      </div>

      {/* Back: Result */}
      <div
        className="absolute inset-0 w-full h-full rounded-2xl flex flex-col items-center justify-center font-bold text-xl"
        style={{
          backfaceVisibility: 'hidden',
          transform: 'rotateY(180deg)',
          backgroundColor: colors.bg,
          color: colors.text
        }}
      >
        <Icon size={64} strokeWidth={2.5} className="mb-2" />
        <div className="text-base px-4 text-center">
          {result === 'checking' && 'Validating...'}
          {result === 'success' && (resultMessage || 'Checkpoint captured')}
          {result === 'failed' && (resultMessage || 'Scan failed')}
          {result === 'offline' && (resultMessage || 'Saved offline')}
        </div>
      </div>
    </div>
  )
}
