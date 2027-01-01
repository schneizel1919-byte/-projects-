import { useState, useEffect, useContext, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import api from '../api/axios';
import { AuthContext } from '../context/AuthContext';
import { PlayerContext } from '../context/PlayerContext';
import { ThemeContext } from '../context/ThemeContext';
import { CAMERA_EASE, EXIT_EASE } from '../motion/motionConfig';
import './CommandPalette.css';

const CommandPalette = () => {
  const { user } = useContext(AuthContext);
  const { playTrack, currentTrack, isPlaying, togglePlay, setIsFullScreen } = useContext(PlayerContext);
  const { colorMode, toggleColorMode } = useContext(ThemeContext);
  const navigate = useNavigate();

  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [projects, setProjects] = useState([]);
  const [friends, setFriends] = useState([]);
  const inputRef = useRef(null);

  // Global Cmd+K / Ctrl+K shortcut & custom event trigger
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsOpen((prev) => {
          const next = !prev;
          if (next) {
            setQuery('');
            setSelectedIndex(0);
          }
          return next;
        });
      } else if (e.key === 'Escape' && isOpen) {
        e.preventDefault();
        setIsOpen(false);
      }
    };
    const onCustomOpen = () => {
      setQuery('');
      setSelectedIndex(0);
      setIsOpen(true);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('projects:open-command-palette', onCustomOpen);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('projects:open-command-palette', onCustomOpen);
    };
  }, [isOpen]);

  // Focus input & fetch fresh catalog + friends when opened
  useEffect(() => {
    if (!isOpen) return;
    const focusTimer = setTimeout(() => inputRef.current?.focus(), 20);
    if (!user) return () => clearTimeout(focusTimer);

    let active = true;
    Promise.all([
      api.get(`/api/users/${user._id}/projects`).catch(() => ({ data: { projects: [] } })),
      api.get('/api/social/friends').catch(() => ({ data: { friends: [] } })),
    ]).then(([projRes, friendRes]) => {
      if (!active) return;
      setProjects(projRes.data?.projects || []);
      setFriends(friendRes.data?.friends || []);
    });

    return () => {
      active = false;
      clearTimeout(focusTimer);
    };
  }, [isOpen, user]);

  const items = useMemo(() => {
    const list = [];

    // 1. Core System Actions
    list.push({
      id: 'act-home',
      group: 'NAVİGASYON',
      label: 'Ana Ses Arşivi',
      meta: '/',
      action: () => navigate('/'),
    });
    if (user) {
      list.push({
        id: 'act-social',
        group: 'NAVİGASYON',
        label: 'Sohbet & Arkadaş Ağı',
        meta: '/social',
        action: () => navigate('/social'),
      });
      list.push({
        id: 'act-profile',
        group: 'NAVİGASYON',
        label: `Profilim (${user.name})`,
        meta: '/profile',
        action: () => navigate(`/profile/${user._id}`),
      });
    } else {
      list.push({
        id: 'act-auth',
        group: 'NAVİGASYON',
        label: 'Giriş Yap / Kayıt Ol',
        meta: '/auth',
        action: () => navigate('/auth'),
      });
    }

    list.push({
      id: 'act-theme',
      group: 'SİSTEM',
      label: colorMode === 'dark' ? 'Açık Temaya Geç (Bone Paper)' : 'Koyu Temaya Geç (Obsidian)',
      meta: 'TEMA',
      action: () => toggleColorMode(),
    });

    if (currentTrack) {
      list.push({
        id: 'act-play-toggle',
        group: 'OYNATICI',
        label: isPlaying ? `Duraklat — ${currentTrack.title}` : `Oynat — ${currentTrack.title}`,
        meta: 'SPACE',
        action: () => togglePlay(),
      });
      list.push({
        id: 'act-fullscreen',
        group: 'OYNATICI',
        label: 'Tam Ekran Plak Modunu Aç',
        meta: 'Z = 3',
        action: () => setIsFullScreen(true),
      });
    }

    // 2. Projects
    for (const proj of projects) {
      list.push({
        id: `proj-${proj._id}`,
        group: 'PROJELER',
        label: proj.title,
        meta: `${proj.tracks?.length || 0} PARÇA`,
        keywords: `${proj.title} ${proj.description || ''}`,
        action: () => navigate(`/project/${proj._id}`),
      });
    }

    // 3. Tracks (instant play!)
    for (const proj of projects) {
      for (const tr of proj.tracks || []) {
        const metaStr = [proj.title, tr.bpm ? `${tr.bpm} BPM` : '', tr.musicalKey || '']
          .filter(Boolean)
          .join(' · ');
        list.push({
          id: `track-${tr._id}`,
          group: 'PARÇALAR (ANINDA ÇAL)',
          label: tr.title,
          meta: metaStr || 'ÇAL ▸',
          keywords: `${tr.title} ${proj.title} ${tr.musicalKey || ''} ${tr.bpm || ''}`,
          action: () => playTrack(tr, proj.tracks || [tr], proj),
        });
      }
    }

    // 4. Friends
    for (const fr of friends) {
      list.push({
        id: `friend-${fr._id}`,
        group: 'ARKADAŞLAR',
        label: fr.name,
        meta: 'SOHBET →',
        keywords: `${fr.name} ${fr.location || ''} ${fr.email || ''}`,
        action: () => navigate(`/social/${fr._id}`),
      });
    }

    const q = query.trim().toLowerCase();
    if (!q) return list.slice(0, 14);
    return list
      .filter((item) => {
        const hay = `${item.label} ${item.group} ${item.meta} ${item.keywords || ''}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 18);
  }, [
    user,
    projects,
    friends,
    query,
    colorMode,
    currentTrack,
    isPlaying,
    navigate,
    toggleColorMode,
    togglePlay,
    setIsFullScreen,
    playTrack,
  ]);

  const safeIdx = items.length > 0 ? Math.min(selectedIndex, items.length - 1) : 0;

  const executeItem = (item) => {
    if (!item) return;
    setIsOpen(false);
    item.action();
  };

  const handleInputKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (items.length > 0) setSelectedIndex((prev) => (prev + 1) % items.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (items.length > 0) setSelectedIndex((prev) => (prev - 1 + items.length) % items.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      executeItem(items[safeIdx]);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          data-studio-modal="true"
          className="cmd-palette-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1, transition: { duration: 0.16, ease: CAMERA_EASE } }}
          exit={{ opacity: 0, transition: { duration: 0.12, ease: EXIT_EASE } }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsOpen(false);
          }}
        >
          <motion.div
            className="cmd-palette-box"
            initial={{ opacity: 0, y: -14, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1, transition: { duration: 0.18, ease: CAMERA_EASE } }}
            exit={{ opacity: 0, y: -8, scale: 0.985, transition: { duration: 0.12, ease: EXIT_EASE } }}
          >
            <div className="cmd-palette-input-row">
              <span className="cmd-palette-prompt">&gt;_</span>
              <input
                ref={inputRef}
                type="text"
                className="cmd-palette-input"
                placeholder="PARÇA ÇAL, KLASÖR AÇ, ARKADAŞA GİT VEYA KOMUT YAZ..."
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSelectedIndex(0);
                }}
                onKeyDown={handleInputKeyDown}
              />
              <kbd className="cmd-palette-esc">ESC</kbd>
            </div>

            <div className="cmd-palette-list">
              {items.length === 0 ? (
                <div className="cmd-palette-empty">EŞLEŞEN KOMUT VEYA KAYIT BULUNAMADI.</div>
              ) : (
                items.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`cmd-palette-item ${idx === safeIdx ? 'is-selected' : ''}`}
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={() => executeItem(item)}
                  >
                    <span className="cmd-palette-group">{item.group}</span>
                    <span className="cmd-palette-label">{item.label}</span>
                    <span className="cmd-palette-meta">{item.meta}</span>
                  </button>
                ))
              )}
            </div>

            <div className="cmd-palette-footer">
              <span><kbd>↑↓</kbd> SEÇ</span>
              <span><kbd>↵</kbd> ÇALIŞTIR</span>
              <span><kbd>⌘K</kbd> KAPAT</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default CommandPalette;
