import { useContext, useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { PlayerContext } from '../context/PlayerContext';
import { AuthContext } from '../context/AuthContext';
import { formatUrl } from '../utils/formatUrl';
import { resolveArtistName } from '../utils/resolveArtistName';
import { useAudioAnalyser, useTransitionSound } from '../utils/audioEngine';
import ScalesMixer from './ScalesMixer';
import VinylDisc from './VinylDisc';
import './MusicPlayer.css';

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
    setIsFullScreen,
    playTrack,
    togglePlay,
    playNext,
    playPrev,
    toggleShuffle,
    cycleLoop,
    clearPlayer,
  } = useContext(PlayerContext);

  const { user } = useContext(AuthContext);
  const audioRef = useRef(null);

  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isZoomed, setIsZoomed] = useState(false);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [prevVolume, setPrevVolume] = useState(1);
  const [trackAnimKey, setTrackAnimKey] = useState(0);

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

  // User logged out
  useEffect(() => {
    if (!user) clearPlayer();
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
  }, [currentTrackId, playTransitionSound, getBandEnergy, setGain]);

  // Audio listeners
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onTimeUpdate = () => setCurrentTime(audio.currentTime);
    const onLoadedMetadata = () => {
      setDuration(audio.duration || 0);
      const effective = isMutedRef.current ? 0 : volumeRef.current;
      audio.volume = effective;
      audio.muted = isMutedRef.current || effective === 0;
    };
    const onEnded = () => {
      if (loopMode === 'one') {
        audio.currentTime = 0;
        audio.play().catch(() => {});
      } else {
        playNext();
      }
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('ended', onEnded);

    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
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
      if (audio && audio.duration && !isNaN(audio.duration) && audio.duration > 0) {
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

  // Seek handler with instant visual update
  const handleSeek = (e) => {
    if (!audioRef.current || !duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const width = rect.width;
    const newTime = Math.max(0, Math.min(duration, (clickX / width) * duration));
    audioRef.current.currentTime = newTime;
    setCurrentTime(newTime);
    const percent = (newTime / duration) * 100;
    if (scrubberFillRef.current) {
      scrubberFillRef.current.style.width = `${percent}%`;
    }
    if (fsScrubberFillRef.current) {
      fsScrubberFillRef.current.style.width = `${percent}%`;
    }
  };

  const currentCover = useMemo(() => {
    if (currentTrack?.coverImageUrl) return currentTrack.coverImageUrl;
    if (projectInfo?.coverImageUrl) return projectInfo.coverImageUrl;
    return null;
  }, [currentTrack, projectInfo]);

  const artistName = useMemo(() => {
    return resolveArtistName(currentTrack, projectInfo, user, 'BERAT');
  }, [currentTrack, projectInfo, user]);

  const [showQueue, setShowQueue] = useState(false);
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

  const trackIndex = useMemo(() => {
    if (!currentTrack || !trackList) return 0;
    return trackList.findIndex((t) => t._id === currentTrack._id);
  }, [currentTrack, trackList]);

  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;

  if (!currentTrack) return null;

  return (
    <>
      {/* Hidden Audio Element with CORS */}
      <audio ref={audioRef} preload="metadata" crossOrigin="anonymous" />

      {/* ----------------- 1. MINI BOTTOM DOCKED BAR (84px TITANIUM CONSOLE) ----------------- */}
      <div className="mini-player-bar">
        {/* Top-Border Laser Scrubber */}
        <div
          className="mini-laser-scrubber-track"
          onClick={handleSeek}
          title="İlerle"
        >
          <div
            ref={scrubberFillRef}
            className="mini-laser-scrubber-fill"
            style={{ width: `${progressPercent}%` }}
          >
            <div className="mini-laser-scrubber-thumb" />
          </div>
        </div>

        {/* Left: Track Title, 52px Cover & Digital Studio Time HUD */}
        <div
          className="mini-track-info"
          onClick={() => setIsFullScreen(true)}
          title="Tam ekran plak modunu aç"
        >
          <div className="mini-cover-wrap">
            {currentCover ? (
              <img src={formatUrl(currentCover)} alt="" className="mini-cover" />
            ) : (
              <div className="mini-cover-empty">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <circle cx="12" cy="12" r="10" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
              </div>
            )}
          </div>
          <div className="mini-titles">
            <span className="mini-title" title={currentTrack.title}>{currentTrack.title}</span>
            <div className="mini-artist-time-row">
              <span className="mini-artist" title={artistName}>{artistName}</span>
              <div className="mini-studio-time-badge" title="Çalma Süresi / Toplam Süre">
                <span className="mini-time-current">{fmt(currentTime)}</span>
                <span className="mini-time-divider">/</span>
                <span className="mini-time-total">{fmt(duration)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Center: Controls */}
        <div className="mini-controls-center" onClick={(e) => e.stopPropagation()}>
          <div className="mini-buttons">
            {/* Karışık Çalma (Shuffle) */}
            <button
              className={`mini-btn mini-btn-sub ${shuffled ? 'is-active' : ''}`}
              onClick={toggleShuffle}
              title={shuffled ? 'Karışık Çalma: Açık' : 'Karışık Çalma: Kapalı'}
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="16 3 21 3 21 8" />
                <line x1="4" y1="20" x2="21" y2="3" />
                <polyline points="21 16 21 21 16 21" />
                <line x1="15" y1="15" x2="21" y2="21" />
                <line x1="4" y1="4" x2="9" y2="9" />
              </svg>
            </button>

            {/* Önceki */}
            <button className="mini-btn mini-btn-nav" onClick={playPrev} title="Önceki Parça">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <path d="M6 6h2v12H6zm3.5 6l8.5 6V6z"/>
              </svg>
            </button>

            {/* Play / Pause */}
            <button
              className="mini-btn-play-matte"
              onClick={togglePlay}
              title={isPlaying ? 'Durdur' : 'Oynat'}
            >
              {isPlaying ? (
                <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/>
                </svg>
              ) : (
                <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" style={{ marginLeft: '2px' }}>
                  <path d="M8 5v14l11-7z"/>
                </svg>
              )}
            </button>

            {/* Sonraki */}
            <button className="mini-btn mini-btn-nav" onClick={playNext} title="Sonraki Parça">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z"/>
              </svg>
            </button>

            {/* 3-State Loop Mode (off -> all -> one) */}
            <button
              className={`mini-btn mini-btn-sub ${loopMode !== 'off' ? 'is-active' : ''}`}
              onClick={cycleLoop}
              title={
                loopMode === 'one'
                  ? 'Şarkı Tekrarı: 1 Şarkı'
                  : loopMode === 'all'
                  ? 'Liste Tekrarı: Tüm Liste'
                  : 'Tekrar: Kapalı'
              }
            >
              <div className="mini-loop-icon-wrap">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="17 1 21 5 17 9" />
                  <path d="M3 11V9a4 4 0 0 1 4-4h14" />
                  <polyline points="7 23 3 19 7 15" />
                  <path d="M21 13v2a4 4 0 0 1-4 4H3" />
                </svg>
                {loopMode === 'one' && (
                  <span className="mini-loop-badge">1</span>
                )}
              </div>
            </button>
          </div>
        </div>

        {/* Right Action Hub: Queue, Volume, Fullscreen */}
        <div className="mini-right-actions" onClick={(e) => e.stopPropagation()}>
          {/* Çalma Sırası (Queue Popover Toggle) */}
          <div className="mini-queue-anchor" ref={queueRef}>
            <button
              className={`mini-icon-action-btn ${showQueue ? 'is-active' : ''}`}
              onClick={() => setShowQueue((prev) => !prev)}
              title="Çalma Sırası"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="8" y1="6" x2="21" y2="6" />
                <line x1="8" y1="12" x2="21" y2="12" />
                <line x1="8" y1="18" x2="21" y2="18" />
                <line x1="3" y1="6" x2="3.01" y2="6" />
                <line x1="3" y1="12" x2="3.01" y2="12" />
                <line x1="3" y1="18" x2="3.01" y2="18" />
              </svg>
            </button>

            {/* Queue Popover Panel */}
            {showQueue && (
              <div className="mini-queue-popover">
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
              </div>
            )}
          </div>

          {/* Sound Bar / Volume Slider */}
          <div className="mini-volume-control">
            <button
              className="mini-volume-btn"
              onClick={toggleMute}
              title={isMuted || volume === 0 ? 'Sesi Aç (M)' : `Sesi Kapat (M) - %${Math.round((isMuted ? 0 : volume) * 100)}`}
            >
              <VolumeIcon isMuted={isMuted} volume={volume} size={16} />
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
                  background: `linear-gradient(to right, #ffffff ${(isMuted ? 0 : volume) * 100}%, rgba(255,255,255,0.18) ${(isMuted ? 0 : volume) * 100}%)`
                }}
              />
            </div>
          </div>

          {/* Fullscreen Plak Expand */}
          <button
            className="mini-fullscreen-icon-btn"
            onClick={() => setIsFullScreen(true)}
            title="Tam Ekran Plak Modu"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" />
            </svg>
          </button>
        </div>
      </div>

      {/* ----------------- 2. FULLSCREEN IMMERSIVE MODAL ----------------- */}
      {isFullScreen && (
        <div className="fullscreen-player-overlay">
          {/* Ambient Blurred Cover Atmosphere with transition */}
          {currentCover && (
            <div
              key={`ambient-${trackAnimKey}`}
              className="player-ambient-bg player-ambient-transition"
              style={{ backgroundImage: `url(${formatUrl(currentCover)})` }}
            />
          )}
          <div className="player-ambient-mesh" />

          {/* Top Bar */}
          <div className="player-top-bar">
            <div className="player-brand">
              <span>{currentTrack.title}</span>
            </div>
            <button
              className="player-minimize-btn"
              onClick={() => setIsFullScreen(false)}
              title="Kapat"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M18 6L6 18M6 6l12 12"/>
              </svg>
            </button>
          </div>

          {/* Main Stage */}
          <div className="player-main-stage">
            {/* Vinyl Record Turntable */}
            <VinylDisc
              coverUrl={currentCover}
              title={currentTrack.title}
              artist={artistName}
              isPlaying={isPlaying}
              isZoomed={isZoomed}
              trackKey={trackIndex >= 0 ? trackIndex : trackAnimKey}
              direction={direction}
              onZoomToggle={() => setIsZoomed((z) => !z)}
            />

            {/* Info, SVG ScalesMixer & Controls */}
            <div key={`details-${trackAnimKey}`} className="player-details-card player-details-transition">
              {/* Meta Row with ScalesMixer visualizer */}
              <div className="player-meta-row">
                <div className="player-track-titles">
                  <span className="player-track-artist">{artistName}</span>
                  <h1 className="player-track-title">{currentTrack.title}</h1>
                </div>
                <ScalesMixer
                  isPlaying={isPlaying}
                  getFrequencyData={getFrequencyData}
                />
              </div>

              {/* Interactive Scrubber Bar */}
              <div className="player-scrubber-section">
                <div className="player-progress-bar" onClick={handleSeek}>
                  <div
                    ref={fsScrubberFillRef}
                    className="player-progress-fill"
                    style={{ width: `${progressPercent}%` }}
                  >
                    <div className="player-progress-thumb" />
                  </div>
                </div>
                <div className="player-time-row">
                  <span>{fmt(currentTime)}</span>
                  <span>{fmt(duration)}</span>
                </div>
              </div>

              {/* Fullscreen Controls */}
              <div className="player-controls-row">
                {/* Shuffle */}
                <button
                  className={`player-btn ${shuffled ? 'is-active' : ''}`}
                  onClick={toggleShuffle}
                  title="Karışık Çal"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>
                  </svg>
                </button>

                {/* Prev */}
                <button
                  className="player-btn"
                  onClick={playPrev}
                  title="Önceki Şarkı"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M6 6h2v12H6zm3.5 6l8.5 6V6z"/>
                  </svg>
                </button>

                {/* Play / Pause Main */}
                <button
                  className="player-btn player-btn-main"
                  onClick={togglePlay}
                  title="Oynat / Durdur"
                >
                  {isPlaying ? (
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/>
                    </svg>
                  ) : (
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M8 5v14l11-7z"/>
                    </svg>
                  )}
                </button>

                {/* Next */}
                <button
                  className="player-btn"
                  onClick={playNext}
                  title="Sonraki Şarkı"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z"/>
                  </svg>
                </button>

                {/* Loop Mode */}
                <button
                  className={`player-btn ${loopMode !== 'off' ? 'is-active' : ''}`}
                  onClick={cycleLoop}
                  title="Tekrar Modu"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M17 1l4 4-4 4M3 11V9a4 4 0 0 1 4-4h14M7 23l-4-4 4-4M21 13v2a4 4 0 0 1-4 4H3"/>
                  </svg>
                  {loopMode === 'one' && <span className="loop-badge-one">1</span>}
                </button>
              </div>

              {/* Fullscreen Volume Sound Bar */}
              <div className="player-fullscreen-volume-row">
                <button
                  className="mini-volume-btn"
                  onClick={toggleMute}
                  title={isMuted || volume === 0 ? 'Sesi Aç (M)' : `Sesi Kapat (M) - %${Math.round((isMuted ? 0 : volume) * 100)}`}
                >
                  <VolumeIcon isMuted={isMuted} volume={volume} size={18} />
                </button>
                <div className="fullscreen-volume-slider-box">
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
                      background: `linear-gradient(to right, #ffffff ${(isMuted ? 0 : volume) * 100}%, rgba(255,255,255,0.18) ${(isMuted ? 0 : volume) * 100}%)`
                    }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Shortcuts Hints */}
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
        </div>
      )}
    </>
  );
};

export default GlobalAudioPlayer;
