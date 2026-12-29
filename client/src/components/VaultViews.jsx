import { useState, useEffect } from 'react';
import { formatUrl } from '../utils/formatUrl';
import { useScrambleText } from '../utils/scrambleText';
import { resolveArtistName } from '../utils/resolveArtistName';

// Format Badge Helper: >6 -> [ALBUM], 2-6 -> [EP], <=1 -> [SINGLE]
export const getReleaseFormat = (project) => {
  const count = project?.tracks?.length || 0;
  const isExplicitSingle = project?.description?.toLowerCase()?.includes('single');
  if (count > 6) return '[ALBUM]';
  if (count >= 2 && !isExplicitSingle) return '[EP]';
  return '[SINGLE]';
};

const formatLabel = (project) => {
  const tag = getReleaseFormat(project);
  if (tag === '[ALBUM]') return 'Albüm';
  if (tag === '[EP]') return 'EP';
  return 'Single';
};

const PlayPauseSvg = ({ isPlaying, size = 14, playOffset = false }) =>
  isPlaying ? (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
      <path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z" />
    </svg>
  ) : (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" style={playOffset ? { marginLeft: '2px' } : undefined}>
      <path d="M8 5v14l11-7z" />
    </svg>
  );

const TrashSvg = ({ size = 13 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
  </svg>
);

// 1. COMPACT MASTER INDEX ROW
export const VaultIndexRow = ({
  project,
  index,
  catNumber,
  isFocused,
  isCurrentPlaying,
  isPlaying,
  onHover,
  onLeave,
  onClick,
  onQuickPlay,
  onDelete,
}) => {
  const [isHovered, setIsHovered] = useState(false);

  const title = project.title || 'Başlıksız Proje';
  const formatTag = getReleaseFormat(project);
  const trackCount = `${project.tracks?.length || 0} Parça`;
  const year = project.createdAt
    ? new Date(project.createdAt).getFullYear()
    : new Date().getFullYear();

  const { displayText: titleText, startScramble: scrambleTitle, resetText: resetTitle } =
    useScrambleText(title, { duration: 220 });
  const { displayText: catText, startScramble: scrambleCat, resetText: resetCat } =
    useScrambleText(catNumber, { duration: 220 });
  const { displayText: formatText, startScramble: scrambleFormat, resetText: resetFormat } =
    useScrambleText(formatTag, { duration: 220 });
  const { displayText: trackText, startScramble: scrambleTracks, resetText: resetTracks } =
    useScrambleText(trackCount, { duration: 220 });
  const { displayText: yearText, startScramble: scrambleYear, resetText: resetYear } =
    useScrambleText(String(year), { duration: 220 });

  const handleMouseEnter = () => {
    setIsHovered(true);
    scrambleTitle();
    scrambleCat();
    scrambleFormat();
    scrambleTracks();
    scrambleYear();
    onHover(project, index);
  };

  const handleMouseLeave = () => {
    setIsHovered(false);
    resetTitle();
    resetCat();
    resetFormat();
    resetTracks();
    resetYear();
    onLeave();
  };

  const coverSrc = project.coverImageUrl ? formatUrl(project.coverImageUrl) : '';

  return (
    <li
      className={`vault-index-row ${isHovered || isFocused ? 'is-focused' : ''} ${
        isCurrentPlaying ? 'is-playing-now' : ''
      }`}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onClick={onClick}
    >
      <span className="vault-col-cat">{catText}</span>
      <div className="vault-col-title-group">
        {coverSrc ? <img src={coverSrc} alt="" className="vault-row-thumb" /> : <div className="vault-row-thumb" />}
        <span className="vault-row-title-text">{titleText}</span>
      </div>
      <span className="vault-col-format">{formatText}</span>
      <span className="vault-col-tracks">{trackText}</span>
      <span className="vault-col-year">{yearText}</span>
      <div className="vault-col-actions" onClick={(e) => e.stopPropagation()}>
        {onDelete && (
          <button onClick={() => onDelete(project._id)} className="vault-del-btn" title="Projeyi Sil">
            <TrashSvg size={13} />
          </button>
        )}
        <button
          className={`vault-play-badge ${isCurrentPlaying && isPlaying ? 'is-playing' : ''}`}
          onClick={onQuickPlay}
          title={isCurrentPlaying && isPlaying ? 'Durdur' : 'Oynat'}
        >
          <PlayPauseSvg isPlaying={isCurrentPlaying && isPlaying} size={14} />
        </button>
      </div>
    </li>
  );
};

// Global duration cache for audio metadata
const audioDurationCache = new Map();

const TrackDurationItem = ({ track, isTrackCurrent, isPlaying }) => {
  const [duration, setDuration] = useState(() => {
    if (track.duration && track.duration > 0) return track.duration;
    if (track.audioUrl && audioDurationCache.has(track.audioUrl)) {
      return audioDurationCache.get(track.audioUrl);
    }
    return null;
  });

  useEffect(() => {
    if (track.duration && track.duration > 0) {
      setDuration(track.duration);
      return;
    }
    if (!track.audioUrl) return;
    if (audioDurationCache.has(track.audioUrl)) {
      setDuration(audioDurationCache.get(track.audioUrl));
      return;
    }
    const audio = new Audio();
    audio.src = formatUrl(track.audioUrl);
    audio.preload = 'metadata';
    const onLoaded = () => {
      if (audio.duration && !isNaN(audio.duration) && isFinite(audio.duration)) {
        audioDurationCache.set(track.audioUrl, audio.duration);
        setDuration(audio.duration);
      }
    };
    audio.addEventListener('loadedmetadata', onLoaded);
    return () => {
      audio.removeEventListener('loadedmetadata', onLoaded);
      audio.src = '';
    };
  }, [track.audioUrl, track.duration]);

  const formatted =
    duration && duration > 0
      ? `${Math.floor(duration / 60)}:${Math.floor(duration % 60) < 10 ? '0' : ''}${Math.floor(duration % 60)}`
      : '—';

  return (
    <span className={`vault-track-duration ${isTrackCurrent && isPlaying ? 'is-playing' : ''}`}>
      {formatted}
    </span>
  );
};

// 2. LARGE ROW LIST (DISCOGRAPHY RELEASE BLOCK)
export const VaultReleaseBlock = ({
  project,
  index,
  catNumber,
  isPlaying,
  currentTrack,
  onHover,
  onClick,
  onQuickPlay,
  onPlayTrack,
  onDelete,
}) => {
  const coverSrc = project.coverImageUrl ? formatUrl(project.coverImageUrl) : '';
  const formatTitle = formatLabel(project);
  const trackCount = `${project.tracks?.length || 0} şarkı`;
  const year = project.createdAt
    ? new Date(project.createdAt).getFullYear()
    : new Date().getFullYear();

  const isProjectPlaying =
    currentTrack && project.tracks?.some((t) => t._id === currentTrack._id);

  return (
    <div
      className={`vault-release-block ${isProjectPlaying ? 'is-active-project' : ''}`}
      onMouseEnter={() => onHover(project, index)}
    >
      <div className="vault-release-header">
        <div className="vault-release-cover-wrap" onClick={onClick} title="Projeyi Aç">
          {coverSrc ? (
            <img src={coverSrc} alt="" className="vault-release-cover" />
          ) : (
            <div className="vault-release-cover-empty">Görsel Yok</div>
          )}
        </div>

        <div className="vault-release-meta">
          <h2 className="vault-release-title" onClick={onClick} title="Projeyi Aç">
            {project.title || 'Başlıksız Proje'}
          </h2>
          <div className="vault-release-sub">
            <span>{formatTitle}</span>
            <span className="vault-release-dot">•</span>
            <span>{year}</span>
            <span className="vault-release-dot">•</span>
            <span>{trackCount}</span>
            <span className="vault-release-cat-badge">{catNumber}</span>
          </div>

          <div className="vault-release-actions" onClick={(e) => e.stopPropagation()}>
            <button
              className={`vault-release-play-btn ${isProjectPlaying && isPlaying ? 'is-playing' : ''}`}
              onClick={() => onQuickPlay(project)}
              title={isProjectPlaying && isPlaying ? 'Durdur' : 'Tümünü Çal'}
            >
              <PlayPauseSvg isPlaying={isProjectPlaying && isPlaying} size={18} playOffset />
            </button>

            {onDelete && (
              <button onClick={() => onDelete(project._id)} className="vault-release-del-btn" title="Projeyi Sil">
                <TrashSvg size={14} />
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="vault-release-tracklist">
        {!project.tracks || project.tracks.length === 0 ? (
          <div className="vault-release-no-tracks">Bu projede henüz kayıtlı parça yok.</div>
        ) : (
          <>
            <div className="vault-tracklist-head">
              <span className="vault-tl-col-num">#</span>
              <span className="vault-tl-col-title">Başlık</span>
              <span className="vault-tl-col-time">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10" />
                  <polyline points="12 6 12 12 16 14" />
                </svg>
              </span>
            </div>

            <div className="vault-tracklist-body">
              {project.tracks.map((track, tIdx) => {
                const isTrackCurrent = currentTrack?._id === track._id;
                return (
                  <div
                    key={track._id || tIdx}
                    className={`vault-track-row ${isTrackCurrent ? 'is-current' : ''}`}
                    onClick={() => onPlayTrack(track, project)}
                  >
                    <div className="vault-track-row-num">
                      <span className="vault-track-idx-num">{tIdx + 1}</span>
                      <button
                        type="button"
                        className={`vault-track-play-icon ${isTrackCurrent && isPlaying ? 'is-playing' : ''}`}
                      >
                        <PlayPauseSvg isPlaying={isTrackCurrent && isPlaying} size={11} />
                      </button>
                    </div>
                    <div className="vault-track-row-info">
                      <span className="vault-track-row-name">{track.title}</span>
                      <span className="vault-track-row-artist">
                        {resolveArtistName(null, project, null, 'BERAT')}
                      </span>
                    </div>
                    <div className="vault-track-row-right">
                      <TrackDurationItem track={track} isTrackCurrent={isTrackCurrent} isPlaying={isPlaying} />
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

// 3. 1x1 SQUARE ALBUM GRID CARD
export const VaultAlbumGridCard = ({
  project,
  index,
  isFocused,
  isCurrentPlaying,
  isPlaying,
  onHover,
  onClick,
  onQuickPlay,
}) => {
  const coverSrc = project.coverImageUrl ? formatUrl(project.coverImageUrl) : '';
  const formatTitle = formatLabel(project);
  const year = project.createdAt
    ? new Date(project.createdAt).getFullYear()
    : new Date().getFullYear();

  return (
    <div
      className={`vault-album-card ${isFocused ? 'is-focused' : ''} ${isCurrentPlaying ? 'is-playing-now' : ''}`}
      onMouseEnter={() => onHover(project, index)}
      onClick={onClick}
    >
      <div className="vault-album-art-wrap">
        {coverSrc ? (
          <img src={coverSrc} alt="" className="vault-album-art" />
        ) : (
          <div className="vault-album-art-empty">Kapak Yok</div>
        )}
        <button
          className={`vault-album-play-btn ${isCurrentPlaying && isPlaying ? 'is-playing' : ''}`}
          onClick={(e) => {
            e.stopPropagation();
            onQuickPlay(project);
          }}
          title={isCurrentPlaying && isPlaying ? 'Durdur' : 'Oynat'}
        >
          <PlayPauseSvg isPlaying={isCurrentPlaying && isPlaying} size={16} playOffset />
        </button>
      </div>

      <div className="vault-album-info">
        <span className="vault-album-title" title={project.title}>
          {project.title || 'Başlıksız'}
        </span>
        <div className="vault-album-meta">
          <span>{year}</span>
          <span>•</span>
          <span>{formatTitle}</span>
        </div>
      </div>
    </div>
  );
};

// 4. VAULT SORT BAR (FOR COMFORTABLE & GRID VIEWS)
const SORT_OPTIONS = [
  { key: 'cat', label: 'Katalog', title: 'Kataloğa göre sırala' },
  { key: 'title', label: 'Proje / Başlık', title: 'Başlığa göre sırala (A-Z / Z-A)' },
  { key: 'format', label: 'Tür', title: 'Türe göre sırala (Albüm / EP / Single)' },
  { key: 'tracks', label: 'Parça', title: 'Parça sayısına göre sırala' },
  { key: 'year', label: 'Yıl', title: 'Tarihe / Yıla göre sırala' },
];

export const VaultSortBar = ({ sortConfig, onSort }) => (
  <div className="vault-view-sort-bar">
    <div className="vault-sort-bar-left">
      <span className="vault-sort-bar-label">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <line x1="21" y1="10" x2="3" y2="10" />
          <line x1="21" y1="6" x2="3" y2="6" />
          <line x1="21" y1="14" x2="3" y2="14" />
          <line x1="21" y1="18" x2="7" y2="18" />
        </svg>
        Sırala:
      </span>
    </div>

    <div className="vault-sort-chips">
      {SORT_OPTIONS.map((opt) => (
        <button
          key={opt.key}
          type="button"
          className={`vault-sort-chip ${sortConfig.key === opt.key && sortConfig.direction ? 'is-active' : ''}`}
          onClick={() => onSort(opt.key)}
          title={opt.title}
        >
          <span>{opt.label}</span>
          {sortConfig.key === opt.key && sortConfig.direction && (
            <span className="vault-sort-arrow">{sortConfig.direction === 'asc' ? '↑' : '↓'}</span>
          )}
        </button>
      ))}
    </div>
  </div>
);
