import { useRef, useCallback, useEffect } from 'react'
import jsQR from 'jsqr'

/**
 * Custom hook for QR code scanning using jsQR
 * Returns corner coordinates for animation
 */
export function useQRScanner({ onDetected, isActive }) {
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const streamRef = useRef(null)
  const animationFrameRef = useRef(null)
  const isProcessingRef = useRef(false)

  const stopCamera = useCallback(() => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current)
      animationFrameRef.current = null
    }
    
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop())
      streamRef.current = null
    }
  }, [])

  const startCamera = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { 
          facingMode: 'environment',
          width: { ideal: 1280 },
          height: { ideal: 720 }
        }
      })
      
      streamRef.current = stream
      
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        videoRef.current.setAttribute('playsinline', 'true')
        await videoRef.current.play()
      }
      
      return { success: true }
    } catch (error) {
      console.error('Camera error:', error)
      
      if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
        return { success: false, error: 'permission-denied' }
      }
      
      return { success: false, error: 'no-camera' }
    }
  }, [])

  const scanFrame = useCallback(() => {
    if (!videoRef.current || !canvasRef.current || isProcessingRef.current || !isActive) {
      return
    }

    const video = videoRef.current
    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d', { willReadFrequently: true })

    if (video.readyState === video.HAVE_ENOUGH_DATA) {
      // Set canvas size to match video
      canvas.width = video.videoWidth
      canvas.height = video.videoHeight

      // Draw video frame to canvas
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height)

      // Get image data
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height)

      // Detect QR code
      const code = jsQR(imageData.data, imageData.width, imageData.height, {
        inversionAttempts: 'dontInvert'
      })

      if (code && code.location) {
        isProcessingRef.current = true
        
        // Extract corner coordinates
        const corners = [
          code.location.topLeftCorner,
          code.location.topRightCorner,
          code.location.bottomRightCorner,
          code.location.bottomLeftCorner
        ]

        // Call detection handler
        onDetected({
          text: code.data,
          corners,
          imageData
        })
        
        return // Stop scanning after detection
      }
    }

    // Continue scanning
    animationFrameRef.current = requestAnimationFrame(scanFrame)
  }, [onDetected, isActive])

  // Start scanning loop when active
  useEffect(() => {
    if (isActive && videoRef.current) {
      scanFrame()
    }
    
    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current)
      }
    }
  }, [isActive, scanFrame])

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopCamera()
    }
  }, [stopCamera])

  const reset = useCallback(() => {
    isProcessingRef.current = false
    if (isActive) {
      animationFrameRef.current = requestAnimationFrame(scanFrame)
    }
  }, [isActive, scanFrame])

  return {
    videoRef,
    canvasRef,
    startCamera,
    stopCamera,
    reset
  }
}
