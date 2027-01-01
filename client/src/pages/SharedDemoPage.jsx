import { useState, useEffect, useContext } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import api from '../api/axios';
import { AuthContext } from '../context/AuthContext';
import { formatUrl } from '../utils/formatUrl';
import ColorModeToggle from '../components/ColorModeToggle';
import Spinner from '../components/Spinner';
import TTLTrackCard from '../components/TTLTrackCard';
import './SocialPage.css';

const REASON_LABELS = {
  INVALID_SIGNATURE: 'HMAC-SHA256 İMZA DOĞRULAMASI BAŞARISIZ',
  TOKEN_NOT_FOUND: 'BELİRTEÇ KAYDI BULUNAMADI',
  FORBIDDEN_USER: 'BU PAYLAŞIM YALNIZCA TANIMLI ALICI HESABINA AÇIKTIR',
  NOT_FRIENDS: 'ARKADAŞLIK İLİŞKİSİ AKTİF DEĞİL',
  TOKEN_EXPIRED: 'PAYLAŞIM ERİŞİM SÜRESİ (TTL) DOLDU',
};

const SharedDemoPage = () => {
  const { token } = useParams();
  const { user, loading: authLoading } = useContext(AuthContext);
  const navigate = useNavigate();

  const [demo, setDemo] = useState(null);
  const [errorState, setErrorState] = useState(null);
  const [loadedToken, setLoadedToken] = useState(null);

  const loading = Boolean(user) && loadedToken !== token;

  useEffect(() => {
    if (!user || !token) return;
    let active = true;
    api
      .get(`/api/social/shared-demo/${encodeURIComponent(token)}`)
      .then(({ data }) => {
        if (!active) return;
        setDemo(data);
        setErrorState(null);
        setLoadedToken(token);
      })
      .catch((err) => {
        if (!active) return;
        const status = err?.response?.status || 403;
        const code = err?.response?.data?.code || 'INVALID_SIGNATURE';
        const message =
          err?.response?.data?.message ||
          'Bu imzalı demo paylaşımına erişim reddedildi.';
        setDemo(null);
        setErrorState({ status, code, message });
        setLoadedToken(token);
      });
    return () => {
      active = false;
    };
  }, [user, token]);

  return (
    <div className="social-fullscreen-container">
      <div className="studio-grain-overlay" />

      <header className="social-top-bar">
        <div className="social-top-left">
          <Link to="/" className="social-brand-logo">[PROJECTS]</Link>
          <span className="social-top-crumb">HMAC-SHA256 // İMZALI DEMO AKIŞI</span>
        </div>
        <div className="social-top-right">
          {user && (
            <Link to={`/profile/${user._id}`} className="social-self-badge" title="Aktif Oturum">
              <span className="social-self-dot" />
              <span>{user.name}</span>
            </Link>
          )}
          <ColorModeToggle />
          <Link to="/social" className="social-back-link">
            <span>←</span>
            <span>SOHBET</span>
          </Link>
        </div>
      </header>

      <main className="shared-demo-stage">
        {authLoading || loading ? (
          <Spinner size={28} />
        ) : !user ? (
          <div className="shared-demo-panel">
            <span className="shared-demo-kicker">KİMLİK DOĞRULAMA GEREKLİ // HTTP 401</span>
            <h1 className="shared-demo-heading">ALICI HESABIYLA GİRİŞ YAP.</h1>
            <p className="shared-demo-desc">
              Bu bağlantı HMAC-SHA256 ile belirli bir onaylı arkadaş hesabına kilitlenmiştir. Dinlemek
              için yetkili hesabınla oturum açmalısın.
            </p>
            <button
              type="button"
              className="btn-primary"
              onClick={() => navigate('/auth')}
            >
              GİRİŞ YAP
            </button>
          </div>
        ) : errorState ? (
          <div className="shared-demo-panel is-denied">
            <span className="shared-demo-kicker is-danger">
              ERİŞİM REDDEDİLDİ // HTTP {errorState.status}
            </span>
            <h1 className="shared-demo-heading">
              {REASON_LABELS[errorState.code] || 'YETKİSİZ ERİŞİM'}
            </h1>
            <p className="shared-demo-desc">{errorState.message}</p>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <Link to="/social" className="btn-primary">
                SOHBETE DÖN
              </Link>
              <Link to="/" className="btn-outline">
                ARŞİVE DÖN
              </Link>
            </div>
          </div>
        ) : demo ? (
          <div className="shared-demo-panel">
            <div className="shared-demo-verified-bar">
              <span className="shared-demo-kicker">HMAC-SHA256 İMZA DOĞRULANDI // HTTP 206 STREAM</span>
              <span className="shared-demo-meta-pill">ONAYLI ARKADAŞLIK AKTİF</span>
            </div>

            {demo.sender && (
              <div className="shared-demo-sender-row">
                {demo.sender.profilePicture ? (
                  <img
                    src={formatUrl(demo.sender.profilePicture)}
                    alt=""
                    className="social-avatar"
                  />
                ) : (
                  <div className="social-avatar">{demo.sender.name?.charAt(0) || 'U'}</div>
                )}
                <div>
                  <Link to={`/profile/${demo.sender._id}`} className="social-chat-peer-name">
                    {demo.sender.name}
                  </Link>
                  <div className="social-chat-peer-sub">
                    SANA SÜRELİ, İNDİRMEYE KAPALI BİR DEMO GÖNDERDİ
                  </div>
                </div>
              </div>
            )}

            {demo.text && <p className="shared-demo-note">&ldquo;{demo.text}&rdquo;</p>}

            <TTLTrackCard sharedTrack={demo.sharedTrack} isMine={false} hideCopyLink />
          </div>
        ) : null}
      </main>
    </div>
  );
};

export default SharedDemoPage;
