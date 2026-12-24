# PatrolScan — Logo & Splash Redesign Context

Share this file with your design/motion agent. It contains the full design system, current
implementation details, what to build, and what to deliver.

---

## 1. Product

**PatrolScan** is a security patrol operations platform.

- Guards use a mobile PWA to sign in with a username + 4-digit PIN, then scan checkpoint QR
  codes with GPS location proof.
- Admins and supervisors use a desktop command console for live scan feeds, patrol assignments,
  incident tracking, and SOS alerts.
- The tone is: **night-shift operations console — quiet, precise, high-end**. Not playful. Not
  neon cyberpunk. Think a well-funded SOC or airport ops room.

---

## 2. Live UI Design System

The app is built with React + Tailwind v4 + IBM Plex Sans. All tokens below are live and in use.

### Typography
- **Font family:** IBM Plex Sans (weights 400 / 500 / 600 / 700)
- **Google Fonts import:**
  `https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600;700&display=swap`
- **Tabular numerals:** `font-variant-numeric: tabular-nums`
- **No decorative or display fonts anywhere in the product.**

### Color palette

| Token              | Light mode   | Dark mode    | Usage                                  |
|--------------------|--------------|--------------|----------------------------------------|
| `--bg`             | `#f3f3f3`    | `#111111`    | Page background                        |
| `--bg-muted`       | `#e8e8e8`    | `#1a1a1a`    | Input fills, table rows                |
| `--panel`          | `#ffffff`    | `#161616`    | Cards, panels                          |
| `--panel-strong`   | `#fafafa`    | `#1f1f1f`    | Elevated panels                        |
| `--border`         | `#d4d4d4`    | `#2e2e2e`    | All borders                            |
| `--text`           | `#111111`    | `#f5f5f5`    | Body text                              |
| `--text-muted`     | `#5c5c5c`    | `#a3a3a3`    | Secondary text, labels                 |
| `--accent`         | `#c1121f`    | `#e11d2e`    | **Primary accent — alert red**         |
| `--accent-strong`  | `#9b0e18`    | `#c1121f`    | Hover state of accent                  |
| `--nav`            | `#111111`    | `#0a0a0a`    | Sidebar / nav background (always dark) |
| `--nav-text`       | `#f5f5f5`    | `#f5f5f5`    | Sidebar text                           |
| `--nav-muted`      | `#a3a3a3`    | `#a3a3a3`    | Sidebar secondary text                 |

> **The accent is red (`#c1121f`), not blue or teal.** The old splash brief used blue — that
> was a placeholder and does not match the live product.

### Splash-specific background
The splash screen uses a slightly deeper dark than the app background:

```
Splash bg: #070b12
```

This matches the existing splash video frames (corner pixels verified as `rgb(5, 10, 13)`).
Use this for the splash canvas only, not for general app screens.

### Shape language
- **Border radius: 4px flat.** No rounded-xl, no pill shapes, no glassmorphism.
- **No drop shadows.** (`--shadow: none` throughout)
- **No gradients** in UI components (solid fills only).
- **No blur effects, no frosted glass.**

---

## 3. Current Logo

**File:** `public/patrolscanimg.png` (720×720 px, now has transparent background)

The mark concept: **QR code + shield + magnifier/scan lens**.

The wordmark reads **PatrolScan**:
- `Patrol` — off-white (`#f5f5f5`)
- `Scan` — accent red (`#c1121f`)
- Font: IBM Plex Sans 600–700

### How the logo is currently used in the app

| Location                         | Background        | CSS class        | Treatment                         |
|----------------------------------|-------------------|------------------|-----------------------------------|
| Sidebar top-left (always dark)   | `#111111`         | `brand-logo-dark`| `filter: brightness(0) invert(1)` |
| Login aside panel (always dark)  | `#111111`         | `brand-logo-dark`| Same invert filter                |
| Mobile login top bar             | Themed (`--bg`)   | `brand-logo`     | Native colors (dark on light bg)  |
| Mobile login top bar (dark mode) | `#111111`         | `brand-logo`     | Auto-inverted via `.dark` rule    |

