import { useState, useContext } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import Spinner from '../components/Spinner';
import TimeDisplay from '../components/TimeDisplay';
import './AuthPage.css';

const AuthPage = () => {
  const [isLogin, setIsLogin] = useState(true);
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
      setValidationError('İsim alanı boş bırakılamaz.');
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
    } catch (error) {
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
      {/* Studio Atmosphere Glow & Film Grain */}
      <div className="studio-ambient-glow" />
      <div className="studio-grain-overlay" />

      {/* Top HUD Bar */}
      <header className="auth-top-bar">
        <Link to="/" className="auth-brand-logo">
          [projects]
        </Link>
        <Link to="/" className="auth-back-link" title="Ana Sayfaya Dön">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="19" y1="12" x2="5" y2="12" />
            <polyline points="12 19 5 12 12 5" />
          </svg>
          <span>Kütüphaneye Dön</span>
        </Link>
      </header>

      {/* Main Center Stage */}
      <main className="auth-main-stage">
        <div className="auth-console">
          {/* Card-less Tab Switcher */}
          <div className="auth-tab-group">
            <button
              type="button"
              className={`auth-tab-btn ${isLogin ? 'is-active' : ''}`}
              onClick={() => switchMode(true)}
            >
              Giriş Yap
            </button>
            <button
              type="button"
              className={`auth-tab-btn ${!isLogin ? 'is-active' : ''}`}
              onClick={() => switchMode(false)}
            >
              Kayıt Ol
            </button>
          </div>

          <p className="auth-console-subtitle">
            {isLogin
              ? '[projects] kütüphanene ve albümlerine erişmek için giriş yap.'
              : 'Müziklerini yönetmek ve yayınlamak için yeni hesabını oluştur.'}
          </p>

          {/* Validation Error Banner */}
          {validationError && (
            <div className="auth-error-banner">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
              <span>{validationError}</span>
            </div>
          )}

          {/* Auth Form */}
          <form onSubmit={handleSubmit} className="auth-form">
            {!isLogin && (
              <div className="auth-field-group">
                <label className="auth-label" htmlFor="auth-name">İsim / Sanatçı Adı</label>
                <input
                  id="auth-name"
                  name="name"
                  className="auth-input"
                  type="text"
                  autoComplete="name"
                  placeholder="Örn: Berat"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  required={!isLogin}
                />
              </div>
            )}

            <div className="auth-field-group">
              <label className="auth-label" htmlFor="auth-email">E-posta Adresi</label>
              <input
                id="auth-email"
                name="email"
                className="auth-input"
                type="email"
                autoComplete="email"
                placeholder="name@example.com"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                required
              />
            </div>

            <div className="auth-field-group">
              <label className="auth-label" htmlFor="auth-password">Şifre</label>
              <input
                id="auth-password"
                name="password"
                className="auth-input"
                type="password"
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
                <Spinner size={18} color="#0e0f11" />
              ) : isLogin ? (
                'Giriş Yap'
              ) : (
                'Hesap Oluştur'
              )}
            </button>
          </form>

          {/* Switch helper link at bottom */}
          <div className="auth-switch-section">
            <button
              type="button"
              className="auth-switch-btn"
              onClick={() => switchMode(!isLogin)}
            >
              {isLogin ? (
                <>
                  Hesabın yok mu? <span className="auth-switch-highlight">Kayıt Ol</span>
                </>
              ) : (
                <>
                  Zaten bir hesabın var mı? <span className="auth-switch-highlight">Giriş Yap</span>
                </>
              )}
            </button>
          </div>
        </div>
      </main>

      {/* Bottom HUD Bar */}
      <footer className="studio-bottom-bar">
        <div className="studio-bottom-status">
          [projects]
        </div>
        <div className="studio-bottom-clock">
          <TimeDisplay />
        </div>
      </footer>
    </div>
  );
};

export default AuthPage;
