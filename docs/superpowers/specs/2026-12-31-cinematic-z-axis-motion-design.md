# Cinematic Z-Axis Motion System — Design Spec

**Date:** 2026-12-31  
**Status:** Draft for User Review  
**Target:** `[PROJECTS]` Frontend (`client/src/`)

---

## 1. Objective & Design Principles

Establish a unified, dark-futuristic motion language across every route, tab, drawer, modal, and audio player state in `[PROJECTS]`, aligned with the app's Rick Owens × Archival Brutalism visual identity and existing Monolithic Shutter Wipe theme transition.

### Non-Negotiable Constraints
1. **GPU-Only 120fps Compositing:** Animate strictly `transform` (`scale`, `x`, `y`) and `opacity`. No full-screen `filter: blur(...)` animations (prevents Safari and mid-range laptop frame drops).
2. **Crisp, Non-Blocking Tempo:** Route transitions complete in `~340–380ms` total (`140ms` directional exit + `220–240ms` directional enter); tabs, drawers, and modals run in `180–240ms`. Never slow down daily music navigation.
3. **No Brittle Cross-Route `layoutId` Morphs:** Because `ProjectPage` fetches asynchronously on mount, cross-route cover morphing would flicker during loading states. Directional Z-axis camera depth provides consistent, glitch-free transitions on every route.
4. **Zero Conflict with Theme Shutter Wipe:** The View Transitions API shutter wipe in `ThemeContext.jsx` remains isolated to `dark ↔ light` switching.
5. **Accessibility:** Wrap the application in `<MotionConfig reducedMotion="user">` so OS reduced-motion preferences automatically collapse spatial motion.

---

## 2. Core Motion Architecture (`client/src/motion/`)

Install `motion` (`motion/react`, React 19 compatible) in `client/package.json` and isolate all motion primitives in three focused files:

### 2.1 `client/src/motion/motionConfig.js`
Single source of truth for easing curves, durations, and spatial Z-depth levels:
- **Curves:**
  - `CAMERA_EASE = [0.22, 1, 0.36, 1]` (decisive acceleration, heavy sculptural settle — no bouncy springs)
  - `EXIT_EASE = [0.4, 0, 1, 1]` (crisp exit departure)
- **Durations (seconds):**
  - `routeExit: 0.14`, `routeEnter: 0.24`
  - `lateralExit: 0.12`, `lateralEnter: 0.20`
  - `overlayIn: 0.24`, `overlayOut: 0.18`
  - `drawerIn: 0.20`, `drawerOut: 0.15`
  - `tabIn: 0.19`, `tabOut: 0.12`
  - `staggerStep: 0.022`, `staggerCap: 0.22` (ensures 50+ item lists never delay late items)
- **Spatial Depth Map (`getRouteDepth(pathname, isAuthenticated)`):**
  - `Z = 0`: `/auth`, `/` when logged out (`GuestMode`)
  - `Z = 1`: `/` when logged in (`HomePage`)
  - `Z = 2`: `/project/:id`, `/shared/:token`, `/profile`, `/profile/:id`
  - `Z = 3`: Fullscreen Vinyl Player overlay (above route layer)

### 2.2 `client/src/motion/MotionRouteStage.jsx`
Orchestrates all top-level route transitions inside `App.jsx`:
- Tracks previous route depth (`prevDepthRef`) and determines direction on every location change:
  - **`push` (`nextDepth > prevDepth`):** Outgoing page recedes (`scale: 1 → 0.96, opacity: 1 → 0`); incoming page pushes forward from camera (`scale: 1.04 → 1, opacity: 0 → 1`).
  - **`pop` (`nextDepth < prevDepth`):** Outgoing page lifts past camera (`scale: 1 → 1.04, opacity: 1 → 0`); incoming page rises from depth (`scale: 0.96 → 1, opacity: 0 → 1`).
  - **`lateral` (`nextDepth === prevDepth`):** Subtle horizontal dolly (`x: ±24px`, `scale: 0.99 → 1`, `opacity: 0 → 1`).
- Uses `<AnimatePresence mode="wait" initial={false}>` keyed by `location.pathname` (plus auth state on `/`, so `GuestMode → HomePage` triggers a `Z: 0 → 1` push-in on login!).
- Why `mode="wait"` over `mode="popLayout"`: Prevents sticky top bars, double scrollbars, and layout jumps while keeping total perceived transition snappy (`140ms + 240ms`).
- Resets window scroll cleanly at the seam between exit and enter (`onExitComplete={() => window.scrollTo(0, 0)}`).

### 2.3 `client/src/motion/MotionPrimitives.jsx`
Small, reusable UI motion wrappers:
- `<StaggerList>` / `<StaggerItem index={idx}>`: Caps stagger delay at `Math.min(idx * 0.022, 0.22)` with subtle vertical lift (`y: 10 → 0, opacity: 0 → 1`).
- `<LateralPanel motionKey={key} direction={dir}>`: For tab switches (`Login ↔ Register`, `HomePage` view modes, track metadata transitions).

