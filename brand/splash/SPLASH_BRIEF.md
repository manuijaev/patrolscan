# PatrolScan splash animation brief

Share this brief and the images in this folder with a splash / motion-design agent.

## Product

PatrolScan is a security patrol operations app.

- Guards sign in with a username and 4-digit PIN, then scan checkpoint QR codes with GPS proof.
- Admins and supervisors use a dark command center for live scans, assignments, incidents, and SOS alerts.
- The product should feel like a night-shift operations console: quiet, precise, high-end.

## Request

Create a high-end animated logo splash for PatrolScan.

The splash should play when the app opens, then resolve into the login screen. It must work on mobile (guard PWA) and desktop (admin console).

## Visual system

- Background: `#070b12`
- Accent: `#3b82f6`
- Text: `#e8eef7`
- Muted text: `#8b9bb0`
- Success / ready: `#4ade80`
- Style: dark SOC / control room, not playful, not neon cyberpunk overload
- Keep the existing brand idea: QR code + shield + scan lens
- Wordmark: `PatrolScan` with `Patrol` in off-white and `Scan` in steel blue

## Reference images

Use these files as visual references:

1. `00-original-logo.png` — current PatrolScan logo (QR + shield + magnifier)
2. `01-logo-mark.jpg` — refined dark logo mark
3. `02-splash-mobile-open.jpg` — mobile splash opening frame
4. `03-splash-mobile-peak.jpg` — mobile splash peak / scan-complete frame
5. `04-splash-desktop.jpg` — desktop splash frame

Absolute folder path:

`/home/emmanuel/Desktop/patrolscan/brand/splash`

## Animation direction

Target length: 2.2 to 2.8 seconds. No skip button needed unless load takes longer.

Suggested sequence:

1. **0.00–0.40s** — Fade in from black. Faint operations grid appears.
2. **0.40–1.10s** — QR modules assemble around the shield. Shield stroke draws on.
3. **1.10–1.70s** — A thin steel-blue scan beam sweeps top to bottom across the mark.
4. **1.70–2.20s** — Wordmark `PatrolScan` fades up. Caption `SECURITY OPERATIONS` appears.
5. **2.20–2.60s** — Status line `CONSOLE READY` with a small ready dot. Hold.
6. **2.60–2.80s** — Soft fade / scale into the login screen.

Motion rules:

- Use precise, mechanical easing. No bounce, no cartoon squash.
- Glow stays restrained. One scan beam, not particle explosions.
- Keep the logo centered and readable at all times.
- Respect `prefers-reduced-motion`: show the final still frame only.

## Deliverables requested from the splash agent

- Mobile splash: 1080x1920, 9:16
- Desktop splash: 1920x1080, 16:9
- Logo mark with transparent background if possible
- Animation source: Lottie JSON preferred, plus MP4/WebM preview
- Final still frame for PWA launch / reduced motion

## Do not

- Do not change the product name
- Do not add people, badges, guns, or stock security photography
- Do not use purple gradients, glassmorphism clutter, or loud 3D chrome
- Do not make the splash longer than 3 seconds
