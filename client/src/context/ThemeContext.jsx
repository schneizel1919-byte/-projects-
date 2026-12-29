import { createContext, useState, useEffect, useContext } from 'react';
import { AuthContext } from './AuthContext';
import api from '../api/axios';

export const THEMES = [
  { id: 'monochrome', label: 'Titanium', code: '01', desc: 'Silver Brutalism', color: '#ffffff', glow: 'rgba(255, 255, 255, 0.12)' },
  { id: 'amber', label: 'Tape Amber', code: '02', desc: 'Analog Tubes', color: '#f59e0b', glow: 'rgba(245, 158, 11, 0.18)' },
  { id: 'indigo', label: 'Midnight', code: '03', desc: 'Deep Cyber Neon', color: '#818cf8', glow: 'rgba(99, 102, 241, 0.20)' },
  { id: 'acid', label: 'Cyber Acid', code: '04', desc: 'High-Contrast Emerald', color: '#34d399', glow: 'rgba(16, 185, 129, 0.20)' },
];

export const ThemeContext = createContext();

export const ThemeProvider = ({ children }) => {
  const { user, updateUser } = useContext(AuthContext);

  const [theme, setThemeState] = useState(() => {
    const saved = localStorage.getItem('studioTheme');
    if (saved && THEMES.some((t) => t.id === saved)) return saved;
    return 'monochrome';
  });

  // Sync with user.studioTheme if available
  useEffect(() => {
    if (user?.studioTheme && THEMES.some((t) => t.id === user.studioTheme)) {
      setThemeState(user.studioTheme);
      localStorage.setItem('studioTheme', user.studioTheme);
    }
  }, [user?.studioTheme]);

  // Apply theme class to <html> and <body>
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

  const setTheme = async (newTheme) => {
    if (!THEMES.some((t) => t.id === newTheme)) return;
    setThemeState(newTheme);
    localStorage.setItem('studioTheme', newTheme);

    // If user is logged in, optionally persist to backend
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
    <ThemeContext.Provider value={{ theme, setTheme, availableThemes: THEMES }}>
      {children}
    </ThemeContext.Provider>
  );
};
