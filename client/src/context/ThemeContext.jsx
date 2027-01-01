/* eslint-disable react-refresh/only-export-components */
import { createContext, useState, useEffect, useContext, useCallback } from 'react';
import { flushSync } from 'react-dom';
import { AuthContext } from './AuthContext';
import api from '../api/axios';

export const THEMES = [
  { id: 'monochrome', label: 'CHROME', code: '01', desc: 'High-Contrast Monochrome', color: '#e4e4e7', lightColor: '#111113' },
  { id: 'amber', label: 'GOLD', code: '02', desc: 'Rich Metallic Amber', color: '#f59e0b', lightColor: '#b45309' },
  { id: 'indigo', label: 'CRIMSON', code: '03', desc: 'Deep Blood Red', color: '#ef4444', lightColor: '#b91c1c' },
  { id: 'acid', label: 'COBALT', code: '04', desc: 'Electric Archival Blue', color: '#3b82f6', lightColor: '#1d4ed8' },
];

export const ThemeContext = createContext();

function applyColorModeClass(mode) {
  const root = document.documentElement;
  root.classList.remove('mode-dark', 'mode-light');
  document.body.classList.remove('mode-dark', 'mode-light');
  root.classList.add(`mode-${mode}`);
  document.body.classList.add(`mode-${mode}`);
  localStorage.setItem('studioColorMode', mode);
}

function spawnShutterBlade(direction) {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return;
  const blade = document.createElement('div');
  blade.className = `theme-shutter-blade ${direction === 'right' ? 'is-right' : 'is-left'}`;
  document.body.appendChild(blade);
  setTimeout(() => {
    blade.remove();
  }, 520);
}

export const ThemeProvider = ({ children }) => {
  const { user, updateUser } = useContext(AuthContext);

  const [themeOverride, setThemeOverride] = useState(() => {
    const saved = localStorage.getItem('studioTheme');
    if (saved && THEMES.some((t) => t.id === saved)) return saved;
    return 'monochrome';
  });

  // Derive active theme cleanly (user profile theme takes precedence if valid and no local override change)
  const [lastSyncedUserTheme, setLastSyncedUserTheme] = useState(user?.studioTheme || null);
  let theme = themeOverride;
  if (user?.studioTheme && THEMES.some((t) => t.id === user.studioTheme) && user.studioTheme !== lastSyncedUserTheme) {
    setLastSyncedUserTheme(user.studioTheme);
    setThemeOverride(user.studioTheme);
    theme = user.studioTheme;
  }

  const [colorMode, setColorModeState] = useState(() => {
    const saved = localStorage.getItem('studioColorMode');
    if (saved === 'light' || saved === 'dark') return saved;
    return 'dark';
  });

  // Apply accent theme classes to <html> and <body>
  useEffect(() => {
    const root = document.documentElement;
    THEMES.forEach((t) => {
      root.classList.remove(`theme-${t.id}`);
      document.body.classList.remove(`theme-${t.id}`);
    });
    root.classList.add(`theme-${theme}`);
    document.body.classList.add(`theme-${theme}`);
    localStorage.setItem('studioTheme', theme);
  }, [theme]);

  // Initial sync of colorMode classes
  useEffect(() => {
    applyColorModeClass(colorMode);
  }, [colorMode]);

  const transitionToColorMode = useCallback((nextMode) => {
    if (nextMode !== 'dark' && nextMode !== 'light') return;
    if (nextMode === colorMode) return;

    const direction = nextMode === 'light' ? 'right' : 'left';
    const root = document.documentElement;
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

    if (typeof document.startViewTransition === 'function' && !reducedMotion) {
      root.classList.remove('theme-shutter-right', 'theme-shutter-left');
      root.classList.add(direction === 'right' ? 'theme-shutter-right' : 'theme-shutter-left');

      const transition = document.startViewTransition(() => {
        applyColorModeClass(nextMode);
        flushSync(() => {
          setColorModeState(nextMode);
        });
      });

      transition.ready
        .then(() => {
          spawnShutterBlade(direction);
        })
        .catch(() => {});

      transition.finished
        .finally(() => {
          root.classList.remove('theme-shutter-right', 'theme-shutter-left');
        })
        .catch(() => {});
    } else {
      applyColorModeClass(nextMode);
      setColorModeState(nextMode);
    }
  }, [colorMode]);

  const setColorMode = useCallback((mode) => {
    transitionToColorMode(mode);
  }, [transitionToColorMode]);

  const toggleColorMode = useCallback(() => {
    transitionToColorMode(colorMode === 'dark' ? 'light' : 'dark');
  }, [colorMode, transitionToColorMode]);

  const setTheme = async (newTheme) => {
    if (!THEMES.some((t) => t.id === newTheme)) return;
    setThemeOverride(newTheme);
    setLastSyncedUserTheme(newTheme);
    localStorage.setItem('studioTheme', newTheme);

    if (user) {
      if (updateUser) {
        updateUser({ studioTheme: newTheme });
      }
      try {
        await api.put('/api/users/profile', { studioTheme: newTheme });
      } catch (err) {
        console.warn('Tema sunucuya kaydedilemedi:', err);
      }
    }
  };

  return (
    <ThemeContext.Provider
      value={{
        theme,
        setTheme,
        availableThemes: THEMES,
        colorMode,
        setColorMode,
        toggleColorMode,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};
