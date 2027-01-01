import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { formatUrl } from '../../utils/formatUrl';
import { CAMERA_EASE, EXIT_EASE } from '../../motion/motionConfig';
import { extractCoverPalette, DEFAULT_CINEMA_PALETTE } from '../../utils/extractCoverPalette';
import WaveformScrubber from '../WaveformScrubber';
import './CinemaStandardStage.css';

function fmt(s) {
  if (!isFinite(s) || isNaN(s) || s < 0) return '0:00';
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec < 10 ? '0' : ''}${sec}`;
}

function inferFormat(url) {
  if (!url) return 'AUDIO';
  const clean = String(url).split('?')[0].toLowerCase();
  if (clean.endsWith('.wav')) return 'WAV';
  if (clean.endsWith('.flac')) return 'FLAC';
  if (clean.endsWith('.m4a') || clean.endsWith('.aac')) return 'AAC';
  if (clean.endsWith('.ogg')) return 'OGG';
  if (clean.endsWith('.mp3')) return 'MP3';
  return 'AUDIO';
}

/**
 * [PROJECTS] Cinema Standard Stage — 4-Layer Twist:
 *  1. Live pixel-extracted adaptive cover color room + Web Audio sub-bass breathing aura
 *  2. Monumental centered cover with physical 3D cursor tilt + click-to-flip 180° Record Sleeve Back
 *     (reveals Tracklist, Technical Credits, and Timestamped @MM:SS Studio Notes cleanly on the back!)
 *  3. Recessed Z-depth Prev / Next ghost sleeves floating in dark periphery (click to glide!)
 *  4. Whisper-clean bottom waveform dock + Auto-Fade Cinema Immersion Mode when idle
 */
export const CinemaStandardStage = ({
  currentTrack,
  trackList = [],
  projectInfo,
  currentCover,
  artistName,
  artistId,
  isPlaying,
  isBuffering,
  currentTime,
  duration,
  volume,
  isMuted,
  shuffled,
  loopMode,
  direction,
  trackAnimKey,
  user,
  colorMode,
  isIdleCinema,
  getBandEnergy,
  onTogglePlay,
  onPlayNext,
  onPlayPrev,
  onPlayTrack,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onToggleShuffle,
  onCycleLoop,
  onNavigateArtist,
  onToggleQueue,
  showFsQueue,
  onCloseFullscreen,
  onAddNote,
  onDeleteNote,
}) => {
  const [palette, setPalette] = useState(DEFAULT_CINEMA_PALETTE);
  const [isFlipped, setIsFlipped] = useState(false);
  const [backTab, setBackTab] = useState('tracks'); // 'tracks' | 'notes'
  const [noteInput, setNoteInput] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  const auraRef = useRef(null);
  const sleeveTiltRef = useRef(null);
  const sheenRef = useRef(null);
  const smoothBassRef = useRef(0);

  const resolvedCover = currentCover ? formatUrl(currentCover) : null;

  // 1. Extract live color palette directly from cover pixels
  useEffect(() => {
    let active = true;
    extractCoverPalette(resolvedCover).then((pal) => {
      if (active) setPalette(pal);
    });
    return () => {
      active = false;
    };
  }, [resolvedCover]);

  const resetTilt = () => {
    if (sleeveTiltRef.current) {
      sleeveTiltRef.current.style.transform = 'rotateX(0deg) rotateY(0deg)';
    }
    if (sheenRef.current) {
      sheenRef.current.style.opacity = '0';
    }
  };

  const flipSleeve = (nextFlipped, tab) => {
    resetTilt();
    if (tab) setBackTab(tab);
    setIsFlipped(nextFlipped);
  };

  // 2. 60fps Sub-Bass (20-80Hz) Breathing Aura — pure DOM mutation, zero React re-renders
  useEffect(() => {
    let rafId = 0;
    const tick = () => {
      let target = 0;
      if (isPlaying && typeof getBandEnergy === 'function') {
        target = Math.min(1, getBandEnergy(0, 6) * 1.15);
      }
      smoothBassRef.current += (target - smoothBassRef.current) * (target > smoothBassRef.current ? 0.28 : 0.1);
      const b = smoothBassRef.current;

      if (auraRef.current) {
        const scale = 1 + b * 0.16;
        const op = 0.34 + b * 0.44;
        auraRef.current.style.transform = `translate(-50%, -50%) scale(${scale.toFixed(3)})`;
        auraRef.current.style.opacity = op.toFixed(3);
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, getBandEnergy]);

  // 3. Physical 3D Cursor Micro-Tilt & Paper Specular Sheen
  const handleSleevePointerMove = (e) => {
    if (isFlipped || !sleeveTiltRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2; // -1..1
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2; // -1..1
    const rotY = nx * 7.5;
    const rotX = -ny * 7.5;
    sleeveTiltRef.current.style.transform = `rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg)`;
    if (sheenRef.current) {
      const gx = ((e.clientX - rect.left) / rect.width) * 100;
      const gy = ((e.clientY - rect.top) / rect.height) * 100;
      sheenRef.current.style.background = `radial-gradient(circle at ${gx}% ${gy}%, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.04) 38%, transparent 72%)`;
      sheenRef.current.style.opacity = '1';
    }
  };

  const handleSleevePointerLeave = () => {
    if (sleeveTiltRef.current) {
      sleeveTiltRef.current.style.transform = 'rotateX(0deg) rotateY(0deg)';
    }
    if (sheenRef.current) {
      sheenRef.current.style.opacity = '0';
    }
  };

  const handleSubmitNote = async (e) => {
    e.preventDefault();
    if (!noteInput.trim() || savingNote || !onAddNote) return;
    setSavingNote(true);
    try {
      await onAddNote(noteInput.trim());
      setNoteInput('');
    } finally {
      setSavingNote(false);
    }
  };

  // Neighboring ghost sleeves in the queue
  const trackIndex = trackList.findIndex((t) => t._id === currentTrack?._id);
  const prevTrack =
    trackList.length > 1
      ? trackList[(trackIndex - 1 + trackList.length) % trackList.length]
      : null;
  const nextTrack =
    trackList.length > 1
      ? trackList[(trackIndex + 1) % trackList.length]
      : null;

  const prevCover = prevTrack?.coverImageUrl || projectInfo?.coverImageUrl || null;
  const nextCover = nextTrack?.coverImageUrl || projectInfo?.coverImageUrl || null;

  const isLight = colorMode === 'light';
  const stageStyle = {
    '--cinema-room': isLight ? palette.roomLight : palette.roomDark,
    '--cinema-glow': isLight ? palette.glowLight : palette.glowDark,
    '--cinema-accent': palette.accent || 'var(--accent-color)',
  };

  const notes = currentTrack?.notes || [];
  const monogram = (currentTrack?.title || artistName || 'P').trim().charAt(0).toUpperCase();

  return (
    <div className={`cinema-stage-root ${isIdleCinema && !isFlipped ? 'is-zen' : ''}`} style={stageStyle}>
      {/* Living Dynamic Color Atmosphere + Sub-Bass Breathing Halo */}
      <div className="cinema-room-backdrop" />
      <div ref={auraRef} className="cinema-bass-aura" />

      {/* Center Gallery Stage with Recessed Prev / Next Ghost Sleeves */}
      <div className="cinema-center-arena">
        {/* Left Ghost Sleeve (Previous Track) */}
        {prevTrack && prevTrack._id !== currentTrack?._id && (
          <button
            type="button"
            className="cinema-ghost-sleeve is-prev"
            onClick={() => {
              setIsFlipped(false);
              onPlayPrev();
            }}
            title={`Önceki: ${prevTrack.title}`}
          >
            <div className="cinema-ghost-art-wrap">
              {prevCover ? (
                <img src={formatUrl(prevCover)} alt="" />
              ) : (
                <span>{prevTrack.title?.charAt(0) || '‹'}</span>
              )}
            </div>
            <span className="cinema-ghost-label">← {prevTrack.title}</span>
          </button>
        )}

        {/* Monumental Centered 3D Flippable Cover Sleeve */}
        <div
          className="cinema-sleeve-perspective"
          onPointerMove={handleSleevePointerMove}
          onPointerLeave={handleSleevePointerLeave}
        >
          <div ref={sleeveTiltRef} className="cinema-sleeve-tilt-layer">
            <div className={`cinema-sleeve-flipper ${isFlipped ? 'is-flipped' : ''}`}>
              {/* FRONT FACE — 100% Pure, Monumental Album Cover */}
              <div
                className="cinema-sleeve-face is-front"
                onClick={() => flipSleeve(true)}
                title="Arka yüzü (parça listesi & stüdyo notları) çevirmek için tıkla"
              >
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={`cinema-cover-${trackAnimKey}-${resolvedCover || 'none'}`}
                    className="cinema-front-motion"
                    initial={{ opacity: 0, x: direction === 'prev' ? -22 : 22, scale: 0.985 }}
                    animate={{ opacity: 1, x: 0, scale: 1, transition: { duration: 0.26, ease: CAMERA_EASE } }}
                    exit={{ opacity: 0, x: direction === 'prev' ? 18 : -18, transition: { duration: 0.14, ease: EXIT_EASE } }}
                  >
                    {resolvedCover ? (
                      <img
                        src={resolvedCover}
                        alt={currentTrack?.title || ''}
                        className="cinema-front-img"
                        draggable={false}
                      />
                    ) : (
                      <div className="cinema-front-empty">
                        <span className="cinema-front-monogram">{monogram}</span>
                        <span className="cinema-front-empty-lbl">{currentTrack?.title}</span>
                      </div>
                    )}
                  </motion.div>
                </AnimatePresence>

                {/* Specular paper/glass sheen on hover */}
                <div ref={sheenRef} className="cinema-front-sheen" />

                {/* Whisper flip cue only visible on hover */}
                <span className="cinema-flip-whisper">ARKA YÜZ ↻</span>
              </div>

              {/* BACK FACE — Archival Record Sleeve Back (Tracklist + Liner Notes + Studio Pins) */}
              <div className="cinema-sleeve-face is-back" onClick={(e) => e.stopPropagation()}>
                <div className="cinema-back-header">
                  <div className="cinema-back-title-group">
                    <span className="cinema-back-kicker">
                      {projectInfo?.title || 'ARCHIVE SLEEVE'} // SIDE A
                    </span>
                    <span className="cinema-back-track-name">{currentTrack?.title}</span>
                  </div>
                  <button
                    type="button"
                    className="cinema-back-flip-btn"
                    onClick={() => setIsFlipped(false)}
                    title="Kapağa Dön"
                  >
                    KAPAK ↻
                  </button>
                </div>

                {/* Compact Sleeve Credits Strip */}
                <div className="cinema-back-credits">
                  <span>{inferFormat(currentTrack?.audioUrl)}</span>
                  <span>/</span>
                  <span>{currentTrack?.bpm ? `${currentTrack.bpm} BPM` : '— BPM'}</span>
                  <span>/</span>
                  <span>{currentTrack?.musicalKey || '— TON'}</span>
                  <span>/</span>
                  <span>
                    {currentTrack?.createdAt
                      ? new Date(currentTrack.createdAt).getFullYear()
                      : new Date().getFullYear()}
                  </span>
                </div>

                {/* Back Face Tab Switch */}
                <div className="cinema-back-tabs">
                  <button
                    type="button"
                    className={`cinema-back-tab ${backTab === 'tracks' ? 'is-active' : ''}`}
                    onClick={() => setBackTab('tracks')}
                  >
                    PARÇALAR ({trackList.length})
                  </button>
                  <button
                    type="button"
                    className={`cinema-back-tab ${backTab === 'notes' ? 'is-active' : ''}`}
                    onClick={() => setBackTab('notes')}
                  >
                    STÜDYO NOTLARI ({notes.length})
                  </button>
                </div>

                {/* Back Face Content */}
                <div className="cinema-back-body">
                  {backTab === 'tracks' ? (
                    <div className="cinema-back-list">
                      {trackList.map((tr, idx) => {
                        const isCur = tr._id === currentTrack?._id;
                        return (
                          <button
                            key={tr._id || idx}
                            type="button"
                            className={`cinema-back-row ${isCur ? 'is-current' : ''}`}
                            onClick={() => onPlayTrack(tr, trackList, projectInfo)}
                          >
                            <span className="cinema-back-num">
                              {isCur && isPlaying ? '▶' : String(idx + 1).padStart(2, '0')}
                            </span>
                            <span className="cinema-back-row-title">{tr.title}</span>
                            {tr.bpm && <span className="cinema-back-row-meta">{tr.bpm}</span>}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="cinema-back-notes-wrap">
                      {user && currentTrack?._id && !String(currentTrack._id).startsWith('guest') && (
                        <form onSubmit={handleSubmitNote} className="cinema-back-note-form">
                          <span className="cinema-back-note-stamp">@{fmt(currentTime)}</span>
                          <input
                            type="text"
                            className="cinema-back-note-input"
                            placeholder="Bu saniyeye not bırak..."
                            value={noteInput}
                            onChange={(e) => setNoteInput(e.target.value)}
                            maxLength={200}
                          />
                          <button
                            type="submit"
                            className="cinema-back-note-add"
                            disabled={savingNote || !noteInput.trim()}
                          >
                            EKLE
                          </button>
                        </form>
                      )}

                      <div className="cinema-back-list">
                        {notes.length === 0 ? (
                          <div className="cinema-back-empty">
                            HENÜZ ZAMAN DAMGALI STÜDYO NOTU YOK.
                          </div>
                        ) : (
                          notes.map((n) => (
                            <div
                              key={n._id}
                              className="cinema-back-row is-note"
                              onClick={() => {
                                onSeek(n.timestamp);
                                if (!isPlaying) onTogglePlay();
                              }}
                            >
                              <span className="cinema-back-num">{fmt(n.timestamp)}</span>
                              <span className="cinema-back-row-title">{n.text}</span>
                              {onDeleteNote && (
                                <button
                                  type="button"
                                  className="cinema-back-note-del"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onDeleteNote(n._id);
                                  }}
                                  title="Notu Sil"
                                >
                                  ×
                                </button>
                              )}
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Ghost Sleeve (Next Track) */}
        {nextTrack && nextTrack._id !== currentTrack?._id && (
          <button
            type="button"
            className="cinema-ghost-sleeve is-next"
            onClick={() => {
              setIsFlipped(false);
              onPlayNext();
            }}
            title={`Sonraki: ${nextTrack.title}`}
          >
            <div className="cinema-ghost-art-wrap">
              {nextCover ? (
                <img src={formatUrl(nextCover)} alt="" />
              ) : (
                <span>{nextTrack.title?.charAt(0) || '›'}</span>
              )}
            </div>
            <span className="cinema-ghost-label">{nextTrack.title} →</span>
          </button>
        )}
      </div>

      {/* Bottom Whisper Waveform Dock (Inspired by Madvillainy Composition + Waveform Twist) */}
      <div className="cinema-whisper-dock">
        {/* Left: Mini Cover + Track Title + Artist */}
        <div className="cinema-dock-left">
          <div className="cinema-dock-thumb" onClick={() => flipSleeve(!isFlipped)} title="Arka yüzü çevir">
            {resolvedCover ? <img src={resolvedCover} alt="" /> : <span>♪</span>}
          </div>
          <div className="cinema-dock-meta">
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={`cd-title-${trackAnimKey}`}
                className="cinema-dock-title"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0, transition: { duration: 0.16, ease: CAMERA_EASE } }}
                exit={{ opacity: 0, y: -4, transition: { duration: 0.1, ease: EXIT_EASE } }}
              >
                {currentTrack?.title}
              </motion.span>
            </AnimatePresence>
            <span
              className={`cinema-dock-artist ${artistId ? 'is-clickable' : ''}`}
              onClick={artistId ? onNavigateArtist : undefined}
            >
              {artistName}
              {projectInfo?.title ? ` · ${projectInfo.title}` : ''}
            </span>
          </div>
        </div>

        {/* Center: Clean Minimal Transport + Razor Waveform Scrubber */}
        <div className="cinema-dock-center">
          <div className="cinema-dock-transport">
            <button
              type="button"
              className={`cinema-dock-btn ${shuffled ? 'is-active' : ''}`}
              onClick={onToggleShuffle}
              title="Karışık (S)"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square">
                <path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5" />
              </svg>
            </button>

            <button
              type="button"
              className="cinema-dock-btn"
              onClick={() => {
                setIsFlipped(false);
                onPlayPrev();
              }}
              title="Önceki (Shift + ←)"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <path d="M6 6h2v12H6zm3.5 6l8.5 6V6z" />
              </svg>
            </button>

            <button
              type="button"
              className={`cinema-dock-play ${isPlaying ? 'is-playing' : ''}`}
              onClick={onTogglePlay}
              title="Oynat / Durdur (Space)"
            >
              {isBuffering ? (
                <span className="player-btn-buffer-spin" />
              ) : isPlaying ? (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
                </svg>
              ) : (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" style={{ marginLeft: '2px' }}>
                  <path d="M8 5v14l11-7z" />
                </svg>
              )}
            </button>

            <button
              type="button"
              className="cinema-dock-btn"
              onClick={() => {
                setIsFlipped(false);
                onPlayNext();
              }}
              title="Sonraki (Shift + →)"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z" />
              </svg>
            </button>

            <button
              type="button"
              className={`cinema-dock-btn ${loopMode !== 'off' ? 'is-active' : ''}`}
              onClick={onCycleLoop}
              title="Tekrar (L)"
            >
              <div className="mini-loop-icon-wrap">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square">
                  <path d="M17 1l4 4-4 4M3 11V9a4 4 0 0 1 4-4h14M7 23l-4-4 4-4M21 13v2a4 4 0 0 1-4 4H3" />
                </svg>
                {loopMode === 'one' && <span className="mini-loop-badge">1</span>}
              </div>
            </button>
          </div>

          <div className="cinema-dock-wave-row">
            <span className="cinema-dock-time">{fmt(currentTime)}</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <WaveformScrubber
                variant="compact"
                audioUrl={formatUrl(currentTrack?.audioUrl)}
                cacheKey={currentTrack?._id || currentTrack?.audioUrl}
                currentTime={currentTime}
                duration={duration}
                onSeek={onSeek}
                barCount={76}
                height={24}
              />
            </div>
            <span className="cinema-dock-time">{fmt(duration)}</span>
          </div>
        </div>

        {/* Right: Flip Sleeve, Queue, Volume, Exit */}
        <div className="cinema-dock-right">
          <button
            type="button"
            className={`cinema-dock-pill ${isFlipped ? 'is-active' : ''}`}
            onClick={() => (isFlipped ? flipSleeve(false) : flipSleeve(true, 'notes'))}
            title="Arka Yüz / Stüdyo Notları"
          >
            {isFlipped ? 'KAPAK' : `NOTLAR (${notes.length})`}
          </button>

          <button
            type="button"
            className={`cinema-dock-pill ${showFsQueue ? 'is-active' : ''}`}
            onClick={onToggleQueue}
            title="Çalma Sırası"
          >
            SIRA ({trackList.length})
          </button>

          <div className="cinema-dock-vol">
            <button type="button" className="cinema-dock-btn" onClick={onToggleMute} title="Sesi Kapat / Aç (M)">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                {isMuted || volume === 0 ? (
                  <path d="M11 5L6 9H2v6h4l5 4V5zM23 9l-6 6M17 9l6 6" />
                ) : (
                  <path d="M11 5L6 9H2v6h4l5 4V5zM19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07" />
                )}
              </svg>
            </button>
            <input
              type="range"
              min="0"
              max="1"
              step="0.01"
              value={isMuted ? 0 : volume}
              onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
              className="cinema-vol-slider"
              style={{
                background: `linear-gradient(to right, var(--cinema-accent) ${(isMuted ? 0 : volume) * 100}%, var(--gray-border-strong) ${(isMuted ? 0 : volume) * 100}%)`,
              }}
            />
          </div>

          <button type="button" className="cinema-dock-btn" onClick={onCloseFullscreen} title="Küçült (Esc)">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square">
              <path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
};

export default CinemaStandardStage;
