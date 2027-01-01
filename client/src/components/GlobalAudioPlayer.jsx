import { useContext, useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { PlayerContext } from '../context/PlayerContext';
import { AuthContext } from '../context/AuthContext';
import { ThemeContext } from '../context/ThemeContext';
import { formatUrl } from '../utils/formatUrl';
import { resolveArtistName } from '../utils/resolveArtistName';
import { useAudioAnalyser, useTransitionSound } from '../utils/audioEngine';
import { CAMERA_EASE, EXIT_EASE, DURATIONS } from '../motion/motionConfig';
import ColorModeToggle from './ColorModeToggle';
import CinemaStandardStage from './players/CinemaStandardStage';
import IPodClassicPlayer from './players/IPodClassicPlayer';
import WalkmanPlayer from './players/WalkmanPlayer';
import DiscmanPlayer from './players/DiscmanPlayer';
import MiniDiscPlayer from './players/MiniDiscPlayer';
import api from '../api/axios';
import toast from 'react-hot-toast';
import './MusicPlayer.css';

const FULLSCREEN_MODES = [
  { id: 'standard', label: 'STANDART' },
  { id: 'ipod', label: 'iPOD' },
  { id: 'walkman', label: 'WALKMAN' },
  { id: 'discman', label: 'DISCMAN' },
  { id: 'minidisc', label: 'MINIDISC' },
];

function fmt(s) {
  if (!isFinite(s) || isNaN(s)) return '0:00';
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec < 10 ? '0' : ''}${sec}`;
}

const VolumeIcon = ({ isMuted, volume, size = 16 }) => {
  if (isMuted || volume === 0) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M11 5L6 9H2v6h4l5 4V5zM23 9l-6 6M17 9l6 6" />
      </svg>
    );
  }
  if (volume < 0.5) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M11 5L6 9H2v6h4l5 4V5zM15.54 8.46a5 5 0 0 1 0 7.07" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M11 5L6 9H2v6h4l5 4V5zM19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07" />
    </svg>
  );
};

export const GlobalAudioPlayer = () => {
  const {
    currentTrack,
    trackList,
    projectInfo,
    isPlaying,
    isFullScreen,
    loopMode,
    shuffled,
    direction,
    externalSeek,
    setIsFullScreen,
    playTrack,
    updateCurrentTrackData,
    togglePlay,
    playNext,
    playPrev,
    toggleShuffle,
    cycleLoop,
    clearPlayer,
  } = useContext(PlayerContext);

  const { user } = useContext(AuthContext);
  const { colorMode } = useContext(ThemeContext);
  const navigate = useNavigate();
  const audioRef = useRef(null);
  const prevUserRef = useRef(user);

  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isBuffering, setIsBuffering] = useState(false);
  const [showFsQueue, setShowFsQueue] = useState(false);
  const [playerSkin, setPlayerSkin] = useState(
    () => localStorage.getItem('projects_player_skin') || 'standard'
  );
  const [isIdleCinema, setIsIdleCinema] = useState(false);
  const idleTimerRef = useRef(null);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [prevVolume, setPrevVolume] = useState(1);
  const [trackAnimKey, setTrackAnimKey] = useState(0);
  const isSeekingRef = useRef(false);

  const volumeRef = useRef(1);
  const isMutedRef = useRef(false);

  const { getFrequencyData, getBandEnergy, setGain } = useAudioAnalyser(audioRef, 1);
  const playTransitionSound = useTransitionSound();

  // Unified Volume Application: Syncs both Web Audio GainNode & HTMLAudioElement instantaneously
  const applyVolume = useCallback((val) => {
    const target = isNaN(val) ? 1 : Math.max(0, Math.min(1, val));
    setVolume(target);
    const muted = target === 0;
    setIsMuted(muted);
    volumeRef.current = target;
    isMutedRef.current = muted;

    // Apply to Web Audio GainNode
    setGain(target);

    // Apply to HTML5 Audio Element without reloading/restarting
    if (audioRef.current) {
      audioRef.current.volume = target;
      audioRef.current.muted = muted;
    }
  }, [setGain]);

  const toggleMute = useCallback((e) => {
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    if (isMutedRef.current || volumeRef.current === 0) {
      const restored = prevVolume > 0 ? prevVolume : 0.8;
      applyVolume(restored);
    } else {
      setPrevVolume(volumeRef.current > 0 ? volumeRef.current : 0.8);
      applyVolume(0);
    }
  }, [prevVolume, applyVolume]);

  const handleVolumeChange = useCallback((e) => {
    e.stopPropagation();
    const val = parseFloat(e.target.value);
    applyVolume(val);
  }, [applyVolume]);

  // Clear player ONLY on actual logout transition (so guests on /shared/:token or /profile/:id CAN play!)
  useEffect(() => {
    if (prevUserRef.current && !user) {
      clearPlayer();
    }
    prevUserRef.current = user;
  }, [user, clearPlayer]);

  // Audio play/pause state
  useEffect(() => {
    if (audioRef.current) {
      if (isPlaying) {
        audioRef.current.play().catch((e) => console.log('Autoplay engellendi:', e));
      } else {
        audioRef.current.pause();
      }
    }
  }, [isPlaying]);

  // Track change & transition trigger (ONLY triggers when track ID or audio URL changes)
  const currentTrackId = currentTrack?._id || currentTrack?.audioUrl;
  useEffect(() => {
    if (audioRef.current && currentTrack) {
      const bassEnergy = getBandEnergy(0, 4);
      playTransitionSound(bassEnergy);
      audioRef.current.src = formatUrl(currentTrack.audioUrl);
      audioRef.current.load();

      // Ensure volume is strictly preserved across track reloads
      const effective = isMutedRef.current ? 0 : volumeRef.current;
      audioRef.current.volume = effective;
      audioRef.current.muted = isMutedRef.current || effective === 0;
      setGain(effective);

      setTrackAnimKey((k) => k + 1);
      if (isPlaying) {
        audioRef.current.play().catch((e) => console.log('Autoplay engellendi:', e));
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTrackId, playTransitionSound, getBandEnergy, setGain]);

  // Audio listeners (including buffering / waiting state)
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onTimeUpdate = () => {
      if (!isSeekingRef.current) {
        setCurrentTime(audio.currentTime);
      }
    };
    const onLoadedMetadata = () => {
      setDuration(audio.duration || 0);
      setIsBuffering(false);
      const effective = isMutedRef.current ? 0 : volumeRef.current;
      audio.volume = effective;
      audio.muted = isMutedRef.current || effective === 0;
    };
    const onWaiting = () => setIsBuffering(true);
    const onCanPlay = () => setIsBuffering(false);
    const onPlaying = () => setIsBuffering(false);
    const onEnded = () => {
      setIsBuffering(false);
      if (loopMode === 'one') {
        audio.currentTime = 0;
        audio.play().catch(() => {});
      } else {
        playNext();
      }
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('waiting', onWaiting);
    audio.addEventListener('canplay', onCanPlay);
    audio.addEventListener('playing', onPlaying);
    audio.addEventListener('ended', onEnded);

    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('waiting', onWaiting);
      audio.removeEventListener('canplay', onCanPlay);
      audio.removeEventListener('playing', onPlaying);
      audio.removeEventListener('ended', onEnded);
    };
  }, [loopMode, playNext]);

  // Keyboard Shortcuts (Space, Shift+Arrows, S, L, Mute, Volume Up/Down)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
      if (!currentTrack) return;

      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.code === 'ArrowRight' && e.shiftKey) {
        e.preventDefault();
        playNext();
      } else if (e.code === 'ArrowLeft' && e.shiftKey) {
        e.preventDefault();
        playPrev();
      } else if (e.code === 'KeyS' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        toggleShuffle();
      } else if (e.code === 'KeyL' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        cycleLoop();
      } else if (e.code === 'KeyM' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        toggleMute();
      } else if (e.code === 'ArrowUp' && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
        e.preventDefault();
        applyVolume(Math.min(1, (isMutedRef.current ? 0 : volumeRef.current) + 0.05));
      } else if (e.code === 'ArrowDown' && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
        e.preventDefault();
        applyVolume(Math.max(0, (isMutedRef.current ? 0 : volumeRef.current) - 0.05));
      } else if (e.code === 'Escape' && isFullScreen) {
        e.preventDefault();
        setIsFullScreen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentTrack, isFullScreen, togglePlay, playNext, playPrev, toggleShuffle, cycleLoop, toggleMute, applyVolume, setIsFullScreen]);

  const scrubberFillRef = useRef(null);
  const fsScrubberFillRef = useRef(null);

  // 60FPS / 120FPS Butter-Smooth Hardware Scrubber Engine
  useEffect(() => {
    let rafId;
    const updateSmoothScrubber = () => {
      const audio = audioRef.current;
      if (!isSeekingRef.current && audio && audio.duration && !isNaN(audio.duration) && audio.duration > 0) {
        const percent = Math.min(100, Math.max(0, (audio.currentTime / audio.duration) * 100));
        if (scrubberFillRef.current) {
          scrubberFillRef.current.style.width = `${percent}%`;
        }
        if (fsScrubberFillRef.current) {
          fsScrubberFillRef.current.style.width = `${percent}%`;
        }
      }
      if (isPlaying) {
        rafId = requestAnimationFrame(updateSmoothScrubber);
      }
    };

    if (isPlaying) {
      rafId = requestAnimationFrame(updateSmoothScrubber);
    }
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [isPlaying, duration]);

  // External seek requests (e.g. Synchronized Listening Session or timestamp jump)
  useEffect(() => {
    if (!externalSeek || !audioRef.current) return;
    const t = Math.max(0, Number(externalSeek.time) || 0);
    audioRef.current.currentTime = t;
    setCurrentTime(t);
  }, [externalSeek]);

  // Direct seek callback for WaveformScrubber & Studio Note pins
  const handleDirectSeek = useCallback((seconds) => {
    if (!audioRef.current) return;
    const safe = Math.max(0, Math.min(duration || seconds, seconds));
    audioRef.current.currentTime = safe;
    setCurrentTime(safe);
    if (duration > 0) {
      const pct = (safe / duration) * 100;
      if (scrubberFillRef.current) scrubberFillRef.current.style.width = `${pct}%`;
    }
  }, [duration]);

  const handleAddStudioNote = async (text) => {
    if (!user || !currentTrack?._id || !text?.trim()) return;
    if (String(currentTrack._id).startsWith('guest')) {
      toast.error('Stüdyo notları yalnızca kalıcı arşiv parçalarına eklenebilir.');
      return;
    }
    try {
      const { data: updatedNotes } = await api.post(`/api/tracks/${currentTrack._id}/notes`, {
        timestamp: currentTime,
        text: text.trim(),
      });
      updateCurrentTrackData({ _id: currentTrack._id, notes: updatedNotes });
      toast.success(`${fmt(currentTime)} anına stüdyo notu eklendi.`);
    } catch {
      // handled by axios interceptor
    }
  };

  // Auto-Hide Cinema Zen Mode after 3.8s idle in Standard Fullscreen while playing
  useEffect(() => {
    if (!isFullScreen || playerSkin !== 'standard' || !isPlaying || showFsQueue) {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      return;
    }
    const scheduleIdle = () => {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      idleTimerRef.current = setTimeout(() => setIsIdleCinema(true), 3800);
    };
    const wakeUp = () => {
      setIsIdleCinema(false);
      scheduleIdle();
    };
    scheduleIdle();
    window.addEventListener('pointermove', wakeUp);
    window.addEventListener('keydown', wakeUp);
    return () => {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      window.removeEventListener('pointermove', wakeUp);
      window.removeEventListener('keydown', wakeUp);
    };
  }, [isFullScreen, playerSkin, isPlaying, showFsQueue]);

  const handleDeleteStudioNote = async (noteId) => {
    if (!user || !currentTrack?._id) return;
    try {
      const { data: updatedNotes } = await api.delete(`/api/tracks/${currentTrack._id}/notes/${noteId}`);
      updateCurrentTrackData({ _id: currentTrack._id, notes: updatedNotes });
    } catch {
      // handled
    }
  };

  const handleChangePlayerSkin = (skinId) => {
    setPlayerSkin(skinId);
    localStorage.setItem('projects_player_skin', skinId);
  };

  // Click + Drag-to-Seek Scrubber Engine
  const seekAtClientX = useCallback((barEl, clientX) => {
    if (!audioRef.current || !duration || !barEl) return;
    const rect = barEl.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const newTime = ratio * duration;
    const percent = ratio * 100;
    if (scrubberFillRef.current) scrubberFillRef.current.style.width = `${percent}%`;
    if (fsScrubberFillRef.current) fsScrubberFillRef.current.style.width = `${percent}%`;
    setCurrentTime(newTime);
    return newTime;
  }, [duration]);

  const handleScrubStart = useCallback((e) => {
    if (!audioRef.current || !duration) return;
    e.preventDefault();
    const barEl = e.currentTarget;
    isSeekingRef.current = true;
    const initialTime = seekAtClientX(barEl, e.clientX);
    if (typeof initialTime === 'number') {
      audioRef.current.currentTime = initialTime;
    }

    const onMove = (moveEvt) => {
      const t = seekAtClientX(barEl, moveEvt.clientX);
      if (typeof t === 'number' && audioRef.current) {
        audioRef.current.currentTime = t;
      }
    };

    const onUp = (upEvt) => {
      const t = seekAtClientX(barEl, upEvt.clientX);
      if (typeof t === 'number' && audioRef.current) {
        audioRef.current.currentTime = t;
      }
      isSeekingRef.current = false;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }, [duration, seekAtClientX]);

  const currentCover = useMemo(() => {
    if (currentTrack?.coverImageUrl) return currentTrack.coverImageUrl;
    if (projectInfo?.coverImageUrl) return projectInfo.coverImageUrl;
    return null;
  }, [currentTrack, projectInfo]);

  const artistName = useMemo(() => {
    return resolveArtistName(currentTrack, projectInfo, user, 'BERAT');
  }, [currentTrack, projectInfo, user]);

  const artistId = useMemo(() => {
    if (currentTrack?.artist?._id) return currentTrack.artist._id;
    if (projectInfo?.artist?._id) return projectInfo.artist._id;
    return null;
  }, [currentTrack, projectInfo]);

  const projectId = useMemo(() => {
    if (projectInfo?._id) return projectInfo._id;
    if (typeof currentTrack?.project === 'string') return currentTrack.project;
    if (currentTrack?.project?._id) return currentTrack.project._id;
    return null;
  }, [currentTrack, projectInfo]);

  const handleNavigateArtist = (e) => {
    if (!artistId) return;
    e.stopPropagation();
    setIsFullScreen(false);
    setShowFsQueue(false);
    navigate(`/profile/${artistId}`);
  };

  const handleNavigateProject = (e) => {
    if (!projectId) return;
    e.stopPropagation();
    setIsFullScreen(false);
    setShowFsQueue(false);
    navigate(`/project/${projectId}`);
  };

  const [showQueue, setShowQueue] = useState(false);
  const [miniHoverRatio, setMiniHoverRatio] = useState(null);
  const queueRef = useRef(null);

  useEffect(() => {
    if (!showQueue) return;
    const handleClickOutside = (e) => {
      if (queueRef.current && !queueRef.current.contains(e.target)) {
        setShowQueue(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showQueue]);

  const effectiveIdleZen = Boolean(
    isFullScreen && playerSkin === 'standard' && isPlaying && !showFsQueue && isIdleCinema
  );

  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <>
      {/* Hidden Audio Element with CORS (always mounted so ref stays stable) */}
      <audio ref={audioRef} preload="metadata" crossOrigin="anonymous" />

      {/* ----------------- 1. SLEEK STANDARD BOTTOM PLAYBACK BAR ----------------- */}
      <AnimatePresence>
        {currentTrack && (
          <motion.div
            key="mini-player-dock"
            className="mini-player-bar is-sleek-bar"
            initial={{ y: 88, opacity: 0 }}
            animate={{ y: 0, opacity: 1, transition: { duration: 0.24, ease: CAMERA_EASE } }}
            exit={{ y: 88, opacity: 0, transition: { duration: 0.18, ease: EXIT_EASE } }}
          >
        {/* LEFT: Track Cover + Title & Artist */}
        <div
          className="sleek-bar-left"
          onClick={() => setIsFullScreen(true)}
          title="Tam ekran oynatıcıyı aç"
        >
          <div className="sleek-cover-box">
            {currentCover ? (
              <img src={formatUrl(currentCover)} alt="" className="mini-cover" />
            ) : (
              <div className="mini-cover-empty">♪</div>
            )}
          </div>
          <div className="sleek-title-stack">
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={`mini-title-${trackAnimKey}`}
                className="sleek-track-title"
                title={currentTrack.title}
                initial={{ opacity: 0, x: direction === 'prev' ? -10 : 10 }}
                animate={{ opacity: 1, x: 0, transition: { duration: 0.16, ease: CAMERA_EASE } }}
                exit={{ opacity: 0, x: direction === 'prev' ? 8 : -8, transition: { duration: 0.1, ease: EXIT_EASE } }}
              >
                {currentTrack.title}
              </motion.span>
            </AnimatePresence>
            <span
              className={`sleek-track-artist ${artistId ? 'is-clickable' : ''}`}
              title={artistId ? `${artistName} profiline git` : artistName}
              onClick={artistId ? handleNavigateArtist : undefined}
            >
              {artistName}
            </span>
          </div>
        </div>

        {/* CENTER: Transport (Prev · Play · Next) + Wide Inline Scrubber */}
        <div className="sleek-bar-center" onClick={(e) => e.stopPropagation()}>
          <div className="sleek-transport-group">
            <button className="sleek-icon-btn" onClick={playPrev} title="Önceki Parça">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <path d="M6 6h2v12H6zm3.5 6l8.5 6V6z"/>
              </svg>
            </button>

            <button
              className={`sleek-play-btn ${isPlaying ? 'is-playing' : ''}`}
              onClick={togglePlay}
              title={isBuffering ? 'Yükleniyor...' : isPlaying ? 'Durdur' : 'Oynat'}
            >
              {isBuffering ? (
                <span className="player-btn-buffer-spin" />
              ) : isPlaying ? (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/>
                </svg>
              ) : (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" style={{ marginLeft: '2px' }}>
                  <path d="M8 5v14l11-7z"/>
                </svg>
              )}
            </button>

            <button className="sleek-icon-btn" onClick={playNext} title="Sonraki Parça">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z"/>
              </svg>
            </button>
          </div>

          <div className="sleek-scrubber-row">
            <span className="sleek-time-label">{fmt(currentTime)}</span>
            <div
              className="sleek-scrubber-track"
              onPointerDown={handleScrubStart}
              onPointerMove={(e) => {
                if (!duration) return;
                const rect = e.currentTarget.getBoundingClientRect();
                setMiniHoverRatio(Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)));
              }}
              onPointerLeave={() => setMiniHoverRatio(null)}
              title="İlerle / Sürükle"
            >
              <div className="sleek-scrubber-rail">
                <div
                  ref={scrubberFillRef}
                  className="sleek-scrubber-fill"
                  style={{ width: `${progressPercent}%` }}
                >
                  <span className="sleek-scrubber-knob" />
                </div>
              </div>
              {miniHoverRatio !== null && duration > 0 && (
                <span
                  className="mini-scrubber-hover-badge"
                  style={{ left: `${miniHoverRatio * 100}%` }}
                >
                  {fmt(miniHoverRatio * duration)}
                </span>
              )}
            </div>
            <span className="sleek-time-label">{fmt(duration)}</span>
          </div>
        </div>

        {/* RIGHT: Shuffle · Repeat · Queue · Volume · Stage Expand */}
        <div className="sleek-bar-right" onClick={(e) => e.stopPropagation()}>
          <button
            className={`sleek-icon-btn ${shuffled ? 'is-active' : ''}`}
            onClick={toggleShuffle}
            title={shuffled ? 'Karışık: Açık' : 'Karışık: Kapalı'}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square">
              <polyline points="16 3 21 3 21 8" />
              <line x1="4" y1="20" x2="21" y2="3" />
              <polyline points="21 16 21 21 16 21" />
              <line x1="15" y1="15" x2="21" y2="21" />
              <line x1="4" y1="4" x2="9" y2="9" />
            </svg>
          </button>

          <button
            className={`sleek-icon-btn ${loopMode !== 'off' ? 'is-active' : ''}`}
            onClick={cycleLoop}
            title={loopMode === 'one' ? 'Tekrar: 1 Parça' : loopMode === 'all' ? 'Tekrar: Tüm Liste' : 'Tekrar: Kapalı'}
          >
            <div className="mini-loop-icon-wrap">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square">
                <polyline points="17 1 21 5 17 9" />
                <path d="M3 11V9a4 4 0 0 1 4-4h14" />
                <polyline points="7 23 3 19 7 15" />
                <path d="M21 13v2a4 4 0 0 1-4 4H3" />
              </svg>
              {loopMode === 'one' && <span className="mini-loop-badge">1</span>}
            </div>
          </button>

          {/* Queue Popover */}
          <div className="mini-queue-anchor" ref={queueRef}>
            <button
              className={`sleek-queue-btn ${showQueue ? 'is-active' : ''}`}
              onClick={() => setShowQueue((prev) => !prev)}
              title="Çalma Sırası"
            >
              SIRA ({trackList.length})
            </button>

            {/* Queue Popover Panel */}
            <AnimatePresence>
              {showQueue && (
                <motion.div
                  className="mini-queue-popover"
                  initial={{ opacity: 0, y: 12, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1, transition: { duration: DURATIONS.drawerIn, ease: CAMERA_EASE } }}
                  exit={{ opacity: 0, y: 8, scale: 0.98, transition: { duration: DURATIONS.drawerOut, ease: EXIT_EASE } }}
                >
                  <div className="mini-queue-header">
                    <span className="mini-queue-title">Çalma Sırası</span>
                    <span className="mini-queue-count">{trackList.length} Parça</span>
                  </div>

                  <div className="mini-queue-list">
                    {trackList.length === 0 ? (
                      <div className="mini-queue-empty">Sırada parça yok</div>
                    ) : (
                      trackList.map((t, idx) => {
                        const isCurrent = t._id === currentTrack?._id;
                        return (
                          <div
                            key={t._id || idx}
                            className={`mini-queue-item ${isCurrent ? 'is-current' : ''}`}
                            onClick={() => {
                              playTrack(t, trackList, projectInfo);
                              setShowQueue(false);
                            }}
                          >
                            <span className="mini-queue-num">{idx + 1}</span>
                            <div className="mini-queue-item-info">
                              <span className="mini-queue-item-title">{t.title}</span>
                              <span className="mini-queue-item-artist">
                                {resolveArtistName(null, projectInfo, null, artistName)}
                              </span>
                            </div>
                            {isCurrent && isPlaying && (
                              <span className="mini-queue-playing-tag">ÇALIYOR</span>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Sound Bar / Volume Slider */}
          <div className="mini-volume-control">
            <button
              className="mini-volume-btn"
              onClick={toggleMute}
              title={isMuted || volume === 0 ? 'Sesi Aç (M)' : `Sesi Kapat (M) - %${Math.round((isMuted ? 0 : volume) * 100)}`}
            >
              <VolumeIcon isMuted={isMuted} volume={volume} size={15} />
            </button>
            <div className="mini-volume-slider-box">
              <input
                type="range"
                min="0"
                max="1"
                step="0.01"
                value={isMuted ? 0 : volume}
                onChange={handleVolumeChange}
                onInput={handleVolumeChange}
                className="mini-volume-slider"
                title={`Ses: %${Math.round((isMuted ? 0 : volume) * 100)}`}
                style={{
                  background: `linear-gradient(to right, var(--accent-color) ${(isMuted ? 0 : volume) * 100}%, var(--slider-track) ${(isMuted ? 0 : volume) * 100}%)`
                }}
              />
            </div>
          </div>

          {/* Fullscreen Mode Expand */}
          <button
            className="sleek-expand-btn"
            onClick={() => setIsFullScreen(true)}
            title="Tam Ekran & Retro Cihaz Modları"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square">
              <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
            </svg>
          </button>
        </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ----------------- 2. FULLSCREEN IMMERSIVE MODAL (Z = 3 DEPTH) ----------------- */}
      <AnimatePresence>
        {currentTrack && isFullScreen && (
          <motion.div
            key="fullscreen-vinyl-stage"
            className={`fullscreen-player-overlay ${playerSkin === 'standard' ? 'is-cinema-standard' : ''} ${effectiveIdleZen ? 'is-zen-idle' : ''}`}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1, transition: { duration: 0.27, ease: CAMERA_EASE } }}
            exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.19, ease: EXIT_EASE } }}
          >
          {/* Ambient Cover Atmosphere (used by retro hardware modes; CinemaStandard renders its own dynamic color room) */}
          {playerSkin !== 'standard' && (
            <>
              {currentCover && (
                <div
                  key={`ambient-${trackAnimKey}`}
                  className="player-ambient-bg player-ambient-transition"
                  style={{ backgroundImage: `url(${formatUrl(currentCover)})` }}
                />
              )}
              <div className="player-ambient-mesh" />
            </>
          )}

          {/* Top Bar */}
          <div className="player-top-bar">
            <div className="player-brand">
              <span>[PROJECTS]</span>
              {projectInfo?.title && (
                <>
                  <span>//</span>
                  <button
                    type="button"
                    className={`player-brand-link ${projectId ? 'is-clickable' : ''}`}
                    onClick={projectId ? handleNavigateProject : undefined}
                    title={projectId ? 'Projeye Git' : undefined}
                  >
                    {projectInfo.title}
                  </button>
                </>
              )}
            </div>

            {/* 5-Mode Fullscreen Player Switcher: STANDART | iPOD | WALKMAN | DISCMAN | MINIDISC */}
            <nav className="player-mode-switcher" aria-label="Oynatıcı Görünüm Modu">
              {FULLSCREEN_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={`player-mode-tab ${playerSkin === m.id ? 'is-active' : ''}`}
                  onClick={() => handleChangePlayerSkin(m.id)}
                >
                  {m.label}
                </button>
              ))}
            </nav>

            <div className="player-top-actions">
              <ColorModeToggle compact />
              <button
                type="button"
                className={`player-fs-queue-btn ${showFsQueue ? 'is-active' : ''}`}
                onClick={() => setShowFsQueue((prev) => !prev)}
                title="Çalma Sırası"
              >
                SIRA ({trackList.length})
              </button>
              <button
                className="player-minimize-btn"
                onClick={() => {
                  setShowFsQueue(false);
                  setIsFullScreen(false);
                }}
                title="Kapat (Esc)"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square">
                  <path d="M18 6L6 18M6 6l12 12"/>
                </svg>
              </button>
            </div>
          </div>

          {/* Fullscreen Slide-Over Queue Drawer */}
          <AnimatePresence>
            {showFsQueue && (
              <motion.div
                className="player-fs-queue-drawer"
                initial={{ opacity: 0, x: 28 }}
                animate={{ opacity: 1, x: 0, transition: { duration: DURATIONS.drawerIn, ease: CAMERA_EASE } }}
                exit={{ opacity: 0, x: 24, transition: { duration: DURATIONS.drawerOut, ease: EXIT_EASE } }}
              >
                <div className="mini-queue-header">
                  <span className="mini-queue-title">ÇALMA SIRASI</span>
                  <span className="mini-queue-count">{trackList.length} PARÇA</span>
                </div>
                <div className="mini-queue-list">
                  {trackList.length === 0 ? (
                    <div className="mini-queue-empty">SIRADA PARÇA YOK</div>
                  ) : (
                    trackList.map((t, idx) => {
                      const isCurrent = t._id === currentTrack?._id;
                      return (
                        <div
                          key={t._id || idx}
                          className={`mini-queue-item ${isCurrent ? 'is-current' : ''}`}
                          onClick={() => playTrack(t, trackList, projectInfo)}
                        >
                          <span className="mini-queue-num">{String(idx + 1).padStart(2, '0')}</span>
                          <div className="mini-queue-item-info">
                            <span className="mini-queue-item-title">{t.title}</span>
                            <span className="mini-queue-item-artist">
                              {resolveArtistName(t, projectInfo, null, artistName)}
                            </span>
                          </div>
                          {isCurrent && isPlaying && (
                            <span className="mini-queue-playing-tag">ÇALIYOR</span>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Main Stage — 5 Switchable Player Modes */}
          <div className="player-main-stage">
            <AnimatePresence mode="wait" initial={false}>
              {playerSkin === 'ipod' ? (
                <motion.div
                  key="skin-ipod"
                  style={{ width: '100%', display: 'flex', justifyContent: 'center' }}
                  initial={{ opacity: 0, scale: 0.96, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0, transition: { duration: 0.22, ease: CAMERA_EASE } }}
                  exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.14, ease: EXIT_EASE } }}
                >
                  <IPodClassicPlayer
                    currentTrack={currentTrack}
                    trackList={trackList}
                    projectInfo={projectInfo}
                    currentCover={currentCover}
                    artistName={artistName}
                    isPlaying={isPlaying}
                    currentTime={currentTime}
                    duration={duration}
                    volume={volume}
                    isMuted={isMuted}
                    shuffled={shuffled}
                    loopMode={loopMode}
                    onTogglePlay={togglePlay}
                    onPlayNext={playNext}
                    onPlayPrev={playPrev}
                    onPlayTrack={playTrack}
                    onSeek={handleDirectSeek}
                    onVolumeChange={applyVolume}
                    onToggleShuffle={toggleShuffle}
                    onCycleLoop={cycleLoop}
                  />
                </motion.div>
              ) : playerSkin === 'walkman' ? (
                <motion.div
                  key="skin-walkman"
                  style={{ width: '100%', display: 'flex', justifyContent: 'center' }}
                  initial={{ opacity: 0, scale: 0.96, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0, transition: { duration: 0.22, ease: CAMERA_EASE } }}
                  exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.14, ease: EXIT_EASE } }}
                >
                  <WalkmanPlayer
                    currentTrack={currentTrack}
                    trackList={trackList}
                    projectInfo={projectInfo}
                    currentCover={currentCover}
                    artistName={artistName}
                    isPlaying={isPlaying}
                    currentTime={currentTime}
                    duration={duration}
                    volume={volume}
                    isMuted={isMuted}
                    onTogglePlay={togglePlay}
                    onPlayNext={playNext}
                    onPlayPrev={playPrev}
                    onPlayTrack={playTrack}
                    onSeek={handleDirectSeek}
                    onVolumeChange={applyVolume}
                  />
                </motion.div>
              ) : playerSkin === 'discman' ? (
                <motion.div
                  key="skin-discman"
                  style={{ width: '100%', display: 'flex', justifyContent: 'center' }}
                  initial={{ opacity: 0, scale: 0.96, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0, transition: { duration: 0.22, ease: CAMERA_EASE } }}
                  exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.14, ease: EXIT_EASE } }}
                >
                  <DiscmanPlayer
                    currentTrack={currentTrack}
                    trackList={trackList}
                    projectInfo={projectInfo}
                    currentCover={currentCover}
                    artistName={artistName}
                    isPlaying={isPlaying}
                    currentTime={currentTime}
                    duration={duration}
                    volume={volume}
                    isMuted={isMuted}
                    shuffled={shuffled}
                    loopMode={loopMode}
                    onTogglePlay={togglePlay}
                    onPlayNext={playNext}
                    onPlayPrev={playPrev}
                    onPlayTrack={playTrack}
                    onSeek={handleDirectSeek}
                    onVolumeChange={applyVolume}
                    onToggleShuffle={toggleShuffle}
                    onCycleLoop={cycleLoop}
                  />
                </motion.div>
              ) : playerSkin === 'minidisc' ? (
                <motion.div
                  key="skin-minidisc"
                  style={{ width: '100%', display: 'flex', justifyContent: 'center' }}
                  initial={{ opacity: 0, scale: 0.96, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0, transition: { duration: 0.22, ease: CAMERA_EASE } }}
                  exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.14, ease: EXIT_EASE } }}
                >
                  <MiniDiscPlayer
                    currentTrack={currentTrack}
                    trackList={trackList}
                    projectInfo={projectInfo}
                    currentCover={currentCover}
                    artistName={artistName}
                    isPlaying={isPlaying}
                    currentTime={currentTime}
                    duration={duration}
                    volume={volume}
                    isMuted={isMuted}
                    shuffled={shuffled}
                    loopMode={loopMode}
                    getFrequencyData={getFrequencyData}
                    onTogglePlay={togglePlay}
                    onPlayNext={playNext}
                    onPlayPrev={playPrev}
                    onPlayTrack={playTrack}
                    onSeek={handleDirectSeek}
                    onVolumeChange={applyVolume}
                    onToggleShuffle={toggleShuffle}
                    onCycleLoop={cycleLoop}
                  />
                </motion.div>
              ) : (
                <motion.div
                  key="skin-standard"
                  style={{ position: 'absolute', inset: 0 }}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1, transition: { duration: 0.24, ease: CAMERA_EASE } }}
                  exit={{ opacity: 0, transition: { duration: 0.14, ease: EXIT_EASE } }}
                >
                  <CinemaStandardStage
                    currentTrack={currentTrack}
                    trackList={trackList}
                    projectInfo={projectInfo}
                    currentCover={currentCover}
                    artistName={artistName}
                    artistId={artistId}
                    isPlaying={isPlaying}
                    isBuffering={isBuffering}
                    currentTime={currentTime}
                    duration={duration}
                    volume={volume}
                    isMuted={isMuted}
                    shuffled={shuffled}
                    loopMode={loopMode}
                    direction={direction}
                    trackAnimKey={trackAnimKey}
                    user={user}
                    colorMode={colorMode}
                    isIdleCinema={effectiveIdleZen}
                    getBandEnergy={getBandEnergy}
                    onTogglePlay={togglePlay}
                    onPlayNext={playNext}
                    onPlayPrev={playPrev}
                    onPlayTrack={playTrack}
                    onSeek={handleDirectSeek}
                    onVolumeChange={applyVolume}
                    onToggleMute={toggleMute}
                    onToggleShuffle={toggleShuffle}
                    onCycleLoop={cycleLoop}
                    onNavigateArtist={handleNavigateArtist}
                    onToggleQueue={() => setShowFsQueue((prev) => !prev)}
                    showFsQueue={showFsQueue}
                    onCloseFullscreen={() => {
                      setShowFsQueue(false);
                      setIsFullScreen(false);
                    }}
                    onAddNote={handleAddStudioNote}
                    onDeleteNote={handleDeleteStudioNote}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Bottom Shortcuts Hints (Retro Hardware Modes Only) */}
          {playerSkin !== 'standard' && (
            <div className="player-bottom-hints">
              <div className="player-shortcuts-hint">
                <span><kbd>SPACE</kbd> Oynat / Durdur</span>
                <span><kbd>SHIFT + ← / →</kbd> Sonraki / Önceki</span>
                <span><kbd>↑ / ↓</kbd> Ses Seviyesi</span>
                <span><kbd>M</kbd> Ses Kapat / Aç</span>
                <span><kbd>S</kbd> Karışık</span>
                <span><kbd>L</kbd> Tekrar</span>
              </div>
            </div>
          )}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};

export default GlobalAudioPlayer;
