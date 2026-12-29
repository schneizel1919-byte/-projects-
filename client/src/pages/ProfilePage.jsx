import { useState, useEffect, useContext, useRef } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import api from '../api/axios';
import { AuthContext } from '../context/AuthContext';
import { ThemeContext, THEMES } from '../context/ThemeContext';
import { formatUrl } from '../utils/formatUrl';
import { uploadFile } from '../utils/uploadFile';
import ImageCropModal from '../components/ImageCropModal';
import Modal from '../components/Modal';
import Spinner from '../components/Spinner';
import TimeDisplay from '../components/TimeDisplay';
import toast from 'react-hot-toast';
import './ProfilePage.css';

const ProfilePage = () => {
  const { id } = useParams();
  const { user: currentUser } = useContext(AuthContext);
  const { setTheme: setGlobalTheme } = useContext(ThemeContext);
  const navigate = useNavigate();

  const avatarInputRef = useRef(null);
  const bannerInputRef = useRef(null);

  const targetId = id || currentUser?._id;

  const [profileUser, setProfileUser] = useState(null);
  const [comments, setComments] = useState([]);
  const [loading, setLoading] = useState(true);

  // Edit Profile Modal States
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({
    name: '',
    bio: '',
    location: '',
    studioTheme: 'monochrome',
  });
  const [avatarFile, setAvatarFile] = useState(null);
  const [bannerFile, setBannerFile] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  // Image Cropping Modal State
  const [cropConfig, setCropConfig] = useState(null);

  // Guestbook Comment Input
  const [commentText, setCommentText] = useState('');
  const [isPostingComment, setIsPostingComment] = useState(false);

  const isOwner = currentUser && profileUser && String(currentUser._id) === String(profileUser._id);

  // Fetch Public Profile Details
  const fetchProfile = async () => {
    if (!targetId) {
      setLoading(false);
      return;
    }
    try {
      const { data } = await api.get(`/api/users/${targetId}/public-profile`);
      setProfileUser(data.user);
      setComments(data.comments || []);
    } catch (error) {
      console.error('Profil yüklenemedi', error);
      toast.error('Profil yüklenemedi.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProfile();
  }, [targetId]);

  // Handle Avatar & Banner Selection with Crop Trigger
  const handleAvatarSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const src = URL.createObjectURL(file);
    setCropConfig({
      imageSrc: src,
      fileName: file.name,
      type: 'avatar',
      aspect: 1,
      cropShape: 'rect',
      title: 'Profil Fotoğrafını Kadrajla',
    });
    e.target.value = '';
  };

  const handleBannerSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const src = URL.createObjectURL(file);
    setCropConfig({
      imageSrc: src,
      fileName: file.name,
      type: 'banner',
      aspect: 16 / 5,
      cropShape: 'rect',
      title: 'Stüdyo Bannerını Kadrajla',
    });
    e.target.value = '';
  };

  const handleCropComplete = (croppedFile) => {
    if (cropConfig?.type === 'avatar') {
      setAvatarFile(croppedFile);
      toast.success('Profil fotoğrafı kadrajlandı.');
    } else if (cropConfig?.type === 'banner') {
      setBannerFile(croppedFile);
      toast.success('Banner görseli kadrajlandı.');
    }
    setCropConfig(null);
  };

  // Open Edit Modal & Populate Form
  const handleOpenEdit = () => {
    if (!profileUser) return;
    setEditForm({
      name: profileUser.name || '',
      bio: profileUser.bio || '',
      location: profileUser.location || '',
      studioTheme: profileUser.studioTheme || 'monochrome',
    });
    setAvatarFile(null);
    setBannerFile(null);
    setIsEditOpen(true);
  };

  // Save Profile Handler
  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      let finalAvatarUrl = profileUser.profilePicture || '';
      let finalBannerUrl = profileUser.bannerImageUrl || '';

      if (avatarFile) {
        finalAvatarUrl = await uploadFile(avatarFile);
      }

      if (bannerFile) {
        finalBannerUrl = await uploadFile(bannerFile);
      }

      const payload = {
        name: editForm.name,
        bio: editForm.bio,
        location: editForm.location,
        studioTheme: editForm.studioTheme,
        profilePicture: finalAvatarUrl,
        bannerImageUrl: finalBannerUrl,
      };

      await api.put('/api/users/profile', payload);
      setGlobalTheme(editForm.studioTheme);

      setIsEditOpen(false);
      toast.success('Profil güncellendi.');
      await fetchProfile();
    } catch (error) {
      console.error(error);
      toast.error('Profil kaydedilirken hata oluştu.');
    } finally {
      setIsSaving(false);
    }
  };

  // Add Comment
  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    if (!currentUser) {
      toast.error('Yorum yazmak için giriş yapmalısınız.');
      navigate('/auth');
      return;
    }
    setIsPostingComment(true);
    try {
      const { data } = await api.post(`/api/users/${targetId}/comments`, {
        content: commentText.trim(),
      });
      setComments([data, ...comments]);
      setCommentText('');
      toast.success('Stüdyo notu paylaşıldı.');
    } catch (error) {
      console.error(error);
      toast.error('Yorum gönderilemedi.');
    } finally {
      setIsPostingComment(false);
    }
  };

  // Delete Comment
  const handleDeleteComment = async (commentId) => {
    if (!window.confirm('Bu yorumu silmek istediğinize emin misiniz?')) return;
    try {
      await api.delete(`/api/users/comments/${commentId}`);
      setComments(comments.filter((c) => c._id !== commentId));
      toast.success('Yorum silindi.');
    } catch (error) {
      console.error(error);
      toast.error('Silinemedi.');
    }
  };

  if (loading) {
    return (
      <div className="profile-fullscreen-container" style={{ alignItems: 'center', justifyContent: 'center' }}>
        <Spinner size={32} color="#ffffff" />
      </div>
    );
  }

  if (!profileUser) {
    return (
      <div className="profile-fullscreen-container" style={{ alignItems: 'center', justifyContent: 'center' }}>
        <p style={{ color: 'rgba(255,255,255,0.4)', fontSize: '14px' }}>Sanatçı profili bulunamadı.</p>
        <Link to="/" style={{ color: '#ffffff', marginTop: '12px', fontSize: '13px', textDecoration: 'underline' }}>
          Kütüphaneye Dön
        </Link>
      </div>
    );
  }

  const activeThemeClass = `theme-${profileUser.studioTheme || 'monochrome'}`;

  return (
    <div className={`profile-fullscreen-container ${activeThemeClass}`}>
      {/* Dynamic Ambient Glow & Film Grain */}
      <div className="studio-ambient-glow profile-ambient-glow" />
      <div className="studio-grain-overlay profile-grain-overlay" />

      {/* Top HUD Bar */}
      <header className="profile-top-bar">
        <Link to="/" className="profile-brand-logo">
          [projects]
        </Link>
        <Link to="/" className="profile-back-link" title="Ana Sayfaya Dön">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <line x1="19" y1="12" x2="5" y2="12" />
            <polyline points="12 19 5 12 12 5" />
          </svg>
          <span>Kütüphaneye Dön</span>
        </Link>
      </header>

      {/* ----------------- FULL-WIDTH HERO BANNER (CARD-LESS) ----------------- */}
      <section className="profile-hero-banner-section">
        <div
          className="profile-hero-banner"
          style={{
            backgroundImage: profileUser.bannerImageUrl
              ? `url(${formatUrl(profileUser.bannerImageUrl)})`
              : 'none',
          }}
        >
          <div className="profile-banner-fade" />
        </div>
      </section>

      {/* ----------------- SEAMLESS FULL-WIDTH EMBEDDED CONTENT STAGE ----------------- */}
      <main className="profile-content-container">
        {/* Persona Details Row */}
        <section className="profile-persona-strip">
          <div className="profile-avatar-row">
            <div className="profile-avatar-wrapper">
              {profileUser.profilePicture ? (
                <img
                  src={formatUrl(profileUser.profilePicture)}
                  alt={profileUser.name}
                  className="profile-avatar-img"
                />
              ) : (
                <div className="profile-avatar-placeholder">
                  {profileUser.name?.charAt(0)?.toUpperCase() || 'P'}
                </div>
              )}
            </div>

            <div className="profile-header-actions">
              {isOwner && (
                <button onClick={handleOpenEdit} className="profile-edit-btn">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 20h9" />
                    <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                  </svg>
                  <span>Profili Düzenle</span>
                </button>
              )}
            </div>
          </div>

          <div className="profile-identity-group">
            <div className="profile-identity-title-row">
              <h1 className="profile-name-title">{profileUser.name}</h1>
              {profileUser.location && (
                <span className="profile-location-tag">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                    <circle cx="12" cy="10" r="3" />
                  </svg>
                  <span>{profileUser.location}</span>
                </span>
              )}
            </div>
            {profileUser.bio && <p className="profile-bio-text">{profileUser.bio}</p>}
          </div>
        </section>

        {/* Studio Guestbook / Notes (Seamless Embedded Section) */}
        <section className="profile-guestbook-section">
          <div className="profile-section-header">
            <div className="profile-section-title">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
              </svg>
              <span>Stüdyo Notları ({comments.length})</span>
            </div>
          </div>

          {/* New Comment Input */}
          <form onSubmit={handleAddComment} className="profile-comment-form">
            <textarea
              className="profile-comment-textarea"
              placeholder={
                currentUser
                  ? 'Stüdyo duvarına bir not bırak...'
                  : 'Yorum bırakmak için giriş yapın...'
              }
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              maxLength={300}
              disabled={isPostingComment}
            />
            <div className="profile-comment-submit-row">
              <button
                type="submit"
                className="profile-comment-submit-btn"
                disabled={isPostingComment || !commentText.trim()}
              >
                {isPostingComment ? 'Gönderiliyor...' : 'Not Bırak'}
              </button>
            </div>
          </form>

          {/* Comments List */}
          {comments.length === 0 ? (
            <div className="profile-no-comments">Henüz stüdyo notu bırakılmamış. İlk notu sen yaz!</div>
          ) : (
            <div className="profile-comments-list">
              {comments.map((comment) => {
                const isCommentAuthor =
                  currentUser && String(comment.author?._id) === String(currentUser._id);
                const canDelete = isCommentAuthor || isOwner;
                const authorInitial = comment.author?.name?.charAt(0)?.toUpperCase() || 'U';

                return (
                  <div key={comment._id} className="profile-comment-item">
                    {comment.author?.profilePicture ? (
                      <img
                        src={formatUrl(comment.author.profilePicture)}
                        alt=""
                        className="profile-comment-avatar"
                      />
                    ) : (
                      <div
                        className="profile-comment-avatar"
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '13px',
                          fontWeight: '700',
                        }}
                      >
                        {authorInitial}
                      </div>
                    )}

                    <div className="profile-comment-content">
                      <div className="profile-comment-header">
                        <Link
                          to={`/profile/${comment.author?._id}`}
                          className="profile-comment-author"
                        >
                          {comment.author?.name || 'Anonim Sanatçı'}
                        </Link>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <span className="profile-comment-date">
                            {new Date(comment.createdAt).toLocaleDateString('tr-TR', {
                              day: 'numeric',
                              month: 'short',
                            })}
                          </span>
                          {canDelete && (
                            <button
                              type="button"
                              className="profile-comment-del-btn"
                              onClick={() => handleDeleteComment(comment._id)}
                              title="Yorumu Sil"
                            >
                              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                                <line x1="18" y1="6" x2="6" y2="18" />
                                <line x1="6" y1="6" x2="18" y2="18" />
                              </svg>
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="profile-comment-text">{comment.content}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* Bottom HUD Bar */}
      <footer className="studio-bottom-bar">
        <div className="studio-bottom-status">[projects]</div>
        <div className="studio-bottom-clock">
          <TimeDisplay />
        </div>
      </footer>

      {/* ----------------- IN-PLACE STUDIO CONFIG // PROFILE EDITOR MODAL ----------------- */}
      <Modal
        isOpen={isEditOpen}
        onClose={() => setIsEditOpen(false)}
        title="[STUDIO CONFIG // PROFİLİ ÖZELLEŞTİR]"
        maxWidth="640px"
      >
        <form onSubmit={handleSaveProfile} className="profile-edit-console">
          {/* 1. STÜDYO AMBİYANS TEMASI */}
          <div className="profile-edit-section">
            <div className="profile-edit-section-header">
              <span className="profile-edit-section-title">Stüdyo Ambiyans Teması</span>
              <span className="profile-edit-section-tag">
                PRESET: {editForm.studioTheme.toUpperCase()}
              </span>
            </div>
            <div className="profile-theme-grid">
              {THEMES.map((theme) => {
                const isSelected = editForm.studioTheme === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    className={`profile-theme-card ${isSelected ? 'is-selected' : ''}`}
                    onClick={() => setEditForm({ ...editForm, studioTheme: theme.id })}
                  >
                    <div className="profile-theme-card-top">
                      <span className={`profile-theme-dot ${theme.id}`} />
                      <span className="profile-theme-code">[{theme.code}]</span>
                    </div>
                    <span className="profile-theme-name">{theme.label}</span>
                    <span className="profile-theme-desc">{theme.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. GÖRSEL MEDYA VARLIKLARI (AVATAR & BANNER) */}
          <div className="profile-edit-section">
            <div className="profile-edit-section-header">
              <span className="profile-edit-section-title">Görsel Medya Varlıkları</span>
              <span className="profile-edit-section-tag">KADRAJLAYICI ENTEGRELİ</span>
            </div>
            <div className="profile-media-grid">
              {/* Avatar Dropzone Box */}
              <div className="profile-media-box">
                <div className="profile-media-header-row">
                  <label className="profile-input-label">Avatar (Profil Fotoğrafı)</label>
                  {avatarFile && <span className="profile-media-status">✓ Yeni Kadraj</span>}
                </div>
                <div
                  className="profile-media-dropzone avatar-dropzone"
                  onClick={() => avatarInputRef.current?.click()}
                  title="Avatar Seç ve Kadrajla"
                >
                  {avatarFile ? (
                    <img
                      src={URL.createObjectURL(avatarFile)}
                      alt="Yeni Avatar"
                      className="profile-media-preview-img"
                    />
                  ) : profileUser.profilePicture ? (
                    <img
                      src={formatUrl(profileUser.profilePicture)}
                      alt="Mevcut Avatar"
                      className="profile-media-preview-img"
                    />
                  ) : (
                    <div className="profile-media-placeholder">
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                        <circle cx="12" cy="7" r="4" />
                      </svg>
                      <span>Fotoğraf Yükle</span>
                    </div>
                  )}
                  <div className="profile-media-hover-overlay">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                      <circle cx="12" cy="13" r="4" />
                    </svg>
                    <span>Değiştir</span>
                  </div>
                </div>
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={handleAvatarSelect}
                />
              </div>

              {/* Banner Dropzone Box */}
              <div className="profile-media-box">
                <div className="profile-media-header-row">
                  <label className="profile-input-label">Stüdyo Bannerı (Kapak)</label>
                  {bannerFile && <span className="profile-media-status">✓ Yeni Kadraj</span>}
                </div>
                <div
                  className="profile-media-dropzone banner-dropzone"
                  onClick={() => bannerInputRef.current?.click()}
                  title="Banner Görseli Seç ve Kadrajla"
                >
                  {bannerFile ? (
                    <img
                      src={URL.createObjectURL(bannerFile)}
                      alt="Yeni Banner"
                      className="profile-media-preview-img"
                    />
                  ) : profileUser.bannerImageUrl ? (
                    <img
                      src={formatUrl(profileUser.bannerImageUrl)}
                      alt="Mevcut Banner"
                      className="profile-media-preview-img"
                    />
                  ) : (
                    <div className="profile-media-placeholder">
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
                        <circle cx="8.5" cy="8.5" r="1.5" />
                        <polyline points="21 15 16 10 5 21" />
                      </svg>
                      <span>Banner Yükle</span>
                    </div>
                  )}
                  <div className="profile-media-hover-overlay">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                      <circle cx="12" cy="13" r="4" />
                    </svg>
                    <span>Değiştir</span>
                  </div>
                </div>
                <input
                  ref={bannerInputRef}
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={handleBannerSelect}
                />
              </div>
            </div>
          </div>

          {/* 3. KİMLİK BİLGİLERİ & BİYOGRAFİ */}
          <div className="profile-edit-section">
            <div className="profile-edit-section-header">
              <span className="profile-edit-section-title">Kimlik & Sanatçı Bilgileri</span>
            </div>
            <div className="profile-inputs-split-row">
              <div className="profile-field-group">
                <label className="profile-input-label">Sanatçı / Görünen İsim</label>
                <input
                  className="profile-studio-input"
                  type="text"
                  placeholder="Örn: Berat"
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  required
                />
              </div>
              <div className="profile-field-group">
                <label className="profile-input-label">Konum / Şehir</label>
                <input
                  className="profile-studio-input"
                  type="text"
                  placeholder="Örn: Istanbul, TR"
                  value={editForm.location}
                  onChange={(e) => setEditForm({ ...editForm, location: e.target.value })}
                />
              </div>
            </div>

            <div className="profile-field-group" style={{ marginTop: '12px' }}>
              <div className="profile-label-with-counter">
                <label className="profile-input-label">Sanatçı Bio / Açıklama</label>
                <span className="profile-char-counter">
                  {editForm.bio.length} / 500
                </span>
              </div>
              <textarea
                className="profile-studio-textarea"
                placeholder="Müzikal vizyonun, işbirliği durumun veya manifesto..."
                value={editForm.bio}
                onChange={(e) => setEditForm({ ...editForm, bio: e.target.value })}
                maxLength={500}
                rows={3}
              />
            </div>
          </div>

          {/* 4. MODAL FOOTER AKSİYONLARI */}
          <div className="profile-edit-modal-footer">
            <button
              type="button"
              className="profile-cancel-btn"
              onClick={() => setIsEditOpen(false)}
            >
              İptal
            </button>
            <button
              type="submit"
              className="profile-submit-save-btn"
              disabled={isSaving}
            >
              {isSaving ? (
                <>
                  <span className="spinner" style={{ width: '13px', height: '13px' }} />
                  <span>Kaydediliyor...</span>
                </>
              ) : (
                <span>Değişiklikleri Kaydet</span>
              )}
            </button>
          </div>
        </form>
      </Modal>

      {/* Universal Interactive Crop Modal */}
      {cropConfig && (
        <ImageCropModal
          isOpen={Boolean(cropConfig)}
          imageSrc={cropConfig.imageSrc}
          originalFileName={cropConfig.fileName}
          cropShape={cropConfig.cropShape}
          aspect={cropConfig.aspect}
          title={cropConfig.title}
          onCropComplete={handleCropComplete}
          onClose={() => setCropConfig(null)}
        />
      )}
    </div>
  );
};

export default ProfilePage;
