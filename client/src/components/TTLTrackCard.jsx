import { useState, useEffect, useRef, useCallback, useContext } from 'react';
import api from '../api/axios';
import { PlayerContext } from '../context/PlayerContext';
import { formatUrl } from '../utils/formatUrl';
import WaveformScrubber from './WaveformScrubber';
import toast from 'react-hot-toast';

function fmtAudioTime(sec) {
  if (!isFinite(sec) || isNaN(sec) || sec < 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function fmtRemaining(ms) {
  if (ms <= 0) return 'SÜRESİ DOLDU';
  const totalSec = Math.floor(ms / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (days > 0) return `${days}G ${hours}S`;
  if (hours > 0) return `${hours}S ${String(mins).padStart(2, '0')}D`;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/**
 * Stream-Only, No-Download, TTL-Enforced Audio Card for Direct Chat
 * - Never exposes raw /uploads/ audioUrl in DOM
 * - Fetches bytes strictly via authenticated /api/social/stream/:token as transient in-memory Blob
 * - Blocks right-click / download UI and auto-revokes + pauses on TTL expiry
 */
const TTLTrackCard = ({ sharedTrack, isMine, hideCopyLink = false, jumpRequest = null }) => {
  const { isPlaying: globalPlaying, togglePlay: toggleGlobalPlay } = useContext(PlayerContext);
  const expiresAtMs = sharedTrack?.expiresAt ? new Date(sharedTrack.expiresAt).getTime() : 0;
  const [remainingMs, setRemainingMs] = useState(() => Math.max(0, expiresAtMs - Date.now()));
  const [forceExpired, setForceExpired] = useState(Boolean(sharedTrack?.isExpired));
  const [denyReason, setDenyReason] = useState('');

  const [isLoadingStream, setIsLoadingStream] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [activeBlobUrl, setActiveBlobUrl] = useState(null);

  const audioRef = useRef(null);
  const blobUrlRef = useRef(null);

  const isExpired = forceExpired || remainingMs <= 0 || !sharedTrack?.streamToken;

  const revokeStream = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute('src');
      audioRef.current.load();
    }
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }
    setActiveBlobUrl(null);
    setIsPlaying(false);
  }, []);

  // Live 1s TTL countdown + automatic kill switch on expiry
  useEffect(() => {
    if (!expiresAtMs || forceExpired) return;
    const timer = setInterval(() => {
      const left = Math.max(0, expiresAtMs - Date.now());
      setRemainingMs(left);
      if (left <= 0) {
        setForceExpired(true);
        revokeStream();
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [expiresAtMs, forceExpired, revokeStream]);

  // Cleanup Blob URL on unmount
  useEffect(() => {
    return () => revokeStream();
  }, [revokeStream]);

  // Bind audio element events
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onTime = () => setCurrentTime(audio.currentTime || 0);
    const onMeta = () => setDuration(audio.duration || 0);
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onEnded = () => setIsPlaying(false);

    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('loadedmetadata', onMeta);
    audio.addEventListener('play', onPlay);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('ended', onEnded);
    return () => {
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('loadedmetadata', onMeta);
      audio.removeEventListener('play', onPlay);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('ended', onEnded);
    };
  }, []);

  const handleTogglePlay = async () => {
    if (isExpired) {
      toast.error('Bu paylaşımın dinleme süresi doldu.');
      return;
    }
    const audio = audioRef.current;
    if (!audio) return;

    if (blobUrlRef.current) {
      if (isPlaying) {
        audio.pause();
      } else {
        if (globalPlaying) toggleGlobalPlay();
        audio.play().catch(() => {});
      }
      return;
    }

    setIsLoadingStream(true);
    try {
      const response = await api.get(
        `/api/social/stream/${encodeURIComponent(sharedTrack.streamToken)}`,
        { responseType: 'blob' }
      );
      const url = URL.createObjectURL(response.data);
      blobUrlRef.current = url;
      setActiveBlobUrl(url);
      audio.src = url;
      audio.load();
      if (globalPlaying) toggleGlobalPlay();
      await audio.play();
    } catch (err) {
      if (err?.response?.status === 403 || err?.response?.status === 410) {
        setForceExpired(true);
        setDenyReason('ERİŞİM KAPALI — SÜRE DOLDU VEYA YETKİ SONLANDIRILDI.');
        revokeStream();
      }
    } finally {
      setIsLoadingStream(false);
    }
  };

  const handleCopySignedLink = () => {
    if (isExpired || !sharedTrack?.streamToken) return;
    const url = `${window.location.origin}/shared-demo/${encodeURIComponent(sharedTrack.streamToken)}`;
    navigator.clipboard.writeText(url);
    toast.success('HMAC-SHA256 imzalı dinleme linki kopyalandı.');
  };

  // Handle @MM:SS timestamp jumps clicked from chat messages
  useEffect(() => {
    if (!jumpRequest || isExpired) return;
    const targetSec = Math.max(0, Number(jumpRequest.time) || 0);
    const audio = audioRef.current;
    if (!audio) return;

    const seekAndPlay = () => {
      audio.currentTime = targetSec;
      setCurrentTime(targetSec);
      if (globalPlaying) toggleGlobalPlay();
      audio.play().catch(() => {});
    };

    if (blobUrlRef.current) {
      seekAndPlay();
      return;
    }

    let cancelled = false;
    api
      .get(`/api/social/stream/${encodeURIComponent(sharedTrack.streamToken)}`, { responseType: 'blob' })
      .then((response) => {
        if (cancelled) return;
        const url = URL.createObjectURL(response.data);
        blobUrlRef.current = url;
        setActiveBlobUrl(url);
        audio.src = url;
        audio.load();
        const onReady = () => {
          audio.removeEventListener('loadedmetadata', onReady);
          seekAndPlay();
        };
        audio.addEventListener('loadedmetadata', onReady);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jumpRequest?.nonce]);

  const handleSeekDirect = (targetSeconds) => {
    if (isExpired || !audioRef.current || !duration) return;
    const safe = Math.max(0, Math.min(duration, targetSeconds));
    audioRef.current.currentTime = safe;
    setCurrentTime(safe);
  };

  return (
    <div
      className={`ttl-track-card ${isMine ? 'is-mine' : ''} ${isExpired ? 'is-expired' : ''}`}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Hidden protected audio element — never exposes controls or download */}
      <audio
        ref={audioRef}
        preload="none"
        controlsList="nodownload noplaybackrate"
        style={{ display: 'none' }}
      />

      <div className="ttl-track-top">
        <div className="ttl-track-cover-wrap">
          {sharedTrack.coverImageUrl ? (
            <img
              src={formatUrl(sharedTrack.coverImageUrl)}
              alt=""
              className="ttl-track-cover"
              draggable={false}
            />
          ) : (
            <div className="ttl-track-cover-empty">♪</div>
          )}
        </div>

        <div className="ttl-track-meta">
          <div className="ttl-track-badges">
            <span className="ttl-track-nodownload-badge">HMAC-SHA256 // İNDİRME KAPALI</span>
            <span className={`ttl-track-timer-badge ${isExpired ? 'is-expired' : ''}`}>
              {isExpired ? 'SÜRESİ DOLDU' : `KALAN ${fmtRemaining(remainingMs)}`}
            </span>
          </div>
          <span className="ttl-track-title">{sharedTrack.title || 'BAŞLIKSIZ PARÇA'}</span>
          <span className="ttl-track-artist">
            {sharedTrack.artistName}
            {sharedTrack.projectTitle ? ` / ${sharedTrack.projectTitle}` : ''}
          </span>
        </div>

        <button
          type="button"
          className={`ttl-track-play-btn ${isPlaying ? 'is-playing' : ''}`}
          onClick={handleTogglePlay}
          disabled={isExpired || isLoadingStream}
          title={isExpired ? 'Erişim süresi doldu' : isPlaying ? 'Duraklat' : 'Dinle'}
        >
          {isLoadingStream ? (
            <span className="player-btn-buffer-spin" />
          ) : isExpired ? (
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square">
              <rect x="4" y="11" width="16" height="10" />
              <path d="M8 11V7a4 4 0 0 1 8 0v4" />
            </svg>
          ) : isPlaying ? (
            <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
              <rect x="5" y="4" width="4.5" height="16" />
              <rect x="14.5" y="4" width="4.5" height="16" />
            </svg>
          ) : (
            <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" style={{ marginLeft: '2px' }}>
              <polygon points="6,4 20,12 6,20" />
            </svg>
          )}
        </button>
      </div>

      {!isExpired ? (
        <div className="ttl-track-footer-wrap">
          <div className="ttl-track-progress-row">
            <div style={{ flex: 1, minWidth: 0 }}>
              <WaveformScrubber
                audioUrl={activeBlobUrl}
                cacheKey={sharedTrack.trackId || sharedTrack.title}
                currentTime={currentTime}
                duration={duration}
                onSeek={handleSeekDirect}
                barCount={52}
                height={28}
                compact
              />
            </div>
            <span className="ttl-track-time">
              {fmtAudioTime(currentTime)} / {fmtAudioTime(duration)}
            </span>
          </div>
          {!hideCopyLink && sharedTrack.streamToken && (
            <div className="ttl-track-action-row">
              <span className="ttl-track-algo-note">ALICIYA KİLİTLİ İMZALI AKIŞ</span>
              <button
                type="button"
                className="ttl-track-copy-link-btn"
                onClick={handleCopySignedLink}
                title="HMAC-SHA256 imzalı paylaşım linkini kopyala"
              >
                İMZALI LİNK KOPYALA
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="ttl-track-expired-note">
          {denyReason || `ERİŞİM KAPALI — SÜRELİ PAYLAŞIM (${sharedTrack.ttlLabel || 'TTL'}) SONA ERDİ.`}
        </div>
      )}
    </div>
  );
};

export default TTLTrackCard;
