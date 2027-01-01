import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { formatUrl } from '../utils/formatUrl';
import { useScrambleText } from '../utils/scrambleText';
import { resolveArtistName } from '../utils/resolveArtistName';
import { CAMERA_EASE, EXIT_EASE, getCappedStagger } from '../motion/motionConfig';
import TimeDisplay from './TimeDisplay';
import ColorModeToggle from './ColorModeToggle';
import './MusicPortfolioView.css';

// Global duration cache for real audio durations
const portfolioDurationCache = new Map();

const PortfolioTrackDuration = ({ track }) => {
  const [fetchedDur, setFetchedDur] = useState(() => {
    if (track.audioUrl && portfolioDurationCache.has(track.audioUrl)) {
      return portfolioDurationCache.get(track.audioUrl);
    }
    return null;
  });

  useEffect(() => {
    if (track.duration && track.duration > 0) return;
    if (!track.audioUrl) return;
    if (portfolioDurationCache.has(track.audioUrl)) return;
    const audio = new Audio();
    audio.src = formatUrl(track.audioUrl);
    audio.preload = 'metadata';
    const onLoaded = () => {
      if (audio.duration && !isNaN(audio.duration) && isFinite(audio.duration)) {
        portfolioDurationCache.set(track.audioUrl, audio.duration);
        setFetchedDur(audio.duration);
      }
    };
    audio.addEventListener('loadedmetadata', onLoaded);
    return () => {
      audio.removeEventListener('loadedmetadata', onLoaded);
      audio.src = '';
    };
  }, [track.audioUrl, track.duration]);

  const dur =
    track.duration && track.duration > 0
      ? track.duration
      : track.audioUrl && portfolioDurationCache.has(track.audioUrl)
      ? portfolioDurationCache.get(track.audioUrl)
      : fetchedDur;

  if (!dur || dur <= 0) return <span className="portfolio-col-label">—</span>;
  const m = Math.floor(dur / 60);
  const s = Math.floor(dur % 60);
  return (
    <span className="portfolio-col-label">
      {String(m).padStart(2, '0')}:{String(s).padStart(2, '0')}
    </span>
  );
};

