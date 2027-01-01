import { useState, useEffect, useRef, useCallback } from 'react';

const DEFAULT_CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789_#*';

/**
 * Performant, non-blocking text scramble animation using requestAnimationFrame
 */
export function useScrambleText(originalText = '', options = {}) {
  const {
    chars = DEFAULT_CHARS,
    duration = 240,
  } = options;

  const [scrambledText, setScrambledText] = useState(null);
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
        setScrambledText(scrambled);
      }

      if (progress < 1 && isScramblingRef.current) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        isScramblingRef.current = false;
        setScrambledText(null);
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
    setScrambledText(null);
  }, []);

  useEffect(() => {
    return () => {
      isScramblingRef.current = false;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [originalText]);

  return { displayText: scrambledText ?? originalText, startScramble, resetText };
}
