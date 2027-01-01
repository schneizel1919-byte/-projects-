import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { getRouteDepth, routeStageVariants } from './motionConfig';

/**
 * Directional Z-Axis Route Stage
 * Wraps the active route tree with synchronized Push-In (Z+), Pull-Back (Z-),
 * and Lateral Dolly (same Z) camera transitions.
 */
const MotionRouteStage = ({ isAuthenticated, children }) => {
  const location = useLocation();
  const currentDepth = getRouteDepth(location.pathname, isAuthenticated);

  // Include auth state in key for "/" so GuestMode -> HomePage triggers a Z: 0 -> 1 Vault Unlock Push-In
  // Normalize /social/:id under a shared "/social" key so switching chats doesn't unmount the entire SocialPage!
  const normalizedPath = location.pathname.startsWith('/social')
    ? '/social'
    : location.pathname;
  const routeKey =
    normalizedPath === '/'
      ? `root-${isAuthenticated ? 'vault' : 'guest'}`
      : normalizedPath;

  const [navState, setNavState] = useState({
    key: routeKey,
    depth: currentDepth,
    direction: 'push',
  });

  if (navState.key !== routeKey) {
    const direction =
      currentDepth > navState.depth
        ? 'push'
        : currentDepth < navState.depth
        ? 'pop'
        : 'lateral';
    setNavState({ key: routeKey, depth: currentDepth, direction });
  }

  return (
    <AnimatePresence
      mode="wait"
      initial={false}
      custom={navState.direction}
      onExitComplete={() => {
        window.scrollTo({ top: 0, behavior: 'instant' });
      }}
    >
      <motion.div
        key={routeKey}
        custom={navState.direction}
        variants={routeStageVariants}
        initial="initial"
        animate="animate"
        exit="exit"
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          width: '100%',
          transformOrigin: 'center top',
        }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
};

export default MotionRouteStage;
