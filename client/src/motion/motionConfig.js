// ==========================================================================
// [PROJECTS] — CINEMATIC Z-AXIS CAMERA MOTION CONFIGURATION
// GPU-only (transform + opacity), zero full-screen blur, crisp 180–320ms tempo
// ==========================================================================

export const CAMERA_EASE = [0.22, 1, 0.36, 1];
export const EXIT_EASE = [0.4, 0, 1, 1];

export const DURATIONS = {
  routeExit: 0.12,
  routeEnter: 0.22,
  lateralExit: 0.11,
  lateralEnter: 0.19,
  overlayIn: 0.22,
  overlayOut: 0.15,
  drawerIn: 0.20,
  drawerOut: 0.14,
  tabIn: 0.17,
  tabOut: 0.11,
  staggerStep: 0.02,
  staggerCap: 0.18,
};

/**
 * Spatial Z-Depth Map:
 * Z = 0 -> GuestMode / AuthPage (Outer Threshold)
 * Z = 1 -> HomePage (Primary Vault)
 * Z = 2 -> Project / Shared / Profile / Social (Inner Chambers)
 * Z = 3 -> Fullscreen Vinyl Player Overlay (Deepest Chamber)
 */
export function getRouteDepth(pathname, isAuthenticated) {
  if (pathname === '/auth') return 0;
  if (pathname === '/') return isAuthenticated ? 1 : 0;
  if (
    pathname.startsWith('/project/') ||
    pathname.startsWith('/shared/') ||
    pathname.startsWith('/shared-demo/') ||
    pathname.startsWith('/profile') ||
    pathname.startsWith('/social')
  ) {
    return 2;
  }
  return 1;
}

export function getCappedStagger(index, step = DURATIONS.staggerStep, cap = DURATIONS.staggerCap) {
  return Math.min(Math.max(0, index) * step, cap);
}

// Directional Z-Axis route variants (custom = 'push' | 'pop' | 'lateral')
// Tightened architectural lens scale (1.018 / 0.985) preserves razor 1px borders
export const routeStageVariants = {
  initial: (direction) => {
    if (direction === 'push') {
      return { opacity: 0, scale: 1.018, y: 6 };
    }
    if (direction === 'pop') {
      return { opacity: 0, scale: 0.985, y: -5 };
    }
    return { opacity: 0, x: 18 };
  },
  animate: {
    opacity: 1,
    scale: 1,
    x: 0,
    y: 0,
    transition: {
      duration: DURATIONS.routeEnter,
      ease: CAMERA_EASE,
    },
  },
  exit: (direction) => {
    if (direction === 'push') {
      return {
        opacity: 0,
        scale: 0.985,
        transition: { duration: DURATIONS.routeExit, ease: EXIT_EASE },
      };
    }
    if (direction === 'pop') {
      return {
        opacity: 0,
        scale: 1.018,
        transition: { duration: DURATIONS.routeExit, ease: EXIT_EASE },
      };
    }
    return {
      opacity: 0,
      x: -14,
      transition: { duration: DURATIONS.lateralExit, ease: EXIT_EASE },
    };
  },
};
