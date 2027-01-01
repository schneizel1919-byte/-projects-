import { useState, useEffect, useContext, useRef, useCallback, useMemo } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { motion } from 'motion/react';
import api from '../api/axios';
import { CAMERA_EASE, getCappedStagger } from '../motion/motionConfig';
import { AuthContext } from '../context/AuthContext';
import { PlayerContext } from '../context/PlayerContext';
import { ThemeContext, THEMES } from '../context/ThemeContext';
import { getReleaseFormat } from '../utils/releaseFormat';
import { formatUrl } from '../utils/formatUrl';
import { uploadFile } from '../utils/uploadFile';
import ImageCropModal from '../components/ImageCropModal';
import ColorModeToggle from '../components/ColorModeToggle';
import Modal from '../components/Modal';
import ConfirmModal from '../components/ConfirmModal';
import PosterExportModal from '../components/PosterExportModal';
import Spinner from '../components/Spinner';
import TimeDisplay from '../components/TimeDisplay';
import toast from 'react-hot-toast';
import './ProfilePage.css';

const ProfilePage = () => {
  const { id } = useParams();
  const { user: currentUser } = useContext(AuthContext);
  const { playTrack, currentTrack, isPlaying, togglePlay } = useContext(PlayerContext);
  const { setTheme: setGlobalTheme, colorMode, setColorMode } = useContext(ThemeContext);
  const navigate = useNavigate();

  const avatarInputRef = useRef(null);
  const bannerInputRef = useRef(null);

  const targetId = id || currentUser?._id;

  const [profileUser, setProfileUser] = useState(null);
  const [artistProjects, setArtistProjects] = useState([]);
  const [myTracks, setMyTracks] = useState([]);
  const [comments, setComments] = useState([]);
  const [loading, setLoading] = useState(true);

  // Edit Profile Modal States
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({
    name: '',
    bio: '',
    location: '',
    studioTheme: 'monochrome',
    featuredTrack: '',
  });
  const [avatarFile, setAvatarFile] = useState(null);
  const [bannerFile, setBannerFile] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  // Image Cropping, Poster Export & Confirm Modal States
  const [cropConfig, setCropConfig] = useState(null);
  const [showPosterModal, setShowPosterModal] = useState(false);
  const [deleteCommentId, setDeleteCommentId] = useState(null);

  // Guestbook Comment Input
  const [commentText, setCommentText] = useState('');
  const [isPostingComment, setIsPostingComment] = useState(false);

  // Friendship Status (when viewing another artist's profile)
  const [friendStatus, setFriendStatus] = useState({ status: 'none', requestId: null });
  const [friendActionBusy, setFriendActionBusy] = useState(false);

  const isOwner = currentUser && profileUser && String(currentUser._id) === String(profileUser._id);

  // Cleanly manage Blob URL lifecycle (useMemo + revoke on change/unmount, zero leaks & zero cascading renders)
  const avatarPreviewUrl = useMemo(() => (avatarFile ? URL.createObjectURL(avatarFile) : null), [avatarFile]);
  const bannerPreviewUrl = useMemo(() => (bannerFile ? URL.createObjectURL(bannerFile) : null), [bannerFile]);

  useEffect(() => {
    return () => {
      if (avatarPreviewUrl) URL.revokeObjectURL(avatarPreviewUrl);
    };
  }, [avatarPreviewUrl]);

  useEffect(() => {
    return () => {
      if (bannerPreviewUrl) URL.revokeObjectURL(bannerPreviewUrl);
    };
  }, [bannerPreviewUrl]);

  // Fetch Public Profile + Artist Discography in parallel
  const fetchProfile = useCallback(async () => {
    if (!targetId) {
      setLoading(false);
      return;
    }
    try {
      const [profileRes, projectsRes] = await Promise.all([
        api.get(`/api/users/${targetId}/public-profile`),
        api.get(`/api/users/${targetId}/projects`).catch(() => ({ data: { projects: [] } })),
      ]);
      setProfileUser(profileRes.data.user);
      setComments(profileRes.data.comments || []);
      setArtistProjects(projectsRes.data?.projects || []);
    } catch (error) {
      console.error('Profil yüklenemedi', error);
      toast.error('Profil yüklenemedi.');
    } finally {
      setLoading(false);
    }
  }, [targetId]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!targetId) {
        if (active) setLoading(false);
        return;
      }
      try {
        const [profileRes, projectsRes] = await Promise.all([
          api.get(`/api/users/${targetId}/public-profile`),
          api.get(`/api/users/${targetId}/projects`).catch(() => ({ data: { projects: [] } })),
        ]);
        if (!active) return;
        setProfileUser(profileRes.data.user);
        setComments(profileRes.data.comments || []);
        setArtistProjects(projectsRes.data?.projects || []);
      } catch (error) {
        console.error('Profil yüklenemedi', error);
        if (active) toast.error('Profil yüklenemedi.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [targetId]);

  useEffect(() => {
    if (!currentUser || !profileUser || String(currentUser._id) === String(profileUser._id)) {
      return;
    }
    let active = true;
    const loadFriendStatus = async () => {
      try {
        const { data } = await api.get(`/api/social/friends/status/${profileUser._id}`);
        if (active) setFriendStatus({ status: data.relation || 'none', requestId: data.requestId || null });
      } catch {
        // silent
      }
    };
    loadFriendStatus();
    return () => {
      active = false;
    };
  }, [currentUser, profileUser]);

  const handleFriendAction = async () => {
    if (!currentUser || !profileUser || friendActionBusy) return;
    if (friendStatus.status === 'accepted') {
      navigate(`/social/${profileUser._id}`);
      return;
    }
    setFriendActionBusy(true);
    try {
      if (friendStatus.status === 'none') {
        const { data } = await api.post('/api/social/friends/request', { recipientId: profileUser._id });
        setFriendStatus({
          status: data.status === 'accepted' ? 'accepted' : 'pending_sent',
          requestId: data.requestId || null,
        });
        toast.success(data.message || 'Arkadaşlık isteği gönderildi.');
      } else if (friendStatus.status === 'pending_received' && friendStatus.requestId) {
        await api.put(`/api/social/friends/request/${friendStatus.requestId}/accept`);
        setFriendStatus({ status: 'accepted', requestId: friendStatus.requestId });
        toast.success('Arkadaşlık isteği kabul edildi.');
      } else if (friendStatus.status === 'pending_sent' && friendStatus.requestId) {
        await api.put(`/api/social/friends/request/${friendStatus.requestId}/decline`);
        setFriendStatus({ status: 'none', requestId: null });
        toast.success('Arkadaşlık isteği iptal edildi.');
      }
    } catch {
      // handled by axios interceptor
    } finally {
      setFriendActionBusy(false);
    }
  };

  const closeCropModal = () => {
    setCropConfig((prev) => {
      if (prev?.imageSrc) URL.revokeObjectURL(prev.imageSrc);
      return null;
    });
  };

  const handleAvatarSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const src = URL.createObjectURL(file);
    setCropConfig((prev) => {
      if (prev?.imageSrc) URL.revokeObjectURL(prev.imageSrc);
      return {
        imageSrc: src,
        fileName: file.name,
        type: 'avatar',
        aspect: 1,
        cropShape: 'rect',
        title: 'PROFİL FOTOĞRAFINI KADRAJLA',
      };
    });
    e.target.value = '';
  };

  const handleBannerSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const src = URL.createObjectURL(file);
    setCropConfig((prev) => {
      if (prev?.imageSrc) URL.revokeObjectURL(prev.imageSrc);
      return {
        imageSrc: src,
        fileName: file.name,
        type: 'banner',
        aspect: 16 / 5,
        cropShape: 'rect',
        title: 'BANNER GÖRSELİNİ KADRAJLA',
      };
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
    closeCropModal();
  };

  const handleOpenEdit = async () => {
    if (!profileUser) return;
    setEditForm({
      name: profileUser.name || '',
      bio: profileUser.bio || '',
      location: profileUser.location || '',
      studioTheme: profileUser.studioTheme || 'monochrome',
      featuredTrack: profileUser.featuredTrack?._id || profileUser.featuredTrack || '',
    });
    setAvatarFile(null);
    setBannerFile(null);
    setIsEditOpen(true);
    try {
      const { data } = await api.get('/api/users/me/tracks');
      setMyTracks(Array.isArray(data) ? data : []);
    } catch {
      setMyTracks([]);
    }
  };

  const handleShareProfile = () => {
    if (!profileUser?._id) return;
    const url = `${window.location.origin}/profile/${profileUser._id}`;
    navigator.clipboard.writeText(url);
    toast.success('Profil linki panoya kopyalandı.');
  };

  const handlePlayFeatured = () => {
    const ft = profileUser?.featuredTrack;
    if (!ft || !ft.audioUrl) return;
    if (currentTrack?._id === ft._id) {
      togglePlay();
      return;
    }
    const projectMeta = ft.project
      ? { ...ft.project, artist: { _id: profileUser._id, name: profileUser.name } }
      : { title: profileUser.name, coverImageUrl: ft.coverImageUrl || profileUser.profilePicture, artist: { _id: profileUser._id, name: profileUser.name } };
    playTrack(ft, [ft], projectMeta);
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      let finalAvatarUrl = profileUser.profilePicture || '';
      let finalBannerUrl = profileUser.bannerImageUrl || '';

      if (avatarFile) finalAvatarUrl = await uploadFile(avatarFile);
      if (bannerFile) finalBannerUrl = await uploadFile(bannerFile);

      const payload = {
        name: editForm.name,
        bio: editForm.bio,
        location: editForm.location,
        studioTheme: editForm.studioTheme,
        featuredTrack: editForm.featuredTrack || null,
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

  const handleQuickPlayProject = (e, project) => {
    e.stopPropagation();
    if (!project?.tracks?.length) {
      toast.error('Bu projede çalınacak parça yok.');
      return;
    }
    const firstTrack = project.tracks[0];
    if (currentTrack?._id === firstTrack._id) togglePlay();
    else playTrack(firstTrack, project.tracks, project);
  };

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    if (!currentUser) {
      toast.error('Not bırakmak için giriş yapmalısınız.');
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
      toast.success('Not kaydedildi.');
    } catch (error) {
      console.error(error);
      toast.error('Not gönderilemedi.');
    } finally {
      setIsPostingComment(false);
    }
  };

  const handleDeleteComment = (commentId) => {
    setDeleteCommentId(commentId);
  };

  const confirmDeleteComment = async () => {
    if (!deleteCommentId) return;
    const targetCommentId = deleteCommentId;
    try {
      await api.delete(`/api/users/comments/${targetCommentId}`);
      setComments((prev) => prev.filter((c) => c._id !== targetCommentId));
      toast.success('Not silindi.');
    } catch (error) {
      console.error(error);
      toast.error('Silinemedi.');
    }
  };

  if (loading) {
    return (
      <div className="profile-fullscreen-container" style={{ alignItems: 'center', justifyContent: 'center' }}>
        <Spinner size={28} color="var(--accent-color)" />
      </div>
    );
  }

  if (!profileUser) {
    return (
      <div className="profile-fullscreen-container" style={{ alignItems: 'center', justifyContent: 'center', gap: '16px' }}>
        <p style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: '11px', letterSpacing: '0.2em', textTransform: 'uppercase' }}>
          SANATÇI PROFİLİ BULUNAMADI.
        </p>
        <Link to="/" className="btn-outline">ARŞİVE DÖN</Link>
      </div>
    );
  }

  const activeThemeClass = `theme-${profileUser.studioTheme || 'monochrome'}`;
  const currentThemeObj = THEMES.find((t) => t.id === (profileUser.studioTheme || 'monochrome')) || THEMES[0];

  return (
    <div className={`profile-fullscreen-container ${activeThemeClass} ${currentTrack ? 'has-mini-player' : ''}`}>
      <div className="studio-grain-overlay profile-grain-overlay" />

      {/* Top Bar */}
      <header className="profile-top-bar">
        <Link to="/" className="profile-brand-logo">
          [PROJECTS]
        </Link>
        <div className="profile-top-right">
          <ColorModeToggle />
          <Link to="/" className="profile-back-link" title="Arşive Dön">
            <span>←</span>
            <span>ARŞİV</span>
          </Link>
        </div>
      </header>

      {/* Full-Width Vivid Banner (Compact architectural strip if no banner image) */}
      <section className="profile-hero-banner-section" style={{ overflow: 'hidden' }}>
        <motion.div
          className={`profile-hero-banner ${!profileUser.bannerImageUrl ? 'is-empty-banner' : ''}`}
          initial={{ scale: 1.025 }}
          animate={{ scale: 1, transition: { duration: 0.30, ease: CAMERA_EASE } }}
          style={{
            backgroundImage: profileUser.bannerImageUrl
              ? `url(${formatUrl(profileUser.bannerImageUrl)})`
              : 'none',
          }}
        >
          {profileUser.bannerImageUrl && <div className="profile-banner-fade" />}
        </motion.div>
      </section>

      {/* Monograph Content Stage */}
      <main className="profile-content-container">
        {/* 1. Identity Block */}
        <section className="profile-persona-strip">
          <div className={`profile-avatar-row ${!profileUser.bannerImageUrl ? 'is-compact-offset' : ''}`}>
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
              <button type="button" onClick={handleShareProfile} className="profile-share-btn" title="Profil Linkini Kopyala">
                <span>PAYLAŞ</span>
              </button>
              <button type="button" onClick={() => setShowPosterModal(true)} className="profile-share-btn" title="Sanatçı Poster Kartı İndir">
                <span>POSTER</span>
              </button>
              {currentUser && !isOwner && (
                <button
                  type="button"
                  onClick={handleFriendAction}
                  disabled={friendActionBusy}
                  className={`profile-friend-btn ${friendStatus.status === 'accepted' || friendStatus.status === 'pending_received' ? 'is-accent' : ''}`}
                >
                  {friendStatus.status === 'accepted'
                    ? 'SOHBET →'
                    : friendStatus.status === 'pending_received'
                    ? 'İSTEĞİ KABUL ET'
                    : friendStatus.status === 'pending_sent'
                    ? 'İSTEK GÖNDERİLDİ ×'
                    : '+ ARKADAŞ EKLE'}
                </button>
              )}
              {isOwner && (
                <button onClick={handleOpenEdit} className="profile-edit-btn">
                  <span>PROFİLİ DÜZENLE</span>
                </button>
              )}
            </div>
          </div>

          <div className="profile-identity-group">
            <div className="profile-identity-kicker">
              <span className="profile-theme-pill">{currentThemeObj.label}</span>
              {profileUser.location && (
                <>
                  <span>/</span>
                  <span>{profileUser.location}</span>
                </>
              )}
              <span>/</span>
              <span>{artistProjects.length} YAYIN</span>
            </div>

            <h1 className="profile-name-title">{profileUser.name}</h1>
            {profileUser.bio && <p className="profile-bio-text">{profileUser.bio}</p>}

            {/* Featured / Pinned Track Showcase */}
            {profileUser.featuredTrack && profileUser.featuredTrack.audioUrl && (
              <div className="profile-featured-strip" onClick={handlePlayFeatured}>
                <div className="profile-featured-art-wrap">
                  {(profileUser.featuredTrack.coverImageUrl || profileUser.featuredTrack.project?.coverImageUrl) ? (
                    <img
                      src={formatUrl(profileUser.featuredTrack.coverImageUrl || profileUser.featuredTrack.project.coverImageUrl)}
                      alt={profileUser.featuredTrack.title}
                      className="profile-featured-art"
                    />
                  ) : (
                    <div className="profile-featured-art-empty">01</div>
                  )}
                </div>
                <div className="profile-featured-info">
                  <span className="profile-featured-kicker">VİTRİN PARÇASI // PINNED</span>
                  <span className="profile-featured-title">{profileUser.featuredTrack.title}</span>
                  {profileUser.featuredTrack.project?.title && (
                    <span className="profile-featured-sub">{profileUser.featuredTrack.project.title}</span>
                  )}
                </div>
                <button
                  type="button"
                  className={`profile-featured-play-btn ${currentTrack?._id === profileUser.featuredTrack._id && isPlaying ? 'is-playing' : ''}`}
                  title={currentTrack?._id === profileUser.featuredTrack._id && isPlaying ? 'Duraklat' : 'Oynat'}
                >
                  {currentTrack?._id === profileUser.featuredTrack._id && isPlaying ? (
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
            )}
          </div>
        </section>

        {/* 2. Artist Discography / Archive Monograph */}
        <section className="profile-archive-section">
          <div className="profile-section-header">
            <div className="profile-section-title">
              <span>ARŞİV // DİSKOGRAFİ</span>
              <span className="profile-section-count">({artistProjects.length})</span>
            </div>
          </div>

          {artistProjects.length === 0 ? (
            <div className="profile-no-comments">BU SANATÇININ HENÜZ YAYINLANMIŞ PROJESİ YOK.</div>
          ) : (
            <div className="profile-archive-grid">
              {artistProjects.map((proj, idx) => {
                const isProjPlaying = Boolean(
                  currentTrack && proj.tracks?.some((t) => t._id === currentTrack._id) && isPlaying
                );
                const year = proj.createdAt
                  ? new Date(proj.createdAt).getFullYear()
                  : new Date().getFullYear();

                return (
                  <motion.div
                    key={proj._id}
                    className="profile-archive-card"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{
                      opacity: 1,
                      y: 0,
                      transition: { duration: 0.24, delay: getCappedStagger(idx), ease: CAMERA_EASE },
                    }}
                    onClick={() => navigate(`/project/${proj._id}`)}
                  >
                    <div className="profile-archive-art-wrap">
                      {proj.coverImageUrl ? (
                        <img src={formatUrl(proj.coverImageUrl)} alt="" className="profile-archive-art" />
                      ) : (
                        <div className="profile-archive-art-empty">KAPAK YOK</div>
                      )}
                      {proj.tracks?.length > 0 && (
                        <button
                          type="button"
                          className={`profile-archive-play ${isProjPlaying ? 'is-playing' : ''}`}
                          onClick={(e) => handleQuickPlayProject(e, proj)}
                          title={isProjPlaying ? 'Duraklat' : 'Oynat'}
                        >
                          {isProjPlaying ? (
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
                      )}
                    </div>
                    <div>
                      <div className="profile-archive-title">{proj.title}</div>
                      <div className="profile-archive-meta">
                        <span>{getReleaseFormat(proj)}</span>
                        <span>/</span>
                        <span>{year}</span>
                        <span>/</span>
                        <span>{proj.tracks?.length || 0} PARÇA</span>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
        </section>

        {/* 3. Studio Guestbook / Notes */}
        <section className="profile-guestbook-section">
          <div className="profile-section-header">
            <div className="profile-section-title">
              <span>ARŞİV NOTLARI</span>
              <span className="profile-section-count">({comments.length})</span>
            </div>
          </div>

          <form onSubmit={handleAddComment} className="profile-comment-form">
            <textarea
              className="profile-comment-textarea"
              placeholder={
                currentUser
                  ? 'ARŞİV DUVARINA NOT BIRAK...'
                  : 'NOT BIRAKMAK İÇİN GİRİŞ YAPIN...'
              }
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              maxLength={300}
              disabled={isPostingComment}
            />
            <div className="profile-comment-submit-row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="profile-char-counter">{commentText.length} / 300</span>
              <button
                type="submit"
                className="profile-comment-submit-btn"
                disabled={isPostingComment || !commentText.trim()}
              >
                {isPostingComment ? 'GÖNDERİLİYOR...' : 'NOT BIRAK'}
              </button>
            </div>
          </form>

          {comments.length === 0 ? (
            <div className="profile-no-comments">HENÜZ KAYITLI NOT YOK.</div>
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
                          fontSize: '14px',
                          fontFamily: 'var(--font-display)',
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
                          {comment.author?.name || 'ANONİM'}
                        </Link>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                          <span className="profile-comment-date">
                            {new Date(comment.createdAt).toLocaleDateString('tr-TR', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </span>
                          {canDelete && (
                            <button
                              type="button"
                              className="profile-comment-del-btn"
                              onClick={() => handleDeleteComment(comment._id)}
                              title="Notu Sil"
                            >
                              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square">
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

      {/* Bottom Rail */}
      <footer className="studio-bottom-bar">
        <div className="studio-bottom-status">[PROJECTS] // MONOGRAPH</div>
        <div className="studio-bottom-clock">
          <TimeDisplay />
        </div>
      </footer>

      <PosterExportModal
        isOpen={showPosterModal}
        onClose={() => setShowPosterModal(false)}
        mode="profile"
        title={profileUser.name}
        subtitle={[profileUser.location, `${artistProjects.length} YAYIN`].filter(Boolean).join(' // ')}
        kicker="ARTIST MONOGRAPH"
        coverImageUrl={profileUser.profilePicture}
        items={artistProjects.map((p, idx) => ({
          code: `CAT-${String(idx + 1).padStart(2, '0')}`,
          label: p.title,
          right: `${getReleaseFormat(p)} · ${p.tracks?.length || 0}P`,
        }))}
        footerMeta={`${currentThemeObj.label} // ${new Date().getFullYear()}`}
      />

      {/* Profile Editor Modal */}
      <Modal
        isOpen={isEditOpen}
        onClose={() => setIsEditOpen(false)}
        title="PROFİL YAPILANDIRMASI"
        maxWidth="640px"
      >
        <form onSubmit={handleSaveProfile} className="profile-edit-console">
          {/* 1. APPEARANCE MODE & PALETTE PRESETS */}
          <div className="profile-edit-section">
            <div className="profile-edit-section-header">
              <span className="profile-edit-section-title">GÖRÜNÜM & VURGU PALETİ</span>
              <span className="profile-edit-section-tag">
                {colorMode === 'light' ? 'AÇIK' : 'KOYU'} / {(THEMES.find((t) => t.id === editForm.studioTheme)?.label || 'CHROME')}
              </span>
            </div>

            <div className="profile-mode-row">
              <button
                type="button"
                className={`profile-mode-btn ${colorMode === 'dark' ? 'is-active' : ''}`}
                onClick={() => setColorMode('dark')}
              >
                KOYU TEMA
              </button>
              <button
                type="button"
                className={`profile-mode-btn ${colorMode === 'light' ? 'is-active' : ''}`}
                onClick={() => setColorMode('light')}
              >
                AÇIK TEMA
              </button>
            </div>

            <div className="profile-theme-grid">
              {THEMES.map((theme) => {
                const isSelected = editForm.studioTheme === theme.id;
                const swatchColor = colorMode === 'light' ? theme.lightColor : theme.color;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    className={`profile-theme-card ${isSelected ? 'is-selected' : ''}`}
                    onClick={() => setEditForm({ ...editForm, studioTheme: theme.id })}
                  >
                    <div className="profile-theme-card-top">
                      <span
                        className="profile-theme-swatch"
                        style={{ backgroundColor: swatchColor }}
                      />
                      <span className="profile-theme-code">[{theme.code}]</span>
                    </div>
                    <span className="profile-theme-name">{theme.label}</span>
                    <span className="profile-theme-desc">{theme.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. VISUAL ASSETS */}
          <div className="profile-edit-section">
            <div className="profile-edit-section-header">
              <span className="profile-edit-section-title">GÖRSEL VARLIKLAR</span>
              <span className="profile-edit-section-tag">KADRAJLAYICI</span>
            </div>
            <div className="profile-media-grid">
              <div className="profile-media-box">
                <div className="profile-media-header-row">
                  <label className="profile-input-label">PORTRE</label>
                  {avatarFile && <span className="profile-media-status">HAZIR</span>}
                </div>
                <div
                  className="profile-media-dropzone avatar-dropzone"
                  onClick={() => avatarInputRef.current?.click()}
                  title="Portre Seç ve Kadrajla"
                >
                  {avatarPreviewUrl ? (
                    <img
                      src={avatarPreviewUrl}
                      alt="Yeni Portre"
                      className="profile-media-preview-img"
                    />
                  ) : profileUser.profilePicture ? (
                    <img
                      src={formatUrl(profileUser.profilePicture)}
                      alt="Mevcut Portre"
                      className="profile-media-preview-img"
                    />
                  ) : (
                    <div className="profile-media-placeholder">
                      <span>YÜKLE</span>
                    </div>
                  )}
                  <div className="profile-media-hover-overlay">
                    <span>DEĞİŞTİR</span>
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

              <div className="profile-media-box">
                <div className="profile-media-header-row">
                  <label className="profile-input-label">BANNER (16:5)</label>
                  {bannerFile && <span className="profile-media-status">HAZIR</span>}
                </div>
                <div
                  className="profile-media-dropzone banner-dropzone"
                  onClick={() => bannerInputRef.current?.click()}
                  title="Banner Seç ve Kadrajla"
                >
                  {bannerPreviewUrl ? (
                    <img
                      src={bannerPreviewUrl}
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
                      <span>BANNER YÜKLE</span>
                    </div>
                  )}
                  <div className="profile-media-hover-overlay">
                    <span>DEĞİŞTİR</span>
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

          {/* 3. IDENTITY */}
          <div className="profile-edit-section">
            <div className="profile-edit-section-header">
              <span className="profile-edit-section-title">KİMLİK & MANİFESTO</span>
            </div>
            <div className="profile-inputs-split-row">
              <div className="profile-field-group">
                <label className="profile-input-label">SANATÇI ADI</label>
                <input
                  className="profile-studio-input"
                  type="text"
                  placeholder="BERAT"
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  required
                />
              </div>
              <div className="profile-field-group">
                <label className="profile-input-label">KONUM</label>
                <input
                  className="profile-studio-input"
                  type="text"
                  placeholder="ISTANBUL, TR"
                  value={editForm.location}
                  onChange={(e) => setEditForm({ ...editForm, location: e.target.value })}
                />
              </div>
            </div>

            <div className="profile-field-group" style={{ marginTop: '12px' }}>
              <div className="profile-label-with-counter">
                <label className="profile-input-label">BİYOGRAFİ</label>
                <span className="profile-char-counter">{editForm.bio.length} / 500</span>
              </div>
              <textarea
                className="profile-studio-textarea"
                placeholder="Müzikal manifesto veya stüdyo notu..."
                value={editForm.bio}
                onChange={(e) => setEditForm({ ...editForm, bio: e.target.value })}
                maxLength={500}
                rows={3}
              />
            </div>

            <div className="profile-field-group" style={{ marginTop: '14px' }}>
              <label className="profile-input-label">VİTRİN PARÇASI (PROFİLDE SABİTLE)</label>
              <select
                className="input-field"
                style={{ marginBottom: 0 }}
                value={editForm.featuredTrack}
                onChange={(e) => setEditForm({ ...editForm, featuredTrack: e.target.value })}
              >
                <option value="">SEÇİLİ DEĞİL</option>
                {myTracks.map((tr) => (
                  <option key={tr._id} value={tr._id}>
                    {tr.title} — {tr.projectTitle}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 4. FOOTER */}
          <div className="profile-edit-modal-footer">
            <button
              type="button"
              className="profile-cancel-btn"
              onClick={() => setIsEditOpen(false)}
            >
              İPTAL
            </button>
            <button
              type="submit"
              className="profile-submit-save-btn"
              disabled={isSaving}
            >
              {isSaving ? (
                <>
                  <span className="spinner" style={{ width: '13px', height: '13px' }} />
                  <span>KAYDEDİLİYOR...</span>
                </>
              ) : (
                <span>KAYDET</span>
              )}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        isOpen={Boolean(deleteCommentId)}
        title="NOTU SİL"
        message="Bu stüdyo notunu kalıcı olarak silmek istediğinize emin misiniz?"
        confirmLabel="NOTU SİL"
        onConfirm={confirmDeleteComment}
        onClose={() => setDeleteCommentId(null)}
      />

      {cropConfig && (
        <ImageCropModal
          isOpen={Boolean(cropConfig)}
          imageSrc={cropConfig.imageSrc}
          originalFileName={cropConfig.fileName}
          cropShape={cropConfig.cropShape}
          aspect={cropConfig.aspect}
          title={cropConfig.title}
          onCropComplete={handleCropComplete}
          onClose={closeCropModal}
        />
      )}
    </div>
  );
};

export default ProfilePage;
