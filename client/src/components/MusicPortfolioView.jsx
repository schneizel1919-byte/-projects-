import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { formatUrl } from '../utils/formatUrl';
import { useScrambleText } from '../utils/scrambleText';
import { resolveArtistName } from '../utils/resolveArtistName';
import TimeDisplay from './TimeDisplay';
import './MusicPortfolioView.css';

// Individual Row with ScrambleText animation on hover & Staggered Entry
const PortfolioTrackRow = ({
  track,
  index,
  project,
  isCurrentPlaying,
  isPlaying,
  isOwner,
  onHover,
  onLeave,
  onClick,
  onDelete,
  animDelay = 0,
}) => {
  const [isHovered, setIsHovered] = useState(false);

  const artistName = resolveArtistName(track, project, null, 'BERAT');
  const trackTitle = track.title || 'UNTITLED';
  const isSingle = project?.description?.toLowerCase().includes('single') || project?.tracks?.length === 1;
  const category = isSingle ? 'SINGLE' : `TRACK ${String(index + 1).padStart(2, '0')}`;
  const label = 'SELF RELEASED';
  const year = track.createdAt ? new Date(track.createdAt).getFullYear() : new Date().getFullYear();

  const { displayText: artistText, startScramble: scrambleArtist, resetText: resetArtist } = useScrambleText(artistName, { duration: 220 });
  const { displayText: titleText, startScramble: scrambleTitle, resetText: resetTitle } = useScrambleText(trackTitle, { duration: 220 });
  const { displayText: catText, startScramble: scrambleCat, resetText: resetCat } = useScrambleText(category, { duration: 220 });
  const { displayText: labelText, startScramble: scrambleLabel, resetText: resetLabel } = useScrambleText(label, { duration: 220 });
  const { displayText: yearText, startScramble: scrambleYear, resetText: resetYear } = useScrambleText(String(year), { duration: 220 });

  const handleMouseEnter = () => {
    setIsHovered(true);
    scrambleArtist();
    scrambleTitle();
    scrambleCat();
    scrambleLabel();
    scrambleYear();
    onHover(index, track.coverImageUrl || project?.coverImageUrl);
  };

  const handleMouseLeave = () => {
    setIsHovered(false);
    resetArtist();
    resetTitle();
    resetCat();
    resetLabel();
    resetYear();
    onLeave();
  };

  const trackCover = track.coverImageUrl || project?.coverImageUrl;

  return (
    <li
      className={`portfolio-row-item ${isHovered ? 'is-hovered' : ''} ${isCurrentPlaying ? 'is-playing-now' : ''}`}
      style={{ animationDelay: `${animDelay}s` }}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onClick={onClick}
    >
      {/* 1. Artist */}
      <span className="portfolio-col-artist">{artistText}</span>

      {/* 2. Track Title with cover thumb */}
      <span className="portfolio-col-title">
        {trackCover && (
          <img
            src={formatUrl(trackCover)}
            alt=""
            className="portfolio-row-thumb"
          />
        )}
        <span className="portfolio-title-text">{titleText}</span>
      </span>

      {/* 3. Category / Type */}
      <span className="portfolio-col-category">{catText}</span>

      {/* 4. Label */}
      <span className="portfolio-col-label">{labelText}</span>

      {/* 5. Year */}
      <span className="portfolio-col-year">{yearText}</span>

      {/* 6. Play & Actions */}
      <div className="portfolio-col-ctrls" onClick={(e) => e.stopPropagation()}>
        {isOwner && onDelete && (
          <button
            onClick={() => onDelete(track._id)}
            className="portfolio-item-del-btn"
            title="Şarkıyı Sil"
          >
            Sil
          </button>
        )}
        <button
          className={`portfolio-play-badge ${isCurrentPlaying && isPlaying ? 'is-playing' : ''}`}
          onClick={onClick}
          title={isCurrentPlaying && isPlaying ? 'Durdur' : 'Oynat'}
        >
          <div className="portfolio-play-icon-inner">
            {isCurrentPlaying && isPlaying ? (
              <svg className="play-state-icon pause-icon" width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/>
              </svg>
            ) : (
              <svg className="play-state-icon play-icon" width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                <path d="M8 5v14l11-7z"/>
              </svg>
            )}
          </div>
        </button>
      </div>
    </li>
  );
};

export const MusicPortfolioView = ({
  project = null,
  tracks = [],
  currentTrack = null,
  isPlaying = false,
  isOwner = false,
  onPlayTrack,
  onDeleteTrack,
  onShare,
  onAddTrackClick,
  onMoveClick,
  onDeleteProject,
  onCloneClick,
  cloning = false,
}) => {
  const navigate = useNavigate();
  const [isExiting, setIsExiting] = useState(false);
  const [activeHoverIndex, setActiveHoverIndex] = useState(-1);
  const [isDescExpanded, setIsDescExpanded] = useState(false);
  const [isDescOverflowing, setIsDescOverflowing] = useState(false);
  const descRef = useRef(null);
  const idleTimerRef = useRef(null);

  const defaultCover = project?.coverImageUrl ? formatUrl(project.coverImageUrl) : '';

  // Graceful exit transition
  const handleExit = useCallback((e) => {
    if (e) e.preventDefault();
    if (isExiting) return;
    setIsExiting(true);
    setTimeout(() => {
      navigate('/');
    }, 250);
  }, [isExiting, navigate]);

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

  return (
    <div className={`portfolio-fullscreen-container ${isExiting ? 'is-exiting' : ''}`}>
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
        {/* Top Left: Minimal Back Chevron & Project Title */}
        <div className="portfolio-brand-group">
          <button onClick={handleExit} className="portfolio-exit-btn" title="Geri">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M15 18l-6-6 6-6"/>
            </svg>
          </button>
          <span className="portfolio-project-title">{project?.title || 'Koleksiyon'}</span>
        </div>

        {/* Top Right: Actions */}
        <div className="portfolio-actions-group">
          {isOwner && onAddTrackClick && (
            <button
              onClick={onAddTrackClick}
              className="portfolio-icon-action-btn"
              title="Şarkı Ekle"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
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

              {showMoreMenu && (
                <div className="portfolio-dropdown-menu">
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
                </div>
              )}
            </div>
          )}
        </div>
      </header>

      {/* ----------------- FULL WIDTH TOP-ALIGNED STAGE ----------------- */}
      <main className="portfolio-main-stage">
        {/* Dynamic & Expandable Project Description */}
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
                <span>{isDescExpanded ? 'Daha Az Göster' : 'Devamını Oku'}</span>
                <svg
                  className={`portfolio-desc-chevron ${isDescExpanded ? 'is-rotated' : ''}`}
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M6 9l6 6 6-6"/>
                </svg>
              </button>
            )}
          </div>
        )}

        {/* Table Column Headers */}
        <div className="portfolio-table-header">
          <span>Sanatçı</span>
          <span>Şarkı Adı</span>
          <span>Tür</span>
          <span>Yayın</span>
          <span>Yıl</span>
          <span style={{ textAlign: 'right' }}>Oynat</span>
        </div>

        {/* Tracks List */}
        {tracks.length === 0 ? (
          <div className="portfolio-empty-box">
            Bu projede henüz şarkı bulunmuyor.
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
                  onHover={handleHover}
                  onLeave={handleLeave}
                  onClick={() => onPlayTrack(track, tracks, project)}
                  onDelete={onDeleteTrack}
                  animDelay={Math.min(idx * 0.035, 0.42)}
                />
              );
            })}
          </ul>
        )}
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
