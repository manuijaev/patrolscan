import { useEffect, useRef, useState } from 'react'
import { IconX } from '@tabler/icons-react'

/**
 * Unified Modal Component
 * 
 * Supports:
 * - Modal: Centered, max-width (desktop), full-screen (mobile)
 * - Panel: Slide-in from right (desktop), full-screen (mobile)
 * - Sheet: Bottom sheet (mobile), modal (desktop)
 * - Dialog: Small centered confirmation dialog
 * 
 * Features:
 * - Fixed header & footer, scrollable content
 * - Close via ×, Escape, or backdrop click
 * - Unsaved changes warning
 * - Focus trap & return focus
 * - Prevents page scroll
 * - Light/dark mode support
 * - Accessible (ARIA, keyboard nav)
 */

export default function Modal({
  // Core props
  isOpen = false,
  onClose,
  title,
  children,
  
  // Variant
  variant = 'modal', // 'modal' | 'panel' | 'sheet' | 'dialog'
  
  // Actions (footer buttons)
  primaryAction = null, // { label, onClick, variant: 'primary' | 'danger' | 'secondary', loading, disabled }
  secondaryAction = null, // { label, onClick }
  
  // Options
  size = 'md', // 'sm' | 'md' | 'lg' | 'xl' | 'full'
  hasUnsavedChanges = false,
  closeOnBackdrop = true,
  closeOnEscape = true,
  showCloseButton = true,
  
  // Accessibility
  ariaDescribedBy = null,
  
  // Mobile bottom sheet
  allowSwipeDown = true, // Sheet variant only
}) {
  const [isExiting, setIsExiting] = useState(false)
  const [isDragging, setIsDragging] = useState(false)
  const [dragOffset, setDragOffset] = useState(0)
  
  const overlayRef = useRef(null)
  const modalRef = useRef(null)
  const previousFocusRef = useRef(null)
  const dragStartY = useRef(0)

  // Store the element that opened the modal
  useEffect(() => {
    if (isOpen) {
      previousFocusRef.current = document.activeElement
    }
  }, [isOpen])

  // Handle escape key
  useEffect(() => {
    if (!isOpen || !closeOnEscape) return

    function handleEscape(e) {
      if (e.key === 'Escape') {
        handleClose()
      }
    }

    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [isOpen, closeOnEscape, hasUnsavedChanges])

  // Prevent body scroll when modal is open
  useEffect(() => {
    if (!isOpen) return

    const originalOverflow = document.body.style.overflow
    const originalPaddingRight = document.body.style.paddingRight

    // Calculate scrollbar width to prevent layout shift
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth
    
    document.body.style.overflow = 'hidden'
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`
    }

    return () => {
      document.body.style.overflow = originalOverflow
      document.body.style.paddingRight = originalPaddingRight
    }
  }, [isOpen])

  // Focus trap
  useEffect(() => {
    if (!isOpen || !modalRef.current) return

    const modal = modalRef.current
    const focusableElements = modal.querySelectorAll(
      'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )

    if (focusableElements.length === 0) return

    const firstElement = focusableElements[0]
    const lastElement = focusableElements[focusableElements.length - 1]

    // Focus first element
    firstElement?.focus()

    function handleTab(e) {
      if (e.key !== 'Tab') return

      if (e.shiftKey) {
        if (document.activeElement === firstElement) {
          e.preventDefault()
          lastElement.focus()
        }
      } else {
        if (document.activeElement === lastElement) {
          e.preventDefault()
          firstElement.focus()
        }
      }
    }

    modal.addEventListener('keydown', handleTab)
    return () => modal.removeEventListener('keydown', handleTab)
  }, [isOpen])

  // Return focus when modal closes
  useEffect(() => {
    if (!isOpen && previousFocusRef.current) {
      previousFocusRef.current.focus()
    }
  }, [isOpen])

  // Handle close with unsaved changes check
  function handleClose() {
    if (hasUnsavedChanges) {
      const shouldClose = window.confirm('You have unsaved changes. Discard?')
      if (!shouldClose) return
    }

    setIsExiting(true)
    setTimeout(() => {
      setIsExiting(false)
      onClose?.()
    }, 220) // Match animation duration
  }

  // Handle backdrop click
  function handleBackdropClick(e) {
    if (!closeOnBackdrop) return
    if (e.target === overlayRef.current) {
      handleClose()
    }
  }

  // Sheet drag handlers (mobile only)
  function handleDragStart(e) {
    if (variant !== 'sheet' || !allowSwipeDown) return
    if (window.innerWidth >= 768) return // Desktop

    const touch = e.touches?.[0] || e
    dragStartY.current = touch.clientY
    setIsDragging(true)
  }

  function handleDragMove(e) {
    if (!isDragging) return

    const touch = e.touches?.[0] || e
    const offset = Math.max(0, touch.clientY - dragStartY.current)
    setDragOffset(offset)
  }

  function handleDragEnd() {
    if (!isDragging) return
    setIsDragging(false)

    // Close if dragged down more than 100px
    if (dragOffset > 100) {
      handleClose()
    } else {
      setDragOffset(0)
    }
  }

  if (!isOpen) return null

  const sizeClasses = {
    sm: 'max-w-sm',
    md: 'max-w-md',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
    full: 'max-w-full'
  }

  const variantClasses = {
    modal: `${sizeClasses[size]} w-full mx-4 md:mx-auto`,
    dialog: 'max-w-sm w-full mx-4',
    panel: 'w-full md:max-w-2xl md:ml-auto h-full md:h-auto md:max-h-[90vh]',
    sheet: `${sizeClasses[size]} w-full mx-auto md:mx-4`
  }

  const containerClasses = {
    modal: 'flex items-center justify-center min-h-screen p-4',
    dialog: 'flex items-center justify-center min-h-screen p-4',
    panel: 'flex items-center justify-end min-h-screen',
    sheet: 'flex items-end md:items-center justify-center min-h-screen p-0 md:p-4'
  }

  const contentClasses = {
    modal: 'rounded-xl max-h-[90vh] flex flex-col',
    dialog: 'rounded-xl max-h-[90vh] flex flex-col',
    panel: 'rounded-l-xl md:rounded-xl h-full md:h-auto md:max-h-[90vh] flex flex-col overflow-hidden',
    sheet: 'rounded-t-2xl md:rounded-xl max-h-[90vh] md:max-h-[80vh] flex flex-col'
  }

  return (
    <div
      ref={overlayRef}
      className={`
        fixed inset-0 z-50 overflow-hidden
        ${isExiting ? 'modal-overlay-exit' : 'modal-overlay-enter'}
      `}
      onClick={handleBackdropClick}
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      aria-describedby={ariaDescribedBy}
    >
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" />

      {/* Modal Container */}
      <div className={containerClasses[variant]}>
        <div
          ref={modalRef}
          className={`
            ${variantClasses[variant]}
            ${contentClasses[variant]}
            bg-white dark:bg-zinc-900
            shadow-2xl
            relative
            ${variant === 'panel' && !isExiting ? 'modal-slide-in-right' : ''}
            ${variant === 'panel' && isExiting ? 'modal-slide-out-right' : ''}
            ${variant === 'sheet' && !isExiting ? 'modal-slide-up' : ''}
            ${variant === 'sheet' && isExiting ? 'modal-slide-down' : ''}
            ${(variant === 'modal' || variant === 'dialog') && !isExiting ? 'modal-scale-in' : ''}
            ${(variant === 'modal' || variant === 'dialog') && isExiting ? 'modal-scale-out' : ''}
          `}
          style={
            variant === 'sheet' && isDragging
              ? { transform: `translateY(${dragOffset}px)`, transition: 'none' }
              : {}
          }
          onClick={(e) => e.stopPropagation()}
          onTouchStart={handleDragStart}
          onTouchMove={handleDragMove}
          onTouchEnd={handleDragEnd}
        >
          {/* Sheet drag handle (mobile only) */}
          {variant === 'sheet' && allowSwipeDown && (
            <div className="md:hidden flex justify-center pt-2 pb-1">
              <div className="w-12 h-1 bg-zinc-300 dark:bg-zinc-700 rounded-full" />
            </div>
          )}

          {/* Header - Compact */}
          <div className="flex-shrink-0 flex items-center justify-between gap-3 px-5 py-3 border-b border-zinc-200 dark:border-zinc-800">
            <h2
              id="modal-title"
              className="text-base font-semibold text-zinc-900 dark:text-white"
            >
              {title}
            </h2>
            
            {showCloseButton && (
              <button
                type="button"
                onClick={handleClose}
                className="flex-shrink-0 p-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors text-zinc-500 dark:text-zinc-400"
                aria-label="Close"
              >
                <IconX size={18} />
              </button>
            )}
          </div>

          {/* Content - Compact spacing */}
          <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4">
            {children}
          </div>

          {/* Footer - Compact */}
          {(primaryAction || secondaryAction) && (
            <div className="flex-shrink-0 flex items-center justify-end gap-2 px-5 py-3 border-t border-zinc-200 dark:border-zinc-800">
              {secondaryAction && (
                <button
                  type="button"
                  onClick={secondaryAction.onClick}
                  disabled={secondaryAction.disabled}
                  className="px-3.5 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-colors text-sm font-medium text-zinc-700 dark:text-zinc-300 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {secondaryAction.label}
                </button>
              )}
              
              {primaryAction && (
                <button
                  type="button"
                  onClick={primaryAction.onClick}
                  disabled={primaryAction.disabled || primaryAction.loading}
                  className={`
                    px-3.5 py-1.5 rounded-lg transition-colors text-sm font-medium
                    disabled:opacity-50 disabled:cursor-not-allowed
                    ${primaryAction.variant === 'danger'
                      ? 'bg-red-600 hover:bg-red-700 text-white'
                      : primaryAction.variant === 'secondary'
                      ? 'bg-zinc-600 hover:bg-zinc-700 text-white dark:bg-zinc-700 dark:hover:bg-zinc-600'
                      : 'bg-red-600 hover:bg-red-700 text-white'
                    }
                  `}
                >
                  {primaryAction.loading ? (
                    <span className="flex items-center gap-1.5">
                      <span className="inline-block w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      {primaryAction.loadingLabel || primaryAction.label}
                    </span>
                  ) : (
                    primaryAction.label
                  )}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
