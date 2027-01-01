import { useState, useEffect } from 'react';
import { formatUrl } from '../utils/formatUrl';
import { useScrambleText } from '../utils/scrambleText';
import { resolveArtistName } from '../utils/resolveArtistName';
import { getReleaseFormat } from '../utils/releaseFormat';

const formatLabel = (project) => {
  const tag = getReleaseFormat(project);
  if (tag === '[ALBUM]') return 'ALBÜM';
  if (tag === '[EP]') return 'EP';
  return 'SINGLE';
};

const PlayPauseSvg = ({ isPlaying, size = 12, playOffset = false }) =>
  isPlaying ? (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
      <rect x="5" y="4" width="4.5" height="16" />
      <rect x="14.5" y="4" width="4.5" height="16" />
    </svg>
  ) : (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" style={playOffset ? { marginLeft: '2px' } : undefined}>
      <polygon points="6,4 20,12 6,20" />
    </svg>
  );

const TrashSvg = ({ size = 13 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" strokeLinejoin="miter">
    <line x1="3" y1="6" x2="21" y2="6" />
    <path d="M19 6v14H5V6" />
    <path d="M8 6V4h8v2" />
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

  const title = project.title || 'BAŞLIKSIZ PROJE';
  const formatTag = getReleaseFormat(project);
  const trackCount = `${project.tracks?.length || 0} PARÇA`;
  const year = project.createdAt
    ? new Date(project.createdAt).getFullYear()
    : new Date().getFullYear();

  const { displayText: titleText, startScramble: scrambleTitle, resetText: resetTitle } =
    useScrambleText(title, { duration: 200 });
  const { displayText: catText, startScramble: scrambleCat, resetText: resetCat } =
    useScrambleText(catNumber, { duration: 200 });
  const { displayText: formatText, startScramble: scrambleFormat, resetText: resetFormat } =
    useScrambleText(formatTag, { duration: 200 });
  const { displayText: trackText, startScramble: scrambleTracks, resetText: resetTracks } =
    useScrambleText(trackCount, { duration: 200 });
  const { displayText: yearText, startScramble: scrambleYear, resetText: resetYear } =
    useScrambleText(String(year), { duration: 200 });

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
          <PlayPauseSvg isPlaying={isCurrentPlaying && isPlaying} size={11} />
        </button>
      </div>
    </li>
  );
};

// Global duration cache for audio metadata
const audioDurationCache = new Map();

