import { useRef, useCallback, useEffect } from 'react'
import jsQR from 'jsqr'

const DETECT_MAX_WIDTH = 640

/**
 * Custom hook for QR code scanning using jsQR.
 * Returns corner coordinates in the original video pixel space.
 */
export function useQRScanner({ onDetected, isActive }) {
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const streamRef = useRef(null)
  const animationFrameRef = useRef(null)
  const isProcessingRef = useRef(false)
  const isActiveRef = useRef(isActive)
  const onDetectedRef = useRef(onDetected)

  isActiveRef.current = isActive
  onDetectedRef.current = onDetected

  const stopLoop = useCallback(() => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current)
      animationFrameRef.current = null
    }
  }, [])

  const attachStream = useCallback(async () => {
    const video = videoRef.current
    const stream = streamRef.current
    if (!video || !stream) return false

    if (video.srcObject !== stream) {
      video.srcObject = stream
    }

    video.setAttribute('playsinline', 'true')
    video.setAttribute('webkit-playsinline', 'true')
    video.muted = true
    video.playsInline = true

    try {
      await video.play()
    } catch (error) {
      console.error('Video play error:', error)
    }

    return true
  }, [])

  const stopCamera = useCallback(() => {
    stopLoop()

    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop())
      streamRef.current = null
    }

    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
  }, [stopLoop])

  const startCamera = useCallback(async () => {
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        return { success: false, error: 'no-camera' }
      }

      if (!streamRef.current) {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 }
          }
        })
        streamRef.current = stream
      }

      await attachStream()
      return { success: true }
    } catch (error) {
      console.error('Camera error:', error)

      if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
        return { success: false, error: 'permission-denied' }
      }

      return { success: false, error: 'no-camera' }
    }
  }, [attachStream])

  const scanFrame = useCallback(() => {
    animationFrameRef.current = null

    if (!isActiveRef.current || isProcessingRef.current) {
      return
    }

    const video = videoRef.current
    const canvas = canvasRef.current

    if (!video || !canvas || video.readyState < video.HAVE_ENOUGH_DATA || !video.videoWidth) {
      animationFrameRef.current = requestAnimationFrame(scanFrame)
      return
    }

    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    const scale = Math.min(1, DETECT_MAX_WIDTH / video.videoWidth)
    const width = Math.max(1, Math.round(video.videoWidth * scale))
    const height = Math.max(1, Math.round(video.videoHeight * scale))

    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }

    ctx.drawImage(video, 0, 0, width, height)
    const imageData = ctx.getImageData(0, 0, width, height)
    const code = jsQR(imageData.data, width, height, {
      inversionAttempts: 'attemptBoth'
    })

    if (code?.location) {
      isProcessingRef.current = true

      const inverseScale = 1 / scale
      const corners = [
        code.location.topLeftCorner,
        code.location.topRightCorner,
        code.location.bottomRightCorner,
        code.location.bottomLeftCorner
      ].map(point => ({
        x: point.x * inverseScale,
        y: point.y * inverseScale
      }))

      const fullCanvas = document.createElement('canvas')
      fullCanvas.width = video.videoWidth
      fullCanvas.height = video.videoHeight
      const fullCtx = fullCanvas.getContext('2d')
      fullCtx.drawImage(video, 0, 0, fullCanvas.width, fullCanvas.height)
      const fullImageData = fullCtx.getImageData(0, 0, fullCanvas.width, fullCanvas.height)

      try {
        video.pause()
      } catch {
        // Ignore pause errors on some mobile browsers
      }

      onDetectedRef.current?.({
        text: code.data,
        corners,
        imageData: fullImageData,
        videoSize: {
          width: video.videoWidth,
          height: video.videoHeight
        }
      })
      return
    }

    animationFrameRef.current = requestAnimationFrame(scanFrame)
  }, [])

  useEffect(() => {
    if (isActive) {
      isProcessingRef.current = false
      stopLoop()
      animationFrameRef.current = requestAnimationFrame(scanFrame)
    } else {
      stopLoop()
    }

    return stopLoop
  }, [isActive, scanFrame, stopLoop])

  useEffect(() => {
    if (isActive) {
      attachStream()
    }
  }, [isActive, attachStream])

  useEffect(() => {
    return () => {
      stopCamera()
    }
  }, [stopCamera])

  const reset = useCallback(() => {
    isProcessingRef.current = false
    if (videoRef.current) {
      videoRef.current.play().catch(() => {})
    }
    if (isActiveRef.current) {
      stopLoop()
      animationFrameRef.current = requestAnimationFrame(scanFrame)
    }
  }, [scanFrame, stopLoop])

  return {
    videoRef,
    canvasRef,
    startCamera,
    stopCamera,
    attachStream,
    reset
  }
}