---

## 3. Screen-by-Screen Choreography

| Transition | Direction / Depth | Motion Specification |
|---|---|---|
| **Guest ↔ Login (`/auth`)** | Lateral (`Z: 0 ↔ 0`) | Horizontal dolly (`x: ±24px`, `opacity`). Subtle watermark scale settle (`1.04 → 1`). |
| **Login ↔ Register Tab** | In-page Lateral | Form switches cleanly via `<AnimatePresence mode="wait">`; Artist Name field smoothly animates height/opacity when toggling into Register. |
| **Login → HomePage ("Vault Unlock")** | Push (`Z: 0 → 1`) | Login recedes (`scale: 0.96, opacity: 0`), HomePage locks in from `scale: 1.04 → 1`; catalog rows settle with capped `22ms` stagger. |
| **HomePage Filters & View Modes** | In-page Micro-Depth | Active filter underline & view mode indicator keep crisp animated sliding; switching `Compact / Comfortable / Grid` runs micro Z-focus (`scale: 0.985 → 1`, `190ms`); Right Inspector enters/exits smoothly (`x: 24 → 0`) when toggling `Compact`. |
| **Home / Profile → Project Folder** | Push (`Z: 1/2 → 2`) | Outgoing view recedes; Project page enters forward (`scale: 1.04 → 1`), backdrop cover eases slowly (`scale: 1.06 → 1`, `450ms`), track rows stagger in (`22ms`). |
| **Project Folder → Back** | Pop (`Z: 2 → 1`) | Removes legacy `setTimeout(250)` exit delay in `MusicPortfolioView.jsx`. Immediate `navigate('/')` triggers clean Pull-Back (`scale: 1 → 1.04` exit, Home rises `0.96 → 1`). |
| **Home / Project → Profile** | Push (`Z: 1 → 2`) / Lateral (`Z: 2 ↔ 2`) | Banner settles smoothly (`scale: 1.04 → 1`), identity strip + featured track + discography cards stagger cleanly. Back button triggers Pull-Back (`Z: 2 → 1`). |
| **Play Track → Mini Player** | Bottom Dock (`y`) | `<AnimatePresence>` mounts Mini Player with crisp upward lock (`y: 84 → 0`, `240ms`) and exits downward (`y: 0 → 84`, `180ms`) on clear/logout. Track title/artist shifts directionally (`x: ±16px`) on `next`/`prev`. |
| **Mini Player ↔ Fullscreen Vinyl** | Deep Push/Pop (`Z: 3`) | `<AnimatePresence>` mounts Fullscreen overlay (`scale: 0.95 → 1, opacity: 0 → 1`, `260ms`) and exits cleanly (`scale: 1 → 0.95, opacity: 0`, `200ms`). Turntable disc enters with slight scale settle (`0.92 → 1`). Fullscreen `SIRA` drawer slides in/out from right (`x: 28 → 0`). Mini queue popover scales/slides cleanly in & out. |
| **Modals (`Modal`, `ConfirmModal`, `ImageCropModal`)** | Overlay Depth | Two-way `<AnimatePresence>` backdrop fade + panel scale (`0.96 → 1` open, `1 → 0.97` close, `190ms`). |

---

## 4. Legacy CSS Animation Cleanup

To prevent duplicate/conflicting animations or jitter, remove superseded CSS keyframe rules that `motion` replaces:
- `MusicPortfolioView.css`: `tapeStageEnter`, `tapeStageExit`, `rackRowSlideIn`, `rackRowSlideOut`, `portfolioMenuFade`
- `MusicPlayer.css`: `fadeInPlayer`, `queuePop`, `detailsCardSlide`
- `HomePage.css`: `vaultViewFade`, `dropdownSlideIn`
- `ImageCropModal.css`: `cropFadeIn`
- `index.css`: `modalFadeIn` (keep `spin` and all `monolithicShutter*` / `shutterBlade*` rules untouched)

---

## 5. Error Handling, ESLint & Verification Plan

1. **ESLint Compliance:** Zero warnings/errors under React 19 ESLint rules (`npm --prefix client run lint`).
2. **Production Build:** Verify bundle size impact and clean compile (`npm --prefix client run build`).
3. **Interactive Verification Matrix:**
   - Guest → Auth → Login/Register tab toggle → Sign in → HomePage
   - HomePage filter tabs + Compact/Comfortable/Grid switches + Add/Edit/Confirm modals
   - HomePage → ProjectPage → Back (click & `Escape`)
   - HomePage → ProfilePage → Edit Profile modal + Crop modal → Back
   - Play track → Mini Player enter → Track Next/Prev → Fullscreen Vinyl open → Fullscreen Queue toggle → Fullscreen close (click & `Escape`)
   - Verify Dark ↔ Light Monolithic Shutter Wipe works cleanly alongside all route & overlay animations
   - Verify `prefers-reduced-motion: reduce` disables spatial scaling cleanly