**Logo CSS (from `src/index.css`):**
```css
.brand-logo {
  width: 2rem;
  height: 2rem;
  object-fit: contain;
  flex-shrink: 0;
}

.brand-logo-dark {
  width: 2rem;
  height: 2rem;
  object-fit: contain;
  flex-shrink: 0;
  filter: brightness(0) invert(1);
}

.dark .brand-logo {
  filter: brightness(0) invert(1);
}
```

### Reference images in `brand/splash/`

| File                          | Description                                    |
|-------------------------------|------------------------------------------------|
| `00-original-logo.png`        | Original PatrolScan logo (QR + shield + lens)  |
| `01-logo-mark.jpg`            | Refined dark-background logo mark              |
| `02-splash-mobile-open.jpg`   | Mobile splash — opening frame                  |
| `03-splash-mobile-peak.jpg`   | Mobile splash — scan-complete peak frame       |
| `04-splash-desktop.jpg`       | Desktop splash frame                           |

---

## 4. Splash Screen — Technical Implementation

**Component:** `src/components/AppSplash.jsx`

**Behaviour:**
- Plays once per browser session (tracked via `sessionStorage`).
- Picks phone or desktop asset based on `(max-width: 768px), (orientation: portrait)`.
- Phone assets: `public/splash/patrolscan-splash-phone.mp4` + `.jpg` (poster)
- Desktop assets: `public/splash/patrolscan-splash-desktop.mp4` + `.jpg` (poster)
- Video ends → 280 ms fade-out (`is-leaving` class) → app appears.
- Hard fallback at 3600 ms (auto-advances if video stalls).
- Click anywhere → skips immediately.
- `prefers-reduced-motion` → shows poster `.jpg` for 700 ms then advances (no video).

**CSS (from `src/index.css`):**
```css
.app-splash {
  position: fixed;
  inset: 0;
  z-index: 80;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #070b12;
  cursor: pointer;
  transition: opacity 320ms ease;
}

.app-splash.is-leaving {
  opacity: 0;
  pointer-events: none;
}

.app-splash-media {
  width: 100%;
  height: 100%;
  object-fit: cover;
  background: #070b12;
}
```

---

## 5. What to Redesign

### 5a. Logo mark redesign

Redesign the logo mark to match the **live UI** — not the old blue brief.

**Keep:**
- The concept: QR grid + shield shape + scan/lens element
- The name PatrolScan
- Simple, flat, geometric construction (no 3D extrusion, no gradients in the mark itself)

**Change:**
- Replace any blue/teal with the **live accent red `#c1121f`**
- The mark must work at **2rem × 2rem (32px)** in the sidebar with no detail loss
- Must render clearly on both dark (`#111111`) and light (`#f3f3f3`) backgrounds
- Transparent background on the PNG export
- Deliver: `patrolscanimg.png` at **720×720 px, RGBA PNG** as the drop-in replacement

**Wordmark (optional companion):**
- `Patrol` in IBM Plex Sans 700, `#f5f5f5`
- `Scan` in IBM Plex Sans 700, `#c1121f`
- For use on dark backgrounds only (sidebar, splash)

### 5b. Splash animation redesign

Produce a new splash that opens the app on both mobile and desktop. It must resolve visually
into the dark login screen the user sees next.

**Canvas specs:**
| Asset                           | Size        | Format               | Drop path                                   |
|---------------------------------|-------------|----------------------|---------------------------------------------|
| Phone video                     | 1080×1920   | MP4 (H.264) + WebM   | `public/splash/patrolscan-splash-phone.mp4` |
| Phone poster / still            | 1080×1920   | JPEG 90%             | `public/splash/patrolscan-splash-phone.jpg` |
| Desktop video                   | 1920×1080   | MP4 (H.264) + WebM   | `public/splash/patrolscan-splash-desktop.mp4` |
| Desktop poster / still          | 1920×1080   | JPEG 90%             | `public/splash/patrolscan-splash-desktop.jpg` |

**Background:** `#070b12` (not `#111111` — slightly deeper)

**Timing: 2.4–2.8 s total. Hard stop at 3 s.**

Suggested sequence (align with live brand):

