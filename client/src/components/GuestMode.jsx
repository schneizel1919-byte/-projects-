import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import toast from 'react-hot-toast';
import TimeDisplay from './TimeDisplay';
import ColorModeToggle from './ColorModeToggle';
import { formatUrl } from '../utils/formatUrl';
import { useAudioAnalyser } from '../utils/audioEngine';

const API = import.meta.env.VITE_API_URL || 'http://localhost:5001';

const getGuestToken = () => {
  let token = localStorage.getItem('guestToken');
  if (!token) {
    token = crypto.randomUUID();
    localStorage.setItem('guestToken', token);
  }
  return token;
};

function fmtTime(s) {
  if (!isFinite(s) || isNaN(s) || s < 0) return '00:00';
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

function fmtSize(bytes) {
  if (!bytes) return '';
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(1)} MB`;
}

const ARCHIVE_PILLARS = [
  {
    code: '01',
    title: 'KAYIPSIZ ÖNİZLEME',
    desc: 'MP3, WAV ve FLAC demolarını anında tarayıcı içi frekans analizörüyle test et.',
  },
  {
    code: '02',
    title: 'ALBÜM & EP KATALOĞU',
    desc: 'Projelerini katalog numarası, kapak kadrajı ve gizli paylaşım linkiyle organize et.',
  },
  {
    code: '03',
    title: 'SANATÇI MONOGRAFİSİ',
    desc: 'Kendi tema paletin, diskografin ve arşiv notlarınla özel vitrin sayfanı yayınla.',
  },
];

const BAR_COUNT = 44;

const GuestMode = () => {
  const [tracks, setTracks] = useState([]);
  const [title, setTitle] = useState('');
  const [audioFile, setAudioFile] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  const [activeTrack, setActiveTrack] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const audioRef = useRef(null);
  const canvasRef = useRef(null);
  const guestToken = getGuestToken();

  const { getFrequencyData } = useAudioAnalyser(audioRef, 1);

  useEffect(() => {
    axios
      .get(`${API}/api/guest/${guestToken}`)
      .then((r) => setTracks(r.data))
      .catch(() => { });
  }, [guestToken]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onTime = () => setCurrentTime(audio.currentTime || 0);
    const onMeta = () => setDuration(audio.duration || 0);
    const onEnded = () => setIsPlaying(false);
    const onPause = () => setIsPlaying(false);
    const onPlay = () => setIsPlaying(true);

    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('loadedmetadata', onMeta);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('play', onPlay);
    return () => {
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('loadedmetadata', onMeta);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('play', onPlay);
    };
  }, [activeTrack]);

  // Live 0px Architectural Frequency Spectrum Canvas
  useEffect(() => {
    let rafId = 0;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const targetW = Math.floor(rect.width * dpr);
        const targetH = Math.floor(rect.height * dpr);
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, rect.width, rect.height);

        const styles = getComputedStyle(document.documentElement);
        const accent = styles.getPropertyValue('--accent-color').trim() || '#ffffff';
        const dim = styles.getPropertyValue('--gray-border').trim() || 'rgba(255,255,255,0.16)';

        const freq = isPlaying ? getFrequencyData() : null;
        const gap = 3;
        const barW = Math.max(2, (rect.width - gap * (BAR_COUNT - 1)) / BAR_COUNT);
        const nowSec = performance.now() / 1000;

        for (let i = 0; i < BAR_COUNT; i++) {
          let level = 0.08 + 0.04 * Math.sin(nowSec * 1.6 + i * 0.35);
          if (freq && freq.length > 0) {
            const binIndex = Math.min(freq.length - 1, Math.floor((i / BAR_COUNT) * (freq.length * 0.72)));
            const raw = (freq[binIndex] || 0) / 255;
            level = Math.max(0.08, Math.pow(raw, 0.85));
          }

          const barH = Math.max(3, Math.round(level * (rect.height - 6)));
          const x = i * (barW + gap);
          const y = rect.height - barH;

          ctx.fillStyle = isPlaying ? accent : dim;
          ctx.fillRect(x, y, barW, barH);
        }
      }
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, getFrequencyData]);

  const acceptAudioFile = (file) => {
    if (!file) return;
    if (!file.type.startsWith('audio/') && !/\.(mp3|wav|flac|ogg|m4a|aac)$/i.test(file.name)) {
      toast.error('Lütfen geçerli bir ses dosyası (.mp3, .wav, .flac) seçin.');
      return;
    }
    setAudioFile(file);
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^/.]+$/, ''));
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) acceptAudioFile(file);
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!audioFile) {
      toast.error('Lütfen bir ses dosyası seçin.');
      return;
    }
    setIsUploading(true);
    const form = new FormData();
    form.append('file', audioFile);
    form.append('title', title || audioFile.name);
    form.append('guestToken', guestToken);
    try {
      const { data } = await axios.post(`${API}/api/guest/upload`, form);
      setTracks([data, ...tracks]);
      setTitle('');
      setAudioFile(null);
      toast.success('Kayıt geçici arşive eklendi.');
    } catch (err) {
      console.error(err);
      toast.error('Yüklenemedi.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleDelete = async (id) => {
    await axios.delete(`${API}/api/guest/${guestToken}/${id}`);
    setTracks(tracks.filter((t) => t._id !== id));
    if (activeTrack?._id === id) {
      audioRef.current?.pause();
      setActiveTrack(null);
      setIsPlaying(false);
      setCurrentTime(0);
      setDuration(0);
    }
  };

  const handlePlayTrack = (track) => {
    if (activeTrack?._id === track._id) {
      if (isPlaying) {
        audioRef.current?.pause();
      } else {
        audioRef.current?.play().catch(() => { });
      }
      return;
    }
    setActiveTrack(track);
    setCurrentTime(0);
    setDuration(0);
    setTimeout(() => {
      if (audioRef.current) {
        audioRef.current.src = formatUrl(track.audioUrl);
        audioRef.current.load();
        audioRef.current.play().catch(() => { });
      }
    }, 30);
  };

  const handleSeek = (e) => {
    if (!audioRef.current || !duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    audioRef.current.currentTime = pct * duration;
    setCurrentTime(pct * duration);
  };

  const progress = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <div className="vault-fullscreen-container">
      <div className="studio-grain-overlay" />

      <header className="vault-top-bar" style={{ display: 'flex', justifyContent: 'space-between' }}>
        <div className="vault-brand-group">
          <Link to="/" className="vault-logo">
            [PROJECTS]
          </Link>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <ColorModeToggle />
          <Link to="/auth" className="btn-outline" style={{ padding: '8px 18px' }}>
            GİRİŞ / KAYIT
          </Link>
        </div>
      </header>

      <main className="vault-guest-stage">
        {/* LEFT: MONUMENTAL EDITORIAL SHOWCASE */}
        <section className="vault-guest-manifesto">
          <span className="vault-guest-watermark" aria-hidden="true">00</span>

          <div className="vault-guest-hero-block">
            <p className="vault-guest-kicker">ARCHIVE SYSTEM // 00</p>
            <h1 className="vault-guest-hero-title">
              PRIVATE<br />
              SOUND<br />
              <em>VAULT.</em>
            </h1>
            <p className="vault-guest-subtitle">
              Ham kayıtlar, yayınlanmamış demolar ve albüm katalogları için kapalı devre ses arşivi.
              Oturum açmadan geçici dinleme odasını kullanabilir veya kalıcı arşivini kurabilirsin.
            </p>
          </div>

          {/* 3-Row Editorial Capabilities Ledger (Fills central space with purpose) */}
          <div className="vault-guest-pillars">
            {ARCHIVE_PILLARS.map((item) => (
              <div key={item.code} className="vault-guest-pillar-row">
                <span className="vault-guest-pillar-code">{item.code}</span>
                <div className="vault-guest-pillar-body">
                  <span className="vault-guest-pillar-title">{item.title}</span>
                  <span className="vault-guest-pillar-desc">{item.desc}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="vault-guest-footer-cta">
            <div className="vault-guest-specs">
              <div className="vault-guest-spec-cell">
                <span className="vault-guest-spec-label">GEÇİCİ SAKLAMA</span>
                <span className="vault-guest-spec-val">24 SAAT / OTO-SİLİM</span>
              </div>
              <div className="vault-guest-spec-cell">
                <span className="vault-guest-spec-label">DESTEKLENEN FORMAT</span>
                <span className="vault-guest-spec-val">WAV / MP3 / FLAC</span>
              </div>
            </div>

            <Link to="/auth" className="vault-guest-auth-cta">
              <span>KALICI ARŞİVE GİRİŞ YAP</span>
              <span>→</span>
            </Link>
          </div>
        </section>

        {/* RIGHT: TEMPORARY LISTENING DECK + SPECTRUM + DRAG & DROP */}
        <section className="vault-guest-console-panel">
          <div className="vault-guest-console-inner">
            <div className="vault-guest-console-head">
              <span className="vault-guest-console-title">GEÇİCİ DİNLEME ODASI</span>
              <span className="vault-guest-console-meta">
                {isPlaying ? '● CANLI SİNYAL' : `${tracks.length} KAYIT`}
              </span>
            </div>

            {/* Live Frequency Spectrum Visualizer Module */}
            <div className="vault-guest-spectrum-box">
              <div className="vault-guest-spectrum-head">
                <span className="vault-guest-spectrum-label">
                  {activeTrack ? activeTrack.title : 'SPEKTRUM // BEKLEMEDE'}
                </span>
                <span className="vault-guest-spectrum-time">
                  {activeTrack ? `${fmtTime(currentTime)} / ${fmtTime(duration)}` : '00:00 / 00:00'}
                </span>
              </div>
              <canvas ref={canvasRef} className="vault-guest-spectrum-canvas" />
              {activeTrack && (
                <div className="vault-guest-deck-controls">
                  <button
                    type="button"
                    className="vault-guest-deck-play"
                    onClick={() => handlePlayTrack(activeTrack)}
                    title={isPlaying ? 'Duraklat' : 'Oynat'}
                  >
                    {isPlaying ? (
                      <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor">
                        <rect x="5" y="4" width="4.5" height="16" />
                        <rect x="14.5" y="4" width="4.5" height="16" />
                      </svg>
                    ) : (
                      <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" style={{ marginLeft: '2px' }}>
                        <polygon points="6,4 20,12 6,20" />
                      </svg>
                    )}
                  </button>
                  <div className="vault-guest-scrubber" onClick={handleSeek}>
                    <div className="vault-guest-scrubber-fill" style={{ width: `${progress}%` }} />
                  </div>
                </div>
              )}
            </div>

            <form onSubmit={handleUpload} className="vault-guest-form">
              <label className="vault-modal-label" htmlFor="guest-track-title">
                <span>PARÇA BAŞLIĞI</span>
              </label>
              <input
                id="guest-track-title"
                name="title"
                className="vault-modal-input"
                type="text"
                placeholder="DEMO_01"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />

              <label className="vault-modal-label" htmlFor="guestAudioInput">
                <span>SES DOSYASI</span>
                {audioFile && <span className="vault-modal-tag">{fmtSize(audioFile.size)}</span>}
              </label>
              <div
                className={`vault-guest-dropzone-large ${isDragging ? 'is-drag-over' : ''} ${audioFile ? 'has-file' : ''}`}
                onClick={() => document.getElementById('guestAudioInput')?.click()}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
              >
                <span className="vault-guest-dropzone-main">
                  {audioFile
                    ? audioFile.name
                    : isDragging
                      ? 'DOSYAYI BURAYA BIRAK'
                      : 'SES DOSYASINI SÜRÜKLE VEYA SEÇ'}
                </span>
                <span className="vault-guest-dropzone-sub">
                  {audioFile ? 'DEĞİŞTİRMEK İÇİN TIKLA' : '.MP3 / .WAV / .FLAC'}
                </span>
                <input
                  id="guestAudioInput"
                  name="file"
                  type="file"
                  accept="audio/*"
                  style={{ display: 'none' }}
                  onChange={(e) => acceptAudioFile(e.target.files?.[0])}
                />
              </div>

              <button
                type="submit"
                className="btn-primary"
                style={{ width: '100%' }}
                disabled={isUploading}
              >
                {isUploading ? 'YÜKLENİYOR...' : 'GEÇİCİ ARŞİVE YÜKLE'}
              </button>
            </form>

            {/* Hidden Native Audio with CORS for Web Audio Analyser */}
            <audio ref={audioRef} preload="metadata" crossOrigin="anonymous" style={{ display: 'none' }} />

            {/* Temporary Queue List / Structured Empty State */}
            <div className="vault-guest-queue-section">
              <div className="vault-guest-queue-head">
                <span>GEÇİCİ KAYIT LİSTESİ</span>
                <span>{tracks.length} PARÇA</span>
              </div>

              {tracks.length === 0 ? (
                <div className="vault-guest-empty-panel">
                  <span className="vault-guest-empty-title">OTURUM BOŞ</span>
                  <span className="vault-guest-empty-sub">
                    Yukarıya bir demo sürükleyip yüklediğinde burada anında çalabilirsin.
                  </span>
                </div>
              ) : (
                <div className="vault-guest-track-list">
                  {tracks.map((t, i) => {
                    const isCurrent = activeTrack?._id === t._id;
                    return (
                      <div
                        key={t._id}
                        className={`vault-guest-track-row ${isCurrent ? 'is-playing' : ''}`}
                      >
                        <div
                          style={{ display: 'flex', alignItems: 'center', gap: '14px', flex: 1, minWidth: 0, cursor: 'pointer' }}
                          onClick={() => handlePlayTrack(t)}
                        >
                          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', letterSpacing: '0.14em', color: 'var(--text-dim)' }}>
                            {String(i + 1).padStart(2, '0')}
                          </span>
                          <button
                            type="button"
                            className={`vault-play-badge ${isCurrent && isPlaying ? 'is-playing' : ''}`}
                          >
                            {isCurrent && isPlaying ? (
                              <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor">
                                <rect x="5" y="4" width="4.5" height="16" />
                                <rect x="14.5" y="4" width="4.5" height="16" />
                              </svg>
                            ) : (
                              <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor">
                                <polygon points="6,4 20,12 6,20" />
                              </svg>
                            )}
                          </button>
                          <span
                            style={{
                              fontFamily: 'var(--font-display)',
                              fontSize: '18px',
                              letterSpacing: '0.04em',
                              textTransform: 'uppercase',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {t.title}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDelete(t._id)}
                          className="vault-del-btn"
                          title="Sil"
                        >
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" strokeLinejoin="miter">
                            <line x1="3" y1="6" x2="21" y2="6" />
                            <path d="M19 6v14H5V6" />
                            <path d="M8 6V4h8v2" />
                          </svg>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </section>
      </main>

      <footer className="studio-bottom-bar">
        <div className="studio-bottom-status">[PROJECTS] // GUEST SESSION</div>
        <div className="studio-bottom-clock">
          <TimeDisplay />
        </div>
      </footer>
    </div>
  );
};

export default GuestMode;