// Individual Row with ScrambleText animation on hover, Drag-Reorder & Staggered Entry
const PortfolioTrackRow = ({
  track,
  index,
  project,
  isCurrentPlaying,
  isPlaying,
  isOwner,
  canReorder,
  isDragOver,
  onDragStartRow,
  onDragOverRow,
  onDropRow,
  onDragEndRow,
  onHover,
  onLeave,
  onClick,
  onEdit,
  onDelete,
  animDelay = 0,
}) => {
  const [isHovered, setIsHovered] = useState(false);

  const artistName = resolveArtistName(track, project, null, 'BERAT');
  const trackTitle = track.title || 'UNTITLED';
  const isSingle = project?.description?.toLowerCase().includes('single') || project?.tracks?.length === 1;
  const formatTag = isSingle ? 'SINGLE' : `TRK ${String(index + 1).padStart(2, '0')}`;

  const { displayText: titleText, startScramble: scrambleTitle, resetText: resetTitle } = useScrambleText(trackTitle, { duration: 200 });

  const handleMouseEnter = () => {
    setIsHovered(true);
    scrambleTitle();
    onHover(index, track.coverImageUrl || project?.coverImageUrl);
  };

  const handleMouseLeave = () => {
    setIsHovered(false);
    resetTitle();
    onLeave();
  };

  const trackCover = track.coverImageUrl || project?.coverImageUrl;
  const trackNum = index + 1;
  const isActivelyPlaying = isCurrentPlaying && isPlaying;
  const addedDate = track.createdAt
    ? new Date(track.createdAt).toLocaleDateString('tr-TR', { day: 'numeric', month: 'numeric', year: 'numeric' })
    : '—';
  const metaLine = [formatTag, track.bpm ? `${track.bpm} BPM` : '', track.musicalKey || '']
    .filter(Boolean)
    .join(' · ');

  return (
    <motion.li
      className={`portfolio-row-item portfolio-clean-row ${isHovered ? 'is-hovered' : ''} ${isCurrentPlaying ? 'is-playing-now' : ''} ${isDragOver ? 'is-drag-over' : ''}`}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0, transition: { duration: 0.2, delay: animDelay, ease: CAMERA_EASE } }}
      draggable={canReorder}
      onDragStart={(e) => canReorder && onDragStartRow(e, index)}
      onDragOver={(e) => canReorder && onDragOverRow(e, index)}
      onDrop={(e) => canReorder && onDropRow(e, index)}
      onDragEnd={onDragEndRow}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onClick={onClick}
    >
      {/* 1. Index / Playing Indicator */}
      <div className="pcr-index-cell">
        {canReorder && (
          <span className="portfolio-drag-grip" title="Sıralamak için sürükle">⋮⋮</span>
        )}
        {isActivelyPlaying ? (
          <span className="portfolio-eq-bars" aria-label="Çalıyor">
            <span /><span /><span />
          </span>
        ) : isHovered ? (
          <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" style={{ color: 'var(--text-pure)' }}>
            <polygon points="6,4 20,12 6,20" />
          </svg>
        ) : (
          <span className="pcr-num">{trackNum}</span>
        )}
      </div>

      {/* 2. Cover + Title + Artist */}
      <div className="pcr-title-cell">
        <div className="pcr-cover-box">
          {trackCover ? (
            <img src={formatUrl(trackCover)} alt="" className="pcr-cover-img" />
          ) : (
            <span className="pcr-cover-empty">{String(trackNum).padStart(2, '0')}</span>
          )}
        </div>
        <div className="pcr-title-stack">
          <div className="pcr-title-top">
            <span className="pcr-title">{titleText}</span>
            {track.notes?.length > 0 && (
              <span className="portfolio-note-count-tag" title={`${track.notes.length} stüdyo notu`}>
                {track.notes.length} NOT
              </span>
            )}
          </div>
          <span className="pcr-artist">{artistName}</span>
        </div>
      </div>

      {/* 3. Meta (Format · BPM · Key) */}
      <div className="pcr-meta-cell">{metaLine}</div>

      {/* 4. Added Date */}
      <div className="pcr-date-cell">{addedDate}</div>

      {/* 5. Duration + Subtle Hover Actions */}
      <div className="pcr-right-cell" onClick={(e) => e.stopPropagation()}>
        <div className="pcr-hover-actions">
          {isOwner && onEdit && (
            <button
              onClick={() => onEdit(track)}
              className="pcr-action-btn"
              title="Parçayı Düzenle (Başlık / BPM / Ton)"
            >
              Düz
            </button>
          )}
          {isOwner && onDelete && (
            <button
              onClick={() => onDelete(track._id)}
              className="pcr-action-btn is-danger"
              title="Şarkıyı Sil"
            >
              Sil
            </button>
          )}
        </div>
        <div className="pcr-duration">
          <PortfolioTrackDuration track={track} />
        </div>
      </div>
    </motion.li>
  );
};

