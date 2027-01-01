import { useState, useContext } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { AuthContext } from '../context/AuthContext';
import Spinner from '../components/Spinner';
import TimeDisplay from '../components/TimeDisplay';
import ColorModeToggle from '../components/ColorModeToggle';
import { CAMERA_EASE, EXIT_EASE, DURATIONS } from '../motion/motionConfig';
import './AuthPage.css';

const AuthPage = () => {
  const [isLogin, setIsLogin] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [formData, setFormData] = useState({ name: '', email: '', password: '' });
  const [loading, setLoading] = useState(false);
  const [validationError, setValidationError] = useState('');
  const { login, register } = useContext(AuthContext);
  const navigate = useNavigate();

  const validateForm = () => {
    setValidationError('');
    const emailRegex = /^\S+@\S+\.\S+$/;

    if (!emailRegex.test(formData.email)) {
      setValidationError('Geçerli bir e-posta adresi giriniz.');
      return false;
    }

    if (formData.password.length < 6) {
      setValidationError('Şifre en az 6 karakter olmalıdır.');
      return false;
    }

    if (!isLogin && formData.name.trim().length === 0) {
      setValidationError('Sanatçı adı boş bırakılamaz.');
      return false;
    }

    return true;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    setLoading(true);
    try {
      if (isLogin) {
        await login(formData.email, formData.password);
      } else {
        await register(formData.name, formData.email, formData.password);
      }
      navigate('/');
    } catch {
      // Axios interceptor handles toast notifications
    } finally {
      setLoading(false);
    }
  };

  const switchMode = (loginMode) => {
    setIsLogin(loginMode);
    setValidationError('');
  };

  return (
    <div className="auth-fullscreen-container">
      <div className="studio-grain-overlay" />

      {/* Top Bar */}
      <header className="auth-top-bar">
        <Link to="/" className="auth-brand-logo">
          [PROJECTS]
        </Link>
        <div className="auth-top-right">
          <ColorModeToggle />
          <Link to="/" className="auth-back-link" title="Ana Sayfaya Dön">
            <span>←</span>
            <span>ARŞİV</span>
          </Link>
        </div>
      </header>

      {/* Split Architectural Gate */}
      <main className="auth-main-stage">
        <section className="auth-monolith-left">
          <motion.span
            key={isLogin ? 'wm-01' : 'wm-02'}
            className="auth-watermark"
            aria-hidden="true"
            initial={{ opacity: 0, scale: 1.04 }}
            animate={{ opacity: 0.05, scale: 1, transition: { duration: 0.30, ease: CAMERA_EASE } }}
          >
            {isLogin ? '01' : '02'}
          </motion.span>

          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={isLogin ? 'login-copy' : 'register-copy'}
              style={{ position: 'relative', zIndex: 2 }}
              initial={{ opacity: 0, x: isLogin ? -14 : 14 }}
              animate={{ opacity: 1, x: 0, transition: { duration: DURATIONS.tabIn, ease: CAMERA_EASE } }}
              exit={{ opacity: 0, x: isLogin ? 10 : -10, transition: { duration: DURATIONS.tabOut, ease: EXIT_EASE } }}
            >
              <p className="auth-kicker">
                {isLogin ? 'ACCESS PROTOCOL // 01' : 'ARCHIVE REGISTRY // 02'}
              </p>
              <h1 className="auth-hero-headline">
                {isLogin ? (
                  <>
                    ARŞİVE<br />
                    <em>GİRİŞ.</em>
                  </>
                ) : (
                  <>
                    YENİ<br />
                    <em>KAYIT.</em>
                  </>
                )}
              </h1>
              <p className="auth-console-subtitle">
                {isLogin
                  ? 'Kişisel ses kataloğuna, albüm klasörlerine ve sanatçı monografine erişmek için kimliğini doğrula.'
                  : 'Kayıtlarını kataloglamak, paylaşmak ve kalıcı ses arşivini oluşturmak için yeni profil aç.'}
              </p>
            </motion.div>
          </AnimatePresence>

          <div className="auth-feature-ledger">
            <div className="auth-feature-row">
              <span className="auth-feature-code">01</span>
              <span className="auth-feature-text">ÖZEL ALBÜM, EP & SINGLE ARŞİVİ</span>
            </div>
            <div className="auth-feature-row">
              <span className="auth-feature-code">02</span>
              <span className="auth-feature-text">GİZLİ PAYLAŞIM LİNKLERİ VE KLONLAMA</span>
            </div>
            <div className="auth-feature-row">
              <span className="auth-feature-code">03</span>
              <span className="auth-feature-text">KİŞİSEL SANATÇI MONOGRAFİSİ & VİTRİN</span>
            </div>
          </div>

          <div className="auth-monolith-foot">
            <span>[PROJECTS] PRIVATE ARCHIVE</span>
            <Link to="/" className="auth-guest-inline-link">MİSAFİR ODASINA DÖN →</Link>
          </div>
        </section>

        <section className="auth-console-stage">
          <div className="auth-console">
            <div className="auth-tab-group">
              <button
                type="button"
                className={`auth-tab-btn ${isLogin ? 'is-active' : ''}`}
                onClick={() => switchMode(true)}
              >
                GİRİŞ YAP
              </button>
              <button
                type="button"
                className={`auth-tab-btn ${!isLogin ? 'is-active' : ''}`}
                onClick={() => switchMode(false)}
              >
                KAYIT OL
              </button>
            </div>

            <AnimatePresence>
              {validationError && (
                <motion.div
                  className="auth-error-banner"
                  initial={{ opacity: 0, y: -6 }}
                  animate={{ opacity: 1, y: 0, transition: { duration: 0.18, ease: CAMERA_EASE } }}
                  exit={{ opacity: 0, y: -4, transition: { duration: 0.12, ease: EXIT_EASE } }}
                >
                  <span>{validationError}</span>
                </motion.div>
              )}
            </AnimatePresence>

            <form onSubmit={handleSubmit} className="auth-form">
              <AnimatePresence initial={false}>
                {!isLogin && (
                  <motion.div
                    key="auth-name-field"
                    className="auth-field-group"
                    initial={{ opacity: 0, height: 0, overflow: 'hidden' }}
                    animate={{
                      opacity: 1,
                      height: 'auto',
                      transition: { duration: 0.22, ease: CAMERA_EASE },
                    }}
                    exit={{
                      opacity: 0,
                      height: 0,
                      overflow: 'hidden',
                      transition: { duration: 0.16, ease: EXIT_EASE },
                    }}
                  >
                    <label className="auth-label" htmlFor="auth-name">SANATÇI / GÖRÜNEN AD</label>
                    <input
                      id="auth-name"
                      name="name"
                      className="auth-input"
                      type="text"
                      autoComplete="name"
                      placeholder="BERAT"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      required={!isLogin}
                    />
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="auth-field-group">
                <label className="auth-label" htmlFor="auth-email">E-POSTA</label>
                <input
                  id="auth-email"
                  name="email"
                  className="auth-input"
                  type="email"
                  autoComplete="email"
                  placeholder="ad@ornek.com"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  required
                />
              </div>

              <div className="auth-field-group">
                <div className="auth-label-row">
                  <label className="auth-label" htmlFor="auth-password">ŞİFRE</label>
                  <button
                    type="button"
                    className="auth-password-toggle"
                    onClick={() => setShowPassword((prev) => !prev)}
                  >
                    {showPassword ? 'GİZLE' : 'GÖSTER'}
                  </button>
                </div>
                <input
                  id="auth-password"
                  name="password"
                  className="auth-input"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={isLogin ? 'current-password' : 'new-password'}
                  placeholder="••••••••"
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  required
                />
              </div>

              <button
                type="submit"
                className="auth-submit-btn"
                disabled={loading}
              >
                {loading ? (
                  <Spinner size={16} color="var(--invert-text)" />
                ) : isLogin ? (
                  'OTURUMU AÇ'
                ) : (
                  'HESABI OLUŞTUR'
                )}
              </button>
            </form>

            <div className="auth-switch-section">
              <button
                type="button"
                className="auth-switch-btn"
                onClick={() => switchMode(!isLogin)}
              >
                {isLogin ? (
                  <>
                    HESABIN YOK MU? <span className="auth-switch-highlight">KAYIT OL</span>
                  </>
                ) : (
                  <>
                    ZATEN KAYITLI MISIN? <span className="auth-switch-highlight">GİRİŞ YAP</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="studio-bottom-bar">
        <div className="studio-bottom-status">[PROJECTS] // AUTH</div>
        <div className="studio-bottom-clock">
          <TimeDisplay />
        </div>
      </footer>
    </div>
  );
};

export default AuthPage;
