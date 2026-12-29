import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import axios from 'axios';
import toast from 'react-hot-toast';
import TimeDisplay from './TimeDisplay';
import { formatUrl } from '../utils/formatUrl';

const API = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const getGuestToken = () => {
  let token = localStorage.getItem('guestToken');
  if (!token) {
    token = crypto.randomUUID();
    localStorage.setItem('guestToken', token);
  }
  return token;
};

const GuestMode = () => {
  const [tracks, setTracks] = useState([]);
  const [title, setTitle] = useState('');
  const [audioFile, setAudioFile] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [currentSrc, setCurrentSrc] = useState('');
  const audioRef = useRef(null);
  const guestToken = getGuestToken();

  useEffect(() => {
    axios
      .get(`${API}/api/guest/${guestToken}`)
      .then((r) => setTracks(r.data))
      .catch(() => {});
  }, [guestToken]);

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
      toast.success('Şarkı yüklendi.');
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
    if (currentSrc && tracks.find((t) => t._id === id)?.audioUrl === currentSrc) {
      setCurrentSrc('');
    }
  };

  const handlePlay = (url) => {
    const formatted = formatUrl(url);
    setCurrentSrc(formatted);
    setTimeout(() => audioRef.current?.play(), 50);
  };

  return (
    <div className="vault-fullscreen-container">
      <div className="studio-ambient-glow" />
      <div className="studio-grain-overlay" />

      <header className="vault-top-bar" style={{ display: 'flex', justifyContent: 'flex-start' }}>
        <div className="vault-brand-group">
          <Link to="/" className="vault-logo">
            [projects]
          </Link>
        </div>
      </header>

      <main className="vault-guest-stage">
        <div className="vault-guest-container">
          <div className="vault-guest-console-card">
            <div className="vault-guest-header">
              <h1 className="vault-guest-title">Şarkılarını Dene</h1>
              <p className="vault-guest-subtitle">
                Giriş yapmadan şarkı yükle ve dinle. Yüklenen dosyalar 24 saat sonra otomatik olarak silinir.
              </p>
            </div>

            <form onSubmit={handleUpload} className="vault-guest-form">
              <label className="vault-modal-label" htmlFor="guest-track-title">Şarkı Başlığı</label>
              <input
                id="guest-track-title"
                name="title"
                className="vault-modal-input"
                type="text"
                placeholder="Örn: Demo Track 01"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />

              <label className="vault-modal-label" htmlFor="guestAudioInput">Ses Dosyası (.mp3, .wav)</label>
              <div
                className="vault-file-dropzone"
                onClick={() => document.getElementById('guestAudioInput')?.click()}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.6 }}>
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                  <polyline points="17 8 12 3 7 8" />
                  <line x1="12" y1="3" x2="12" y2="15" />
                </svg>
                <span className="vault-file-dropzone-text">
                  {audioFile ? audioFile.name : 'Ses dosyası seç (.mp3, .wav)'}
                </span>
                <input
                  id="guestAudioInput"
                  name="file"
                  type="file"
                  accept="audio/*"
                  style={{ display: 'none' }}
                  onChange={(e) => setAudioFile(e.target.files[0])}
                />
              </div>

              <button
                type="submit"
                className="vault-action-link-btn is-primary"
                style={{ width: '100%', padding: '12px', marginTop: '12px' }}
                disabled={isUploading}
              >
                {isUploading ? 'Yükleniyor...' : 'Şarkıyı Yükle'}
              </button>
            </form>

            {currentSrc && (
              <audio
                ref={audioRef}
                src={currentSrc}
                controls
                style={{ width: '100%', marginBottom: '24px', display: 'block' }}
              />
            )}

            {tracks.length === 0 ? (
              <p style={{ color: 'rgba(255,255,255,0.35)', textAlign: 'center', fontSize: '13px' }}>
                Henüz şarkı yüklemedin.
              </p>
            ) : (
              <div>
                {tracks.map((t, i) => (
                  <div
                    key={t._id}
                    className={`vault-guest-track-row ${
                      currentSrc === formatUrl(t.audioUrl) ? 'is-playing' : ''
                    }`}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                      <span style={{ fontFamily: 'JetBrains Mono, monospace', fontSize: '11px', color: 'rgba(255,255,255,0.45)' }}>
                        {String(i + 1).padStart(2, '0')}
                      </span>
                      <button
                        onClick={() => handlePlay(t.audioUrl)}
                        className="vault-play-badge"
                        style={{ color: '#ffffff' }}
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                          <path d="M8 5v14l11-7z" />
                        </svg>
                      </button>
                      <span style={{ fontSize: '14px', fontWeight: '600' }}>{t.title}</span>
                    </div>
                    <button
                      onClick={() => handleDelete(t._id)}
                      className="vault-del-btn"
                    >
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="3 6 5 6 21 6" />
                        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                      </svg>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="vault-guest-bottom-actions">
            <Link to="/auth" className="vault-guest-auth-card-btn">
              <span className="vault-guest-auth-label">Kalıcı kütüphane ve projeler için</span>
              <span className="vault-guest-auth-action">Giriş Yap / Kayıt Ol →</span>
            </Link>
          </div>
        </div>
      </main>

      <footer className="studio-bottom-bar">
        <div className="studio-bottom-status">[projects]</div>
        <div className="studio-bottom-clock">
          <TimeDisplay />
        </div>
      </footer>
    </div>
  );
};

export default GuestMode;