export const MusicPortfolioView = ({
  project = null,
  tracks = [],
  currentTrack = null,
  isPlaying = false,
  isOwner = false,
  onPlayTrack,
  onEditTrack,
  onDeleteTrack,
  onReorderTracks,
  onDropFiles,
  batchUploadStatus = null,
  onShare,
  onPosterClick,
  onAddTrackClick,
  onEditProjectClick,
  onMoveClick,
  onDeleteProject,
  onCloneClick,
  cloning = false,
}) => {
  const navigate = useNavigate();
  const [activeHoverIndex, setActiveHoverIndex] = useState(-1);
  const [isDescExpanded, setIsDescExpanded] = useState(false);
  const [isDescOverflowing, setIsDescOverflowing] = useState(false);
  const [isFileDragging, setIsFileDragging] = useState(false);
  const [draggedRowIdx, setDraggedRowIdx] = useState(null);
  const [dragOverRowIdx, setDragOverRowIdx] = useState(null);
  const descRef = useRef(null);
  const idleTimerRef = useRef(null);
  const fileDragDepthRef = useRef(0);

  const defaultCover = project?.coverImageUrl ? formatUrl(project.coverImageUrl) : '';

  // Direct exit — MotionRouteStage drives Pull-Back (Z: 2 -> 1) cleanly without artificial setTimeout delay
  const handleExit = useCallback((e) => {
    if (e) e.preventDefault();
    navigate('/');
  }, [navigate]);

  // Escape key to exit playlist view
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
      if (e.code === 'Escape') {
        if (document.querySelector('[data-studio-modal="true"]')) return;
        handleExit(e);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleExit]);

  // Dual-layer cross-fade state for seamless background transitions
  const [layerA, setLayerA] = useState({ src: defaultCover, active: true });
  const [layerB, setLayerB] = useState({ src: '', active: false });
  const activeLayerRef = useRef('A');
  const currentSrcRef = useRef(defaultCover);

  // More Options Dropdown State
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const moreMenuRef = useRef(null);

  // Close more menu on click outside
  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target)) {
        setShowMoreMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  useEffect(() => {
    if (defaultCover && !currentSrcRef.current) {
      currentSrcRef.current = defaultCover;
      setLayerA({ src: defaultCover, active: true });
    }
  }, [defaultCover]);

  // Check if description text overflows 2 lines
  useEffect(() => {
    if (descRef.current && project?.description) {
      const el = descRef.current;
      const isOverflow = el.scrollHeight > el.clientHeight + 4;
      setIsDescOverflowing(isOverflow || project.description.length > 180);
    } else {
      setIsDescOverflowing(false);
    }
  }, [project?.description]);

  const updateBackground = useCallback((newSrc) => {
    const targetSrc = newSrc || defaultCover;
    if (targetSrc === currentSrcRef.current) return;
    currentSrcRef.current = targetSrc;

    if (activeLayerRef.current === 'A') {
      setLayerB({ src: targetSrc, active: true });
      setLayerA((prev) => ({ ...prev, active: false }));
      activeLayerRef.current = 'B';
    } else {
      setLayerA({ src: targetSrc, active: true });
      setLayerB((prev) => ({ ...prev, active: false }));
      activeLayerRef.current = 'A';
    }
  }, [defaultCover]);

  const handleHover = useCallback((index, imageUrl) => {
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    setActiveHoverIndex(index);
    const fullUrl = imageUrl ? formatUrl(imageUrl) : defaultCover;
    updateBackground(fullUrl);
  }, [defaultCover, updateBackground]);

  const handleLeave = useCallback(() => {
    setActiveHoverIndex(-1);
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    idleTimerRef.current = setTimeout(() => {
      // Return to default cover or hold
    }, 2000);
  }, []);

  useEffect(() => {
    return () => {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    };
  }, []);

  const isThisProjectPlaying = Boolean(
    currentTrack && tracks.some((t) => t._id === currentTrack._id) && isPlaying
  );

  const handlePlayAll = () => {
    if (!tracks.length) return;
    const playingFromHere = currentTrack && tracks.find((t) => t._id === currentTrack._id);
    if (playingFromHere) {
      onPlayTrack(playingFromHere, tracks, project);
    } else {
      onPlayTrack(tracks[0], tracks, project);
    }
  };

  const handleShufflePlay = () => {
    if (!tracks.length) return;
    const shuffledTracks = [...tracks].sort(() => Math.random() - 0.5);
    onPlayTrack(shuffledTracks[0], shuffledTracks, project);
  };

  // External multi-file audio drag & drop
  const isExternalFileDrag = (e) =>
    Boolean(e.dataTransfer?.types && Array.from(e.dataTransfer.types).includes('Files'));

  const handleContainerDragEnter = (e) => {
    if (!isOwner || !onDropFiles || !isExternalFileDrag(e)) return;
    e.preventDefault();
    fileDragDepthRef.current += 1;
    setIsFileDragging(true);
  };

  const handleContainerDragOver = (e) => {
    if (!isOwner || !onDropFiles || !isExternalFileDrag(e)) return;
    e.preventDefault();
  };

  const handleContainerDragLeave = (e) => {
    if (!isOwner || !onDropFiles || !isExternalFileDrag(e)) return;
    e.preventDefault();
    fileDragDepthRef.current = Math.max(0, fileDragDepthRef.current - 1);
    if (fileDragDepthRef.current === 0) setIsFileDragging(false);
  };

  const handleContainerDrop = (e) => {
    if (!isOwner || !onDropFiles || !isExternalFileDrag(e)) return;
    e.preventDefault();
    fileDragDepthRef.current = 0;
    setIsFileDragging(false);
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length > 0) onDropFiles(files);
  };

  // Row drag-and-drop reorder
  const handleDragStartRow = (e, idx) => {
    setDraggedRowIdx(idx);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(idx));
  };

  const handleDragOverRow = (e, idx) => {
    if (draggedRowIdx === null || draggedRowIdx === idx) return;
    e.preventDefault();
    setDragOverRowIdx(idx);
  };

  const handleDropRow = (e, targetIdx) => {
    e.preventDefault();
    if (draggedRowIdx === null || draggedRowIdx === targetIdx || !onReorderTracks) {
      setDraggedRowIdx(null);
      setDragOverRowIdx(null);
      return;
    }
    const next = [...tracks];
    const [moved] = next.splice(draggedRowIdx, 1);
    next.splice(targetIdx, 0, moved);
    setDraggedRowIdx(null);
    setDragOverRowIdx(null);
    onReorderTracks(next);
  };

  const handleDragEndRow = () => {
    setDraggedRowIdx(null);
    setDragOverRowIdx(null);
  };

  return (
    <div
      className={`portfolio-fullscreen-container ${currentTrack ? 'has-mini-player' : ''}`}
      onDragEnter={handleContainerDragEnter}
      onDragOver={handleContainerDragOver}
      onDragLeave={handleContainerDragLeave}
      onDrop={handleContainerDrop}
    >
      {/* Multi-file Audio Drop Overlay */}
      <AnimatePresence>
        {isFileDragging && (
          <motion.div
            className="portfolio-file-drop-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { duration: 0.14 } }}
            exit={{ opacity: 0, transition: { duration: 0.1 } }}
          >
            <div className="portfolio-file-drop-box">
              <span className="portfolio-file-drop-kicker">MULTI-UPLOAD // DROP ZONE</span>
              <span className="portfolio-file-drop-title">SES DOSYALARINI BIRAK</span>
              <span className="portfolio-file-drop-sub">.WAV / .FLAC / .MP3 / .M4A — OTOMATİK SIRAYLA YÜKLENİR</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {/* ----------------- DUAL-LAYER CINEMATIC CROSSFADE BACKDROP ----------------- */}
      <div
        className={`portfolio-bg-layer ${layerA.active ? 'is-active' : ''}`}
        style={{ backgroundImage: layerA.src ? `url(${layerA.src})` : 'none' }}
      />
      <div
        className={`portfolio-bg-layer ${layerB.active ? 'is-active' : ''}`}
        style={{ backgroundImage: layerB.src ? `url(${layerB.src})` : 'none' }}
      />

      {/* Gritty VHS / Analog Noise Texture Overlay */}
      <div className="studio-grain-overlay portfolio-grain-overlay" />

      {/* Cinematic Vignette */}
      <div className="portfolio-bg-vignette" />

      {/* ----------------- TOP NAVBAR / CORNER BAR ----------------- */}
      <header className="portfolio-top-bar">
        {/* Top Left: Minimal Back Button & Archive Crumb */}
        <div className="portfolio-brand-group">
          <button onClick={handleExit} className="portfolio-exit-btn" title="Arşive Dön">
            <span>←</span>
            <span>ARŞİV</span>
          </button>
          <span className="portfolio-project-crumb">
            [PROJECTS] // {resolveArtistName(null, project, null, 'ARCHIVE')}
          </span>
        </div>

        {/* Top Right: Actions */}
        <div className="portfolio-actions-group">
          <ColorModeToggle compact />
          {isOwner && onAddTrackClick && (
            <button
              onClick={onAddTrackClick}
              className="portfolio-icon-action-btn"
              title="Şarkı Ekle"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" strokeLinejoin="miter">
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
            </button>
          )}

          {(onShare || onMoveClick || onDeleteProject || onCloneClick) && (
            <div className="portfolio-more-menu-anchor" ref={moreMenuRef}>
              <button
                onClick={() => setShowMoreMenu((prev) => !prev)}
                className={`portfolio-icon-action-btn ${showMoreMenu ? 'is-open' : ''}`}
                title="Diğer İşlemler"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                  <circle cx="5" cy="12" r="2" />
                  <circle cx="12" cy="12" r="2" />
                  <circle cx="19" cy="12" r="2" />
                </svg>
              </button>

              <AnimatePresence>
                {showMoreMenu && (
                  <motion.div
                    className="portfolio-dropdown-menu"
                    initial={{ opacity: 0, y: -6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1, transition: { duration: 0.16, ease: CAMERA_EASE } }}
                    exit={{ opacity: 0, y: -4, scale: 0.98, transition: { duration: 0.11, ease: EXIT_EASE } }}
                  >
                    {onShare && (
                      <button
                        className="portfolio-dropdown-item"
                        onClick={() => {
                          setShowMoreMenu(false);
                          onShare();
                        }}
                      >
                        <svg className="portfolio-dropdown-svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
                          <polyline points="16 6 12 2 8 6" />
                          <line x1="12" y1="2" x2="12" y2="15" />
                        </svg>
                        <span>Paylaş</span>
                      </button>
                    )}

                    {isOwner && onMoveClick && (
                      <button
                        className="portfolio-dropdown-item"
                        onClick={() => {
                          setShowMoreMenu(false);
                          onMoveClick();
                        }}
                      >
                        <svg className="portfolio-dropdown-svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="17 1 21 5 17 9" />
                          <path d="M3 11V9a4 4 0 0 1 4-4h14" />
                          <polyline points="7 23 3 19 7 15" />
                          <path d="M21 13v2a4 4 0 0 1-4 4H3" />
                        </svg>
                        <span>Taşı</span>
                      </button>
                    )}

                    {onCloneClick && (
                      <button
                        className="portfolio-dropdown-item"
                        onClick={() => {
                          setShowMoreMenu(false);
                          onCloneClick();
                        }}
                        disabled={cloning}
                      >
                        <svg className="portfolio-dropdown-svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                        </svg>
                        <span>{cloning ? 'Ekleniyor...' : 'Kütüphaneme Ekle'}</span>
                      </button>
                    )}

                    {isOwner && onDeleteProject && (
                      <button
                        className="portfolio-dropdown-item is-danger"
                        onClick={() => {
                          setShowMoreMenu(false);
                          onDeleteProject();
                        }}
                      >
                        <svg className="portfolio-dropdown-svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="3 6 5 6 21 6" />
                          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                        </svg>
                        <span>Projeyi Sil</span>
                      </button>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}
        </div>
      </header>

      {/* ----------------- FULL WIDTH TOP-ALIGNED STAGE ----------------- */}
      <main className="portfolio-main-stage">
        {/* Editorial Wide Hero Banner Card (Refined Standard Interface) */}
        <section
          className={`portfolio-editorial-banner ${defaultCover ? 'has-cover' : ''}`}
          style={defaultCover ? { '--banner-img': `url(${defaultCover})` } : undefined}
        >
          <div className="portfolio-editorial-banner-veil" />
          <div className="portfolio-editorial-banner-inner">
            <div className="portfolio-banner-left">
              <div className="portfolio-hero-cover-wrap is-banner-thumb">
                {defaultCover ? (
                  <img src={defaultCover} alt={project?.title || ''} className="portfolio-hero-cover-img" />
                ) : (
                  <span className="portfolio-hero-cover-empty">KAPAK YOK</span>
                )}
              </div>

              <div className="portfolio-hero-body">
                <div className="portfolio-hero-kicker">
                  <span className="portfolio-hero-kicker-accent">
                    {tracks.length > 6 ? '[ALBUM]' : tracks.length >= 2 && !project?.description?.toLowerCase()?.includes('single') ? '[EP]' : '[SINGLE]'}
                  </span>
                  {project?.artist?._id ? (
                    <button
                      type="button"
                      className="portfolio-hero-artist-link"
                      onClick={() => navigate(`/profile/${project.artist._id}`)}
                      title="Sanatçı Profilini Aç"
                    >
                      {resolveArtistName(null, project, null, 'BERAT')}
                    </button>
                  ) : (
                    <span>{resolveArtistName(null, project, null, 'BERAT')}</span>
                  )}
                  <span>·</span>
                  <span>{tracks.length} PARÇA</span>
                  <span>·</span>
                  <span>
                    {project?.createdAt ? new Date(project.createdAt).getFullYear() : new Date().getFullYear()}
                  </span>
                </div>

                <h1 className="portfolio-hero-title">{project?.title || 'KOLEKSİYON'}</h1>

                {project?.description && (
                  <div className={`portfolio-desc-section ${isDescExpanded ? 'is-expanded' : ''}`}>
                    <div
                      ref={descRef}
                      className={`portfolio-desc-content ${isDescExpanded ? 'is-expanded' : ''}`}
                    >
                      <p className="portfolio-desc-text">{project.description}</p>
                    </div>
                    {isDescOverflowing && (
                      <button
                        type="button"
                        className="portfolio-desc-toggle-btn"
                        onClick={() => setIsDescExpanded((prev) => !prev)}
                        title={isDescExpanded ? 'Daha az göster' : 'Tüm açıklamayı göster'}
                      >
                        <span>{isDescExpanded ? 'DAHA AZ GÖSTER' : 'DEVAMINI OKU'}</span>
                        <svg
                          className={`portfolio-desc-chevron ${isDescExpanded ? 'is-rotated' : ''}`}
                          width="11"
                          height="11"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="square"
                          strokeLinejoin="miter"
                        >
                          <path d="M6 9l6 6 6-6"/>
                        </svg>
                      </button>
                    )}
                  </div>
                )}

                <div className="portfolio-hero-actions">
                  {tracks.length > 1 && (
                    <button
                      type="button"
                      className="portfolio-hero-sec-btn"
                      onClick={handleShufflePlay}
                    >
                      <span>KARIŞIK ÇAL</span>
                    </button>
                  )}

                  {isOwner && onEditProjectClick && (
                    <button
                      type="button"
                      className="portfolio-hero-sec-btn"
                      onClick={onEditProjectClick}
                    >
                      <span>DÜZENLE</span>
                    </button>
                  )}

                  {onPosterClick && (
                    <button
                      type="button"
                      className="portfolio-hero-sec-btn"
                      onClick={onPosterClick}
                      title="Sergi / Katalog Poster Kartı İndir"
                    >
                      <span>POSTER KART</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            {tracks.length > 0 && (
              <button
                type="button"
                className={`portfolio-banner-play-orb ${isThisProjectPlaying ? 'is-playing' : ''}`}
                onClick={handlePlayAll}
                title={isThisProjectPlaying ? 'Duraklat' : 'Tümünü Oynat'}
              >
                {isThisProjectPlaying ? (
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                    <rect x="6" y="5" width="4" height="14" />
                    <rect x="14" y="5" width="4" height="14" />
                  </svg>
                ) : (
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" style={{ marginLeft: '3px' }}>
                    <polygon points="6,4 20,12 6,20" />
                  </svg>
                )}
              </button>
            )}
          </div>
        </section>

        {/* Live Batch Upload Progress Banner */}
        {batchUploadStatus && (
          <div className="portfolio-batch-progress">
            <span className="portfolio-batch-kicker">
              ÇOKLU YÜKLEME // {batchUploadStatus.current} / {batchUploadStatus.total}
            </span>
            <span className="portfolio-batch-file">{batchUploadStatus.fileName}</span>
            <div className="portfolio-batch-bar">
              <div
                className="portfolio-batch-fill"
                style={{ width: `${Math.round((batchUploadStatus.current / Math.max(1, batchUploadStatus.total)) * 100)}%` }}
              />
            </div>
          </div>
        )}

        {/* Clean Tracklist Surface */}
        <div className="portfolio-clean-surface">
          <div className="portfolio-clean-header">
            <span>#</span>
            <span>PARÇA</span>
            <span>META / BPM</span>
            <span>TARİH</span>
            <span style={{ textAlign: 'right' }}>SÜRE</span>
          </div>

        {/* Tracks List */}
        {tracks.length === 0 ? (
          <div className="portfolio-empty-box">
            {isOwner
              ? 'Bu projede henüz şarkı yok — ses dosyalarını doğrudan bu ekrana sürükleyip bırakabilir veya + ile ekleyebilirsin.'
              : 'Bu projede henüz şarkı bulunmuyor.'}
          </div>
        ) : (
          <ul className={`portfolio-list-wrapper ${activeHoverIndex !== -1 ? 'has-hovered-item' : ''}`}>
            {tracks.map((track, idx) => {
              const isCurrent = currentTrack && currentTrack._id === track._id;
              return (
                <PortfolioTrackRow
                  key={track._id || idx}
                  track={track}
                  index={idx}
                  project={project}
                  isCurrentPlaying={isCurrent}
                  isPlaying={isPlaying}
                  isOwner={isOwner}
                  canReorder={Boolean(isOwner && onReorderTracks && tracks.length > 1)}
                  isDragOver={dragOverRowIdx === idx}
                  onDragStartRow={handleDragStartRow}
                  onDragOverRow={handleDragOverRow}
                  onDropRow={handleDropRow}
                  onDragEndRow={handleDragEndRow}
                  onHover={handleHover}
                  onLeave={handleLeave}
                  onClick={() => onPlayTrack(track, tracks, project)}
                  onEdit={onEditTrack}
                  onDelete={onDeleteTrack}
                  animDelay={getCappedStagger(idx)}
                />
              );
            })}
          </ul>
        )}
        </div>
      </main>

      {/* ----------------- BOTTOM METADATA BAR ----------------- */}
      <footer className="portfolio-bottom-bar">
        <div className="portfolio-bottom-artist">
          {resolveArtistName(null, project, null, '')}
        </div>
        <div className="portfolio-bottom-clock">
          <TimeDisplay />
        </div>
      </footer>
    </div>
  );
};

export default MusicPortfolioView;