| Time        | Stage                                                                            |
|-------------|----------------------------------------------------------------------------------|
| 0.00–0.35s  | Fade in from `#070b12`. Faint dot-grid or scan-line texture at ~4% opacity.     |
| 0.35–1.05s  | Logo mark assembles — QR modules draw in, shield stroke traces on.              |
| 1.05–1.65s  | A single thin **red** scan beam (`#c1121f`, ~2px, low opacity glow) sweeps top to bottom. |
| 1.65–2.15s  | Wordmark fades up: `Patrol` in `#f5f5f5`, `Scan` in `#c1121f`. Below it: `SECURITY OPERATIONS` in `#a3a3a3`, IBM Plex Sans 400, wide letter-spacing. |
| 2.15–2.55s  | Status line: a 6px square dot in `#c1121f` + `CONSOLE READY` in `#a3a3a3`. Hold. |
| 2.55–2.75s  | Soft fade to `#111111` (not pure black — matches the login screen nav). Hold.   |

**Motion rules:**
- Easing: `cubic-bezier(0.25, 0.1, 0.25, 1)` — precise, mechanical. No bounce, no spring.
- The scan beam is one pass, low glow radius (~4px). No particle trails, no secondary beams.
- Logo stays centered and readable at every frame.
- Text appears at ≥14px equivalent at 1080px wide.
- The final still frame (poster) must be the `CONSOLE READY` hold frame — this is what shows
  for `prefers-reduced-motion` users and during video buffering.

**Color usage in the splash — final reference:**

```
Background:          #070b12
Logo mark fill:      #c1121f  (red, matches live accent)
Logo mark lines:     #f5f5f5  (off-white, for QR/shield strokes)
Scan beam:           #c1121f  at 60% opacity
Wordmark "Patrol":   #f5f5f5
Wordmark "Scan":     #c1121f
Subtitle text:       #a3a3a3
Status dot:          #c1121f
Status text:         #a3a3a3
Fade-out target:     #111111
```

---

## 6. Do Not

- Do not use blue, teal, or purple anywhere — the old splash brief used blue as a placeholder.
- Do not add people, badges, firearms, or stock photography.
- Do not use glassmorphism, blur, or translucent panels.
- Do not add rounded corners beyond 4px.
- Do not make the splash longer than 3 seconds.
- Do not change the product name.
- Do not introduce a new font — IBM Plex Sans only.
- Do not deliver Lottie JSON only — MP4 is required (the component uses `<video>`).

---

## 7. Where Files Land

```
patrolscan/
├── public/
│   ├── patrolscanimg.png                        ← logo mark (720×720 RGBA PNG)
│   └── splash/
│       ├── patrolscan-splash-phone.mp4          ← phone video
│       ├── patrolscan-splash-phone.jpg          ← phone poster / reduced-motion still
│       ├── patrolscan-splash-desktop.mp4        ← desktop video
│       └── patrolscan-splash-desktop.jpg        ← desktop poster / reduced-motion still
└── brand/
    └── splash/
        ├── 00-original-logo.png                 ← reference only
        ├── 01-logo-mark.jpg                     ← reference only
        ├── 02-splash-mobile-open.jpg            ← reference only
        ├── 03-splash-mobile-peak.jpg            ← reference only
        └── 04-splash-desktop.jpg                ← reference only
```

Drop the new files in `public/` and `public/splash/` — no code changes needed unless the
logo mark dimensions change from 720×720 px.

---

## 8. Acceptance Checklist

- [ ] Logo mark renders clearly at 32×32 px (2rem) on `#111111`
- [ ] Logo mark renders clearly at 32×32 px on `#f3f3f3`
- [ ] No blue or teal anywhere in logo or splash
- [ ] Splash background is `#070b12`, not `#000000` or `#111111`
- [ ] Scan beam color is `#c1121f`
- [ ] Wordmark uses IBM Plex Sans 700 only
- [ ] Total splash duration ≤ 3 seconds
- [ ] Poster JPEGs show the `CONSOLE READY` hold frame
- [ ] MP4 files are muted, no audio track
- [ ] All four splash assets (2× mp4, 2× jpg) delivered
- [ ] Logo PNG is 720×720 RGBA with transparent background