const TrackDurationItem = ({ track, isTrackCurrent, isPlaying }) => {
  const [fetchedDuration, setFetchedDuration] = useState(() => {
    if (track.audioUrl && audioDurationCache.has(track.audioUrl)) {
      return audioDurationCache.get(track.audioUrl);
    }
    return null;
  });

  useEffect(() => {
    if (track.duration && track.duration > 0) return;
    if (!track.audioUrl) return;
    if (audioDurationCache.has(track.audioUrl)) return;
    const audio = new Audio();
    audio.src = formatUrl(track.audioUrl);
    audio.preload = 'metadata';
    const onLoaded = () => {
      if (audio.duration && !isNaN(audio.duration) && isFinite(audio.duration)) {
        audioDurationCache.set(track.audioUrl, audio.duration);
        setFetchedDuration(audio.duration);
      }
    };
    audio.addEventListener('loadedmetadata', onLoaded);
    return () => {
      audio.removeEventListener('loadedmetadata', onLoaded);
      audio.src = '';
    };
  }, [track.audioUrl, track.duration]);

  const duration =
    track.duration && track.duration > 0
      ? track.duration
      : track.audioUrl && audioDurationCache.has(track.audioUrl)
      ? audioDurationCache.get(track.audioUrl)
      : fetchedDuration;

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

// 2. EDITORIAL DISCOGRAPHY BLOCK (COMFORTABLE)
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
  onEdit,
  onDelete,
}) => {
  const coverSrc = project.coverImageUrl ? formatUrl(project.coverImageUrl) : '';
  const formatTitle = formatLabel(project);
  const trackCount = `${project.tracks?.length || 0} PARÇA`;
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
            <div className="vault-release-cover-empty">GÖRSEL YOK</div>
          )}
        </div>

        <div className="vault-release-meta">
          <h2 className="vault-release-title" onClick={onClick} title="Projeyi Aç">
            {project.title || 'BAŞLIKSIZ PROJE'}
          </h2>
          <div className="vault-release-sub">
            <span>{formatTitle}</span>
            <span className="vault-release-dot">/</span>
            <span>{year}</span>
            <span className="vault-release-dot">/</span>
            <span>{trackCount}</span>
            <span className="vault-release-cat-badge">{catNumber}</span>
          </div>

          <div className="vault-release-actions" onClick={(e) => e.stopPropagation()}>
            <button
              className={`vault-release-play-btn ${isProjectPlaying && isPlaying ? 'is-playing' : ''}`}
              onClick={() => onQuickPlay(project)}
              title={isProjectPlaying && isPlaying ? 'Durdur' : 'Tümünü Çal'}
            >
              <PlayPauseSvg isPlaying={isProjectPlaying && isPlaying} size={11} />
              <span>{isProjectPlaying && isPlaying ? 'DURAKLAT' : 'OYNAT'}</span>
            </button>

            {onEdit && (
              <button
                type="button"
                onClick={() => onEdit(project)}
                className="vault-release-edit-btn"
                title="Projeyi Düzenle"
              >
                DÜZENLE
              </button>
            )}

            {onDelete && (
              <button onClick={() => onDelete(project._id)} className="vault-release-del-btn" title="Projeyi Sil">
                <TrashSvg size={13} />
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="vault-release-tracklist">
        {!project.tracks || project.tracks.length === 0 ? (
          <div className="vault-release-no-tracks">BU PROJEDE KAYITLI PARÇA BULUNMUYOR.</div>
        ) : (
          <>
            <div className="vault-tracklist-head">
              <span className="vault-tl-col-num">NO</span>
              <span className="vault-tl-col-title">PARÇA</span>
              <span className="vault-tl-col-time">SÜRE</span>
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
                      <span className="vault-track-idx-num">{String(tIdx + 1).padStart(2, '0')}</span>
                      <button
                        type="button"
                        className={`vault-track-play-icon ${isTrackCurrent && isPlaying ? 'is-playing' : ''}`}
                      >
                        <PlayPauseSvg isPlaying={isTrackCurrent && isPlaying} size={10} />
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

// 3. 1x1 ARCHIVAL LOOKBOOK GRID CARD
export const VaultAlbumGridCard = ({
  project,
  index,
  isFocused,
  isCurrentPlaying,
  isPlaying,
  onHover,
  onClick,
  onQuickPlay,
  onEdit,
  onDelete,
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
          <div className="vault-album-art-empty">KAPAK YOK</div>
        )}

        {(onEdit || onDelete) && (
          <div className="vault-album-card-actions" onClick={(e) => e.stopPropagation()}>
            {onEdit && (
              <button
                type="button"
                className="vault-album-mini-btn"
                onClick={() => onEdit(project)}
                title="Projeyi Düzenle"
              >
                DÜZ
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                className="vault-album-mini-btn is-danger"
                onClick={() => onDelete(project._id)}
                title="Projeyi Sil"
              >
                <TrashSvg size={11} />
              </button>
            )}
          </div>
        )}

        <button
          className={`vault-album-play-btn ${isCurrentPlaying && isPlaying ? 'is-playing' : ''}`}
          onClick={(e) => {
            e.stopPropagation();
            onQuickPlay(project);
          }}
          title={isCurrentPlaying && isPlaying ? 'Durdur' : 'Oynat'}
        >
          <PlayPauseSvg isPlaying={isCurrentPlaying && isPlaying} size={13} playOffset />
        </button>
      </div>

      <div className="vault-album-info">
        <span className="vault-album-title" title={project.title}>
          {project.title || 'BAŞLIKSIZ'}
        </span>
        <div className="vault-album-meta">
          <span>{year}</span>
          <span>/</span>
          <span>{formatTitle}</span>
        </div>
      </div>
    </div>
  );
};

// 4. VAULT SORT BAR (FOR COMFORTABLE & GRID VIEWS)
const SORT_OPTIONS = [
  { key: 'cat', label: 'KATALOG', title: 'Kataloğa göre sırala' },
  { key: 'title', label: 'BAŞLIK', title: 'Başlığa göre sırala (A-Z / Z-A)' },
  { key: 'format', label: 'TÜR', title: 'Türe göre sırala (Albüm / EP / Single)' },
  { key: 'tracks', label: 'PARÇA', title: 'Parça sayısına göre sırala' },
  { key: 'year', label: 'YIL', title: 'Tarihe / Yıla göre sırala' },
];

export const VaultSortBar = ({ sortConfig, onSort }) => (
  <div className="vault-view-sort-bar">
    <div className="vault-sort-bar-left">
      <span className="vault-sort-bar-label">SIRALAMA</span>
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
