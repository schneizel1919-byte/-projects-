import { useState, useEffect, useRef, useCallback } from 'react';

const DEFAULT_CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789_#*';

/**
 * Performant, non-blocking text scramble animation using requestAnimationFrame
 */
export function useScrambleText(originalText = '', options = {}) {
  const {
    chars = DEFAULT_CHARS,
    duration = 240, // Snappy & glitch-free duration
  } = options;

  const [displayText, setDisplayText] = useState(originalText);
  const rafRef = useRef(null);
  const isScramblingRef = useRef(false);

  const startScramble = useCallback(() => {
    if (!originalText) return;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);

    isScramblingRef.current = true;
    const startTime = performance.now();
    const len = originalText.length;
    let lastUpdate = 0;

    const tick = (now) => {
      if (!isScramblingRef.current) return;
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      const revealedCount = Math.floor(progress * len);

      // Throttle updates for smooth 30-60fps rendering without React lag
      if (now - lastUpdate > 30 || progress >= 1) {
        lastUpdate = now;
        let scrambled = '';
        for (let i = 0; i < len; i++) {
          if (originalText[i] === ' ') {
            scrambled += ' ';
          } else if (i < revealedCount) {
            scrambled += originalText[i];
          } else {
            scrambled += chars[Math.floor(Math.random() * chars.length)];
          }
        }
        setDisplayText(scrambled);
      }

      if (progress < 1 && isScramblingRef.current) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        isScramblingRef.current = false;
        setDisplayText(originalText);
      }
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [originalText, chars, duration]);

  const resetText = useCallback(() => {
    isScramblingRef.current = false;
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setDisplayText(originalText);
  }, [originalText]);

  useEffect(() => {
    setDisplayText(originalText);
    return () => {
      isScramblingRef.current = false;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [originalText]);

  return { displayText, startScramble, resetText };
}
