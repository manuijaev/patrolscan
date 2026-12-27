# QR Scanner & Location Capture Animation Fix

**Issue**: Animations not playing smoothly or not appearing on mobile devices
**Priority**: High
**Status**: Needs Testing & Fixes

---

## Current Issues

### 1. QR Scanner Animation
- Animation sequence may not play smoothly on real mobile devices
- Corner detection might be slow or inaccurate
- Card extraction animation may stutter
- Flip animation timing might be off

### 2. Location Capture Animation
- GPS radar appears but may not show progressive accuracy improvement
- Animation might freeze or skip frames
- Status text updates may be delayed
- Checkmark animation may not trigger on success

---

## Expected Behavior

### QR Scanner Flow (8 Stages)
1. **Idle** → Scanner button visible
2. **Scanning** → Camera opens, red corner brackets appear, vertical sweep line
3. **Detected** → QR code found, freeze frame, brackets lock to corners
4. **Extracting** (800ms) → Code lifts from camera, straightens, moves to center
5. **Checking** → Shows "Validating..." spinner
6. **Location Capture** → GPS radar appears IMMEDIATELY
7. **Result** (1200ms flip) → Card flips showing success/fail/offline
8. **Cooldown** → 2-minute wait (success) or 10-second (fail)

### Location Radar Animation
1. **Radar appears instantly** when location capture starts
2. **3 concentric circles** (140m, 95m, 50m) with rotating sweep
3. **Accuracy circle shrinks** from red (140m) to green (34m)
4. **Status updates progressively**:
   - "Finding satellites..." (±140m)
   - "Getting closer..." (±110m)
   - "Improving accuracy..." (±78m)
   - "Hold still..." (±52m)
   - "Location locked" (±34m) ✓
5. **Checkmark animation** when locked

---

## Files Involved

### Core Components
- `src/pages/ScanQR.jsx` - Main scanning logic
- `src/hooks/useQRScanner.js` - jsQR integration
- `src/components/qr/QRScannerCanvas.jsx` - Camera overlay with brackets
- `src/components/qr/QRExtractCard.jsx` - QR extraction & flip animation
- `src/components/qr/LocationRadar.jsx` - GPS radar visualization

---

## Known Technical Details

### Animation Timing
```javascript
// Detection freeze: 100ms
await new Promise(resolve => setTimeout(resolve, 100))

// Extraction: 800ms
await new Promise(resolve => setTimeout(resolve, 800))

// Location capture: 3-4 seconds progressive
// Status updates every 900ms

// Card flip: 1200ms (600ms if reduced motion)
// Result display: 2000ms
```

### Dependencies
- **jsQR** - QR code detection with corner coordinates
- **CSS 3D transforms** - Card flip animation
- **Canvas 2D** - Frame extraction and perspective transform
- **Geolocation API** - GPS location capture
- **RequestAnimationFrame** - Smooth scanning loop

---

## Testing Requirements

### Device Testing
- [ ] Test on real Android device (Chrome)
- [ ] Test on iPhone (Safari)
- [ ] Test in different lighting conditions
- [ ] Test with actual patrol checkpoint QR codes
- [ ] Test GPS in indoor vs outdoor locations

### Animation Testing
- [ ] QR scanner brackets track corners accurately
- [ ] Sweep line animates smoothly
- [ ] Card extraction doesn't stutter
- [ ] Flip animation is smooth (not choppy)
- [ ] Location radar appears immediately
- [ ] Radar sweep rotates continuously
- [ ] Accuracy circle shrinks progressively
- [ ] Status text updates at right timing
- [ ] Checkmark draws smoothly on success

### Performance Testing
- [ ] No memory leaks (camera stops properly)
- [ ] No excessive battery drain
- [ ] Smooth 60 FPS animations
- [ ] No frame drops during transitions

---

## Common Problems & Solutions

### Problem: QR scanner doesn't start
**Cause**: Camera permission denied
**Fix**: Check browser/system settings, guide user to enable camera

### Problem: QR code not detected
**Cause**: Poor lighting, QR code too small/far, camera focus
**Fix**: Add auto-focus, improve lighting guidance, zoom controls

### Problem: Location radar freezes
**Cause**: GPS timeout, poor signal indoors
**Fix**: Increase timeout, show better error messages, suggest moving outdoors

### Problem: Animations stutter
**Cause**: Low-end device, too many DOM operations
**Fix**: Use CSS transforms (GPU accelerated), reduce JS calculations

### Problem: Card flip looks wrong
**Cause**: 3D transform not supported, wrong perspective
**Fix**: Check browser support, add fallback for older browsers

---

## Suggested Improvements

### Animation Polish
1. Add slight bounce effect to card flip (easing function)
2. Add blur effect during flip transition
3. Add subtle shake animation on failure
4. Add glow effect around success checkmark
5. Add haptic feedback on each stage (vibration)

### User Experience
1. Show progress bar during extraction (0-100%)
2. Add sound effects (optional, muted by default)
3. Add "Hold steady" message during detection
4. Add visual feedback for good QR alignment
5. Add torch/flashlight toggle for dark environments

### Performance
1. Reduce canvas size for low-end devices
2. Skip animations if device is struggling (<30 FPS)
3. Add loading skeleton while camera initializes
4. Preload assets to prevent flashing

### Accessibility
1. Respect `prefers-reduced-motion` (already done)
2. Add screen reader announcements for state changes
3. Add keyboard navigation fallback
4. Add high contrast mode for brackets

---

## Debug Checklist

### If Scanner Not Working
1. Check browser console for errors
2. Verify camera permissions granted
3. Check if `navigator.mediaDevices` exists
4. Test on different browser (Chrome vs Safari)
5. Check if jsQR library loaded correctly

### If Location Not Working
1. Check if `navigator.geolocation` exists
2. Verify location permissions granted
3. Check GPS accuracy value in console
4. Test outdoors vs indoors
5. Check timeout settings

### If Animations Not Smooth
1. Open DevTools Performance tab
2. Record animation sequence
3. Check for frame drops (should be 60 FPS)
4. Look for excessive JS execution
5. Check CSS transform usage (GPU accelerated)

---

## Implementation Priority

### High Priority (Must Fix)
- [ ] Location radar appears immediately (already fixed in commit 13d4448)
- [ ] QR detection works reliably
- [ ] Card flip animation smooth
- [ ] GPS location capture succeeds

### Medium Priority (Should Fix)
- [ ] Animation performance on low-end devices
- [ ] Better error messages
- [ ] Loading states
- [ ] Haptic feedback

### Low Priority (Nice to Have)
- [ ] Sound effects
- [ ] Torch toggle
- [ ] Advanced easing functions
- [ ] Particle effects

---

## Success Criteria

✅ **Scanner works on first try** - Guard can scan QR code without issues
✅ **Animations play smoothly** - No stuttering or frame drops
✅ **Location captures reliably** - GPS locks within 5 seconds
✅ **Visual feedback is clear** - Guard knows exactly what's happening
✅ **Errors are helpful** - Clear messages when something goes wrong
✅ **Performance is good** - Works on 3-year-old devices

---

## Notes

- Already fixed location radar delay (commit 13d4448)
- Backend error handling added (commit def9e8a)
- Supervisor permissions fixed (commit 4a37def)
- Checkpoint ownership fixed in production database

**Next step**: Test on real mobile devices with actual QR codes and GPS

---

**Created**: December 27, 2026  
**Last Updated**: December 27, 2026  
**Status**: Ready for device testing
