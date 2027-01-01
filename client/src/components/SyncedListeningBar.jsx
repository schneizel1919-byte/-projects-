import { useEffect, useRef, useState, useContext } from 'react';
import { formatUrl } from '../utils/formatUrl';
import { PlayerContext } from '../context/PlayerContext';
import WaveformScrubber from './WaveformScrubber';

function fmt(sec) {
  if (!isFinite(sec) || isNaN(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

/**
 * Synchronized Listening Session Bar ("BİRLİKTE DİNLE")
 * Keeps both friends' audio streams locked to the exact same play/pause & timestamp via Socket.io.
 */
const SyncedListeningBar = ({ session, friendName, onSync, onEnd }) => {
  const { isPlaying: globalPlaying, togglePlay: toggleGlobalPlay } = useContext(PlayerContext);
  const audioRef = useRef(null);
  const lastTrackUrlRef = useRef('');
  const [currentTime, setCurrentTime] = useState(session?.currentTime || 0);
  const [duration, setDuration] = useState(0);
  const [needsUserGesture, setNeedsUserGesture] = useState(false);

  const track = session?.track;
  const fullAudioUrl = track?.audioUrl ? formatUrl(track.audioUrl) : '';

  // Sync audio element with incoming Socket.io session state
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !session || !fullAudioUrl) return;

    if (lastTrackUrlRef.current !== fullAudioUrl) {
      lastTrackUrlRef.current = fullAudioUrl;
      audio.src = fullAudioUrl;
      audio.load();
    }

    // Compensate for elapsed network time while playing
    const elapsedSec = session.isPlaying && session.updatedAt
      ? Math.max(0, (Date.now() - session.updatedAt) / 1000)
      : 0;
    const targetTime = Math.max(0, (session.currentTime || 0) + elapsedSec);

    if (Math.abs((audio.currentTime || 0) - targetTime) > 0.75) {
      try {
        audio.currentTime = targetTime;
      } catch {
        // will seek once metadata loads
      }
    }

    if (session.isPlaying) {
      if (globalPlaying) toggleGlobalPlay();
      audio
        .play()
        .then(() => setNeedsUserGesture(false))
        .catch(() => setNeedsUserGesture(true));
    } else {
      audio.pause();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.updatedAt, session?.isPlaying, session?.currentTime, fullAudioUrl]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onTime = () => setCurrentTime(audio.currentTime || 0);
    const onMeta = () => {
      setDuration(audio.duration || 0);
      if (session?.currentTime > 0) {
        const elapsed = session.isPlaying && session.updatedAt
          ? Math.max(0, (Date.now() - session.updatedAt) / 1000)
          : 0;
        audio.currentTime = Math.min(audio.duration || 9999, session.currentTime + elapsed);
      }
    };
    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('loadedmetadata', onMeta);
    return () => {
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('loadedmetadata', onMeta);
    };
  }, [session?.currentTime, session?.isPlaying, session?.updatedAt]);

  if (!session || !track) return null;

  const handleToggle = () => {
    const audio = audioRef.current;
    const nowTime = audio?.currentTime || currentTime || 0;
    if (needsUserGesture && session.isPlaying && audio) {
      audio.play().then(() => setNeedsUserGesture(false)).catch(() => {});
      return;
    }
    onSync({ isPlaying: !session.isPlaying, currentTime: nowTime });
  };

  const handleSeek = (sec) => {
    if (audioRef.current) audioRef.current.currentTime = sec;
    setCurrentTime(sec);
    onSync({ isPlaying: session.isPlaying, currentTime: sec });
  };

  return (
    <div className="sync-listen-bar">
      <audio ref={audioRef} preload="metadata" crossOrigin="anonymous" />

      <div className="sync-listen-top">
        <div className="sync-listen-left">
          <span className="sync-live-dot" />
          {track.coverImageUrl && (
            <img src={formatUrl(track.coverImageUrl)} alt="" className="sync-listen-cover" />
          )}
          <div className="sync-listen-meta">
            <span className="sync-listen-kicker">
              SENKRON DİNLEME ODASI // {friendName} İLE CANLI
            </span>
            <span className="sync-listen-title">{track.title}</span>
          </div>
        </div>

        <div className="sync-listen-controls">
          <button
            type="button"
            className={`sync-listen-play-btn ${session.isPlaying && !needsUserGesture ? 'is-playing' : ''}`}
            onClick={handleToggle}
          >
            {needsUserGesture
              ? 'SESİ AÇ ▸'
              : session.isPlaying
              ? 'DURAKLAT'
              : 'OYNAT ▸'}
          </button>
          <button type="button" className="social-mini-btn is-danger" onClick={onEnd}>
            BİTİR
          </button>
        </div>
      </div>

      <div className="sync-listen-wave-row">
        <div style={{ flex: 1, minWidth: 0 }}>
          <WaveformScrubber
            audioUrl={fullAudioUrl}
            cacheKey={`sync-${track._id || track.audioUrl}`}
            currentTime={currentTime}
            duration={duration}
            onSeek={handleSeek}
            barCount={68}
            height={26}
            compact
          />
        </div>
        <span className="ttl-track-time">
          {fmt(currentTime)} / {fmt(duration)}
        </span>
      </div>
    </div>
  );
};

export default SyncedListeningBar;
