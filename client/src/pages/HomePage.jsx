import { useState, useEffect, useContext, useMemo, useCallback, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import api from '../api/axios';
import { AuthContext } from '../context/AuthContext';
import { SocketContext } from '../context/SocketContext';
import { PlayerContext } from '../context/PlayerContext';
import { CAMERA_EASE, EXIT_EASE, DURATIONS } from '../motion/motionConfig';
import GuestMode from '../components/GuestMode';
import ColorModeToggle from '../components/ColorModeToggle';
import ImageCropModal from '../components/ImageCropModal';
import Modal from '../components/Modal';
import ConfirmModal from '../components/ConfirmModal';
import TimeDisplay from '../components/TimeDisplay';
import {
  VaultIndexRow,
  VaultReleaseBlock,
  VaultAlbumGridCard,
  VaultSortBar,
} from '../components/VaultViews';
import { getReleaseFormat } from '../utils/releaseFormat';
import { formatUrl } from '../utils/formatUrl';
import { resolveArtistName } from '../utils/resolveArtistName';
import { uploadFile } from '../utils/uploadFile';
import toast from 'react-hot-toast';
import './HomePage.css';

const COMPACT_SORT_COLUMNS = [
  { key: 'cat', label: 'Katalog', title: 'Kataloğa göre sırala' },
  { key: 'title', label: 'Proje / Başlık', title: 'Başlığa göre sırala (A-Z / Z-A)' },
  { key: 'format', label: 'Tür', title: 'Türe göre sırala (Albüm / EP / Single)' },
  { key: 'tracks', label: 'Parça', title: 'Parça sayısına göre sırala' },
  { key: 'year', label: 'Yıl', title: 'Tarihe / Yıla göre sırala' },
];

const HomePage = () => {
  const { user, logout, loading: authLoading } = useContext(AuthContext);
  const { socket } = useContext(SocketContext);
  const { playTrack, currentTrack, isPlaying, togglePlay } = useContext(PlayerContext);
  const navigate = useNavigate();

  const [myProjects, setMyProjects] = useState([]);
  const [loadedUserId, setLoadedUserId] = useState(null);
  const [deleteTargetId, setDeleteTargetId] = useState(null);
  const [socialBadgeCount, setSocialBadgeCount] = useState(0);
  const loading = Boolean(user) && loadedUserId !== user._id;

  const [viewMode, setViewMode] = useState(() => localStorage.getItem('vault_view_mode') || 'compact');
  const handleViewModeChange = (mode) => {
    setViewMode(mode);
    localStorage.setItem('vault_view_mode', mode);
  };

  const [activeFilter, setActiveFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [focusedIndex, setFocusedIndex] = useState(0);
  const [sortConfig, setSortConfig] = useState({ key: null, direction: null });

  // Plus Dropdown & Creation / Edit Modals
  const [showAddMenu, setShowAddMenu] = useState(false);
  const plusMenuRef = useRef(null);
  const [formType, setFormType] = useState(null); // 'project' | 'single' | null
  const [projectData, setProjectData] = useState({ title: '', description: '' });
  const [coverFile, setCoverFile] = useState(null);
  const [editingProject, setEditingProject] = useState(null);
  const [editProjectForm, setEditProjectForm] = useState({ title: '', description: '' });
  const [editCoverFile, setEditCoverFile] = useState(null);
  const [trackForm, setTrackForm] = useState({ title: '' });
  const [singleCoverFile, setSingleCoverFile] = useState(null);
  const [audioFile, setAudioFile] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [cropConfig, setCropConfig] = useState(null);

  // Expandable Description State (keyed by project ID so switching projects resets cleanly without effects)
  const [expandedDescId, setExpandedDescId] = useState(null);
  const descRef = useRef(null);

  const closeCropModal = useCallback(() => {
    setCropConfig((prev) => {
      if (prev?.imageSrc) URL.revokeObjectURL(prev.imageSrc);
      return null;
    });
  }, []);

  const handleCoverSelect = (e, type) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCropConfig((prev) => {
      if (prev?.imageSrc) URL.revokeObjectURL(prev.imageSrc);
      return {
        imageSrc: URL.createObjectURL(file),
        fileName: file.name,
        type,
        aspect: 1,
        cropShape: 'rect',
        title: type === 'project' ? 'Albüm / Klasör Kapağını Kadrajla' : 'Single Kapağını Kadrajla',
      };
    });
    e.target.value = '';
  };

  const handleCropComplete = (croppedFile) => {
    if (cropConfig?.type === 'project') {
      setCoverFile(croppedFile);
      toast.success('Kapak görseli kadrajlandı.');
    } else if (cropConfig?.type === 'single') {
      setSingleCoverFile(croppedFile);
      toast.success('Single kapağı kadrajlandı.');
    } else if (cropConfig?.type === 'editProject') {
      setEditCoverFile(croppedFile);
      toast.success('Yeni kapak görseli kadrajlandı.');
    }
    closeCropModal();
  };

  const handleOpenEditProject = (project) => {
    setEditingProject(project);
    setEditProjectForm({
      title: project.title || '',
      description: project.description || '',
    });
    setEditCoverFile(null);
  };

  const handleUpdateProject = async (e) => {
    e.preventDefault();
    if (!editingProject) return;
    setIsUploading(true);
    try {
      const finalCoverUrl = editCoverFile
        ? await uploadFile(editCoverFile)
        : editingProject.coverImageUrl || '';
      const { data } = await api.put(`/api/projects/${editingProject._id}`, {
        title: editProjectForm.title,
        description: editProjectForm.description,
        coverImageUrl: finalCoverUrl,
      });
      setMyProjects((prev) =>
        prev.map((p) =>
          p._id === editingProject._id
            ? { ...p, title: data.title, description: data.description, coverImageUrl: data.coverImageUrl }
            : p
        )
      );
      setEditingProject(null);
      setEditCoverFile(null);
      toast.success('Proje güncellendi.');
    } catch (error) {
      console.error(error);
      toast.error('Proje güncellenemedi.');
    } finally {
      setIsUploading(false);
    }
  };

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (plusMenuRef.current && !plusMenuRef.current.contains(e.target)) {
        setShowAddMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    const fetchMyLibrary = async () => {
      try {
        const { data } = await api.get(`/api/users/${user._id}/projects`);
        if (!cancelled) setMyProjects(data.projects || []);
      } catch (error) {
        console.error('Projeler yüklenemedi', error);
      } finally {
        if (!cancelled) setLoadedUserId(user._id);
      }
    };
    fetchMyLibrary();
    return () => {
      cancelled = true;
    };
  }, [user]);

  // Real-time + periodic unread messages & incoming friend requests badge
  useEffect(() => {
    if (!user) return;
    let active = true;
    const fetchSocialCounts = async () => {
      try {
        const { data } = await api.get('/api/social/unread-count');
        if (active) setSocialBadgeCount(Number(data?.total || 0));
      } catch {
        // silent fail for background poll
      }
    };
    fetchSocialCounts();
    const timer = setInterval(fetchSocialCounts, 30000);
    if (socket) {
      socket.on('chat:message', fetchSocialCounts);
      socket.on('social:refresh', fetchSocialCounts);
    }
    return () => {
      active = false;
      clearInterval(timer);
      if (socket) {
        socket.off('chat:message', fetchSocialCounts);
        socket.off('social:refresh', fetchSocialCounts);
      }
    };
  }, [user, socket]);

  const handleSort = (key) => {
    setSortConfig((prev) => {
      if (prev.key === key) {
        if (prev.direction === 'asc') return { key, direction: 'desc' };
        if (prev.direction === 'desc') return { key: null, direction: null };
      }
      return { key, direction: 'asc' };
    });
    setFocusedIndex(0);
  };

  const filteredProjects = useMemo(() => {
    let list = myProjects;
    if (activeFilter === 'albums') list = list.filter((p) => getReleaseFormat(p) === '[ALBUM]');
    else if (activeFilter === 'eps') list = list.filter((p) => getReleaseFormat(p) === '[EP]');
    else if (activeFilter === 'singles') list = list.filter((p) => getReleaseFormat(p) === '[SINGLE]');

    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter((p) => {
      if ((p.title || '').toLowerCase().includes(q)) return true;
      if ((p.description || '').toLowerCase().includes(q)) return true;
      return (p.tracks || []).some((t) => (t.title || '').toLowerCase().includes(q));
    });
  }, [myProjects, activeFilter, searchQuery]);

  const sortedProjects = useMemo(() => {
    const list = [...filteredProjects];
    if (!sortConfig.key || !sortConfig.direction) return list;

    const formatWeight = (p) => {
      const fmt = getReleaseFormat(p);
      return fmt === '[ALBUM]' ? 3 : fmt === '[EP]' ? 2 : 1;
    };

    return list.sort((a, b) => {
      let comparison = 0;
      if (sortConfig.key === 'cat' || sortConfig.key === 'year') {
        comparison = new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
      } else if (sortConfig.key === 'title') {
        comparison = (a.title || '').localeCompare(b.title || '', 'tr', { sensitivity: 'base' });
      } else if (sortConfig.key === 'format') {
        comparison = formatWeight(b) - formatWeight(a);
      } else if (sortConfig.key === 'tracks') {
        comparison = (a.tracks?.length || 0) - (b.tracks?.length || 0);
      }
      return sortConfig.direction === 'asc' ? comparison : -comparison;
    });
  }, [filteredProjects, sortConfig]);

  const albumCount = useMemo(() => myProjects.filter((p) => getReleaseFormat(p) === '[ALBUM]').length, [myProjects]);
  const epCount = useMemo(() => myProjects.filter((p) => getReleaseFormat(p) === '[EP]').length, [myProjects]);
  const singleCount = useMemo(() => myProjects.filter((p) => getReleaseFormat(p) === '[SINGLE]').length, [myProjects]);

  const focusedProject = sortedProjects[focusedIndex] || sortedProjects[0] || null;

  // Filter Tab Sliding Indicator
  const filterGroupRef = useRef(null);
  const filterRefs = useRef({});
  const [indicatorStyle, setIndicatorStyle] = useState({ left: 0, width: 0, opacity: 0 });

  useEffect(() => {
    const updateIndicator = () => {
      const activeEl = filterRefs.current[activeFilter];
      const groupEl = filterGroupRef.current;
      if (activeEl && groupEl) {
        const groupRect = groupEl.getBoundingClientRect();
        const activeRect = activeEl.getBoundingClientRect();
        setIndicatorStyle({
          left: activeRect.left - groupRect.left,
          width: activeRect.width,
          opacity: 1,
        });
      }
    };
    updateIndicator();
    window.addEventListener('resize', updateIndicator);
    document.fonts?.ready?.then(updateIndicator).catch(() => {});
    return () => window.removeEventListener('resize', updateIndicator);
  }, [activeFilter, myProjects.length, albumCount, epCount, singleCount, loading, authLoading, user]);

  // View Mode Switcher Sliding Pill
  const viewGroupRef = useRef(null);
  const viewRefs = useRef({});
  const [viewIndicatorStyle, setViewIndicatorStyle] = useState({ left: 0, width: 0, opacity: 0 });

  useEffect(() => {
    const updateViewIndicator = () => {
      const activeEl = viewRefs.current[viewMode];
      const groupEl = viewGroupRef.current;
      if (activeEl && groupEl) {
        const groupRect = groupEl.getBoundingClientRect();
        const activeRect = activeEl.getBoundingClientRect();
        setViewIndicatorStyle({
          left: activeRect.left - groupRect.left,
          width: activeRect.width,
          height: activeRect.height,
          opacity: 1,
        });
      }
    };
    updateViewIndicator();
    window.addEventListener('resize', updateViewIndicator);
    document.fonts?.ready?.then(updateViewIndicator).catch(() => {});
    return () => window.removeEventListener('resize', updateViewIndicator);
  }, [viewMode, loading, authLoading, user]);

  const isDescExpanded = Boolean(focusedProject?._id && expandedDescId === focusedProject._id);
  const isDescOverflowing = Boolean(focusedProject?.description && focusedProject.description.length > 95);

  const handleProjectHover = useCallback((project, idx) => setFocusedIndex(idx), []);
  const handleProjectLeave = useCallback(() => {}, []);

  const handleQuickPlay = useCallback(
    (project) => {
      if (!project?.tracks?.length) {
        toast.error('Bu projede çalınacak şarkı yok.');
        return;
      }
      const firstTrack = project.tracks[0];
      if (currentTrack?._id === firstTrack._id) togglePlay();
      else playTrack(firstTrack, project.tracks, project);
    },
    [currentTrack, togglePlay, playTrack]
  );

  const handlePlayMonitorTrack = useCallback(
    (track, project) => {
      if (currentTrack?._id === track._id) togglePlay();
      else playTrack(track, project.tracks || [track], project);
    },
    [currentTrack, togglePlay, playTrack]
  );

  const handleCreateProject = async (e) => {
    e.preventDefault();
    setIsUploading(true);
    try {
      const finalCoverUrl = coverFile ? await uploadFile(coverFile) : '';
      const { data } = await api.post('/api/projects', {
        ...projectData,
        coverImageUrl: finalCoverUrl,
      });
      setMyProjects([data, ...myProjects]);
      setFormType(null);
      setProjectData({ title: '', description: '' });
      setCoverFile(null);
      toast.success('Yeni klasör oluşturuldu.');
    } catch (error) {
      console.error(error);
      toast.error('Klasör oluşturulamadı.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleUploadTrack = async (e) => {
    e.preventDefault();
    if (!audioFile) return toast.error('Lütfen bir ses dosyası seçin.');
    setIsUploading(true);
    try {
      const finalCoverUrl = singleCoverFile ? await uploadFile(singleCoverFile) : '';
      const { data: newProject } = await api.post('/api/projects', {
        title: trackForm.title,
        description: 'Single',
        coverImageUrl: finalCoverUrl,
      });
      const audioUrl = await uploadFile(audioFile);
      const { data: createdTrack } = await api.post('/api/tracks', {
        title: trackForm.title,
        audioUrl,
        projectId: newProject._id,
      });

      newProject.tracks = [createdTrack];
      setMyProjects([newProject, ...myProjects]);
      setFormType(null);
      setTrackForm({ title: '' });
      setSingleCoverFile(null);
      setAudioFile(null);
      toast.success('Single başarıyla yayınlandı.');
    } catch (error) {
      console.error(error);
      toast.error('Single yüklenirken hata oluştu.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleDeleteProject = (id) => {
    setDeleteTargetId(id);
  };

  const confirmDeleteProject = async () => {
    if (!deleteTargetId) return;
    const targetId = deleteTargetId;
    try {
      await api.delete(`/api/projects/${targetId}`);
      setMyProjects((prev) => prev.filter((p) => p._id !== targetId));
      toast.success('Proje silindi.');
    } catch (error) {
      console.error(error);
      toast.error('Silinemedi.');
    }
  };

  if (authLoading || loading) {
    return (
      <div className="vault-fullscreen-container" style={{ alignItems: 'center', justifyContent: 'center' }}>
        <div className="spinner" />
      </div>
    );
  }

  if (!user) return <GuestMode />;

  const filterTabs = [
    { key: 'all', label: 'Tümü', count: myProjects.length },
    { key: 'albums', label: 'Albümler', count: albumCount },
    { key: 'eps', label: "EP'ler", count: epCount },
    { key: 'singles', label: "Single'lar", count: singleCount },
  ];

  return (
    <div className={`vault-fullscreen-container ${currentTrack ? 'has-mini-player' : ''}`}>
      <div className="studio-ambient-glow" />
      <div className="studio-grain-overlay" />

      {/* TOP NAVBAR */}
      <header className="vault-top-bar">
        <div className="vault-brand-group">
          <Link to="/" className="vault-logo">[PROJECTS]</Link>
        </div>

        <nav className="vault-filter-group" ref={filterGroupRef}>
          {filterTabs.map((tab) => (
            <button
              key={tab.key}
              ref={(el) => (filterRefs.current[tab.key] = el)}
              className={`vault-filter-btn ${activeFilter === tab.key ? 'is-active' : ''}`}
              onClick={() => {
                setActiveFilter(tab.key);
                setFocusedIndex(0);
              }}
            >
              <span>{tab.label}</span>
              <span className="vault-filter-count">({tab.count})</span>
            </button>
          ))}
          <div className="vault-filter-indicator" style={indicatorStyle} />
        </nav>

        <div className="vault-top-actions">
          <Link to="/social" className="vault-social-btn" title="Arkadaşlar & Süreli Müzik Sohbeti">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" strokeLinejoin="miter">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
            <span className="vault-social-label">SOHBET</span>
            {socialBadgeCount > 0 && (
              <span className="vault-social-badge">{socialBadgeCount}</span>
            )}
          </Link>
          <ColorModeToggle compact />
          <div className="vault-view-switcher" ref={viewGroupRef} role="group" aria-label="Görünüm Modu">
            <div className="vault-view-indicator" style={viewIndicatorStyle} />
            <button
              ref={(el) => (viewRefs.current['compact'] = el)}
              type="button"
              className={`vault-view-btn ${viewMode === 'compact' ? 'is-active' : ''}`}
              onClick={() => handleViewModeChange('compact')}
              title="Kompakt Satır Liste"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" strokeLinejoin="miter">
                <line x1="3" y1="6" x2="21" y2="6" />
                <line x1="3" y1="12" x2="21" y2="12" />
                <line x1="3" y1="18" x2="21" y2="18" />
              </svg>
            </button>
            <button
              ref={(el) => (viewRefs.current['comfortable'] = el)}
              type="button"
              className={`vault-view-btn ${viewMode === 'comfortable' ? 'is-active' : ''}`}
              onClick={() => handleViewModeChange('comfortable')}
              title="Editoryal Liste Görünümü"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" strokeLinejoin="miter">
                <rect x="3" y="4" width="7" height="7" />
                <line x1="13" y1="6" x2="21" y2="6" />
                <line x1="13" y1="9" x2="18" y2="9" />
                <line x1="3" y1="15" x2="21" y2="15" />
                <line x1="3" y1="19" x2="21" y2="19" />
              </svg>
            </button>
            <button
              ref={(el) => (viewRefs.current['grid'] = el)}
              type="button"
              className={`vault-view-btn ${viewMode === 'grid' ? 'is-active' : ''}`}
              onClick={() => handleViewModeChange('grid')}
              title="Kare Arşiv Galerisi"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="square" strokeLinejoin="miter">
                <rect x="3" y="3" width="7.5" height="7.5" />
                <rect x="13.5" y="3" width="7.5" height="7.5" />
                <rect x="13.5" y="13.5" width="7.5" height="7.5" />
                <rect x="3" y="13.5" width="7.5" height="7.5" />
              </svg>
            </button>
          </div>

          <div className="vault-plus-anchor" ref={plusMenuRef}>
            <button
              className={`vault-plus-btn ${showAddMenu ? 'is-open' : ''}`}
              onClick={() => setShowAddMenu((prev) => !prev)}
              title="Yeni Ekle"
            >
              <svg className="vault-plus-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
            </button>

            <AnimatePresence>
              {showAddMenu && (
                <motion.div
                  className="vault-plus-dropdown"
                  initial={{ opacity: 0, y: -6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1, transition: { duration: 0.16, ease: CAMERA_EASE } }}
                  exit={{ opacity: 0, y: -4, scale: 0.98, transition: { duration: 0.11, ease: EXIT_EASE } }}
                >
                  <button
                    className="vault-dropdown-item"
                    onClick={() => {
                      setShowAddMenu(false);
                      setFormType('project');
                    }}
                  >
                    <svg className="vault-dropdown-svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
                    </svg>
                    <span className="vault-dropdown-text">Yeni Klasör / Albüm</span>
                  </button>
                  <button
                    className="vault-dropdown-item"
                    onClick={() => {
                      setShowAddMenu(false);
                      setFormType('single');
                    }}
                  >
                    <svg className="vault-dropdown-svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M9 18V5l12-2v13" />
                      <circle cx="6" cy="18" r="3" />
                      <circle cx="18" cy="16" r="3" />
                    </svg>
                    <span className="vault-dropdown-text">Tekli Şarkı (Single)</span>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="vault-header-divider" />

          <Link to={`/profile/${user._id}`} className="vault-user-link" title="Sanatçı Profilini Aç">
            <div className="vault-user-avatar-wrap">
              {user.profilePicture ? (
                <img src={formatUrl(user.profilePicture)} alt={user.name} className="vault-user-avatar-img" />
              ) : (
                <div className="vault-user-avatar-placeholder">
                  {user.name ? user.name.charAt(0).toUpperCase() : (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                      <circle cx="12" cy="7" r="4" />
                    </svg>
                  )}
                </div>
              )}
            </div>
            <div className="vault-user-info">
              <span className="vault-user-name">{user.name}</span>
              <span className="vault-user-tag">SANATÇI</span>
            </div>
          </Link>

          <button onClick={logout} className="vault-logout-btn" title="Oturumu Kapat">Çıkış</button>
        </div>
      </header>

      {/* SPLIT MAIN STAGE (Inspector only in compact mode; full-width gallery in comfortable/grid) */}
      <main className={`vault-split-stage ${viewMode !== 'compact' ? 'is-full-width' : ''}`}>
        <section className="vault-index-panel">
          {/* Instant Archive Search Bar */}
          <div className="vault-search-toolbar">
            <div className="vault-search-input-wrap">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square">
                <circle cx="11" cy="11" r="7" />
                <line x1="20" y1="20" x2="16.2" y2="16.2" />
              </svg>
              <input
                type="text"
                className="vault-search-input"
                placeholder="PROJE VEYA PARÇA ARA..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setFocusedIndex(0);
                }}
              />
              {searchQuery && (
                <button
                  type="button"
                  className="vault-search-clear"
                  onClick={() => setSearchQuery('')}
                  title="Aramayı Temizle"
                >
                  ×
                </button>
              )}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <button
                type="button"
                className="vault-cmdk-btn"
                onClick={() => window.dispatchEvent(new Event('projects:open-command-palette'))}
                title="Hızlı Komut Paleti (⌘K)"
              >
                ⌘K
              </button>
              <span className="vault-search-count">
                {sortedProjects.length} / {myProjects.length} KAYIT
              </span>
            </div>
          </div>

          {myProjects.length === 0 ? (
            <div className="vault-empty-archive">
              <span className="vault-empty-kicker">ARCHIVE // EMPTY</span>
              <h2 className="vault-empty-title">ARŞİVİNDE HENÜZ KAYIT YOK.</h2>
              <p className="vault-empty-desc">
                İlk albüm klasörünü oluşturarak veya tekli bir demo yükleyerek özel ses kataloğunu başlat.
              </p>
              <div className="vault-empty-actions">
                <button type="button" className="btn-primary" onClick={() => setFormType('project')}>
                  YENİ KLASÖR / ALBÜM
                </button>
                <button type="button" className="btn-outline" onClick={() => setFormType('single')}>
                  TEKLİ ŞARKI YÜKLE
                </button>
              </div>
            </div>
          ) : (
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={`vault-view-${viewMode}-${activeFilter}`}
                initial={{ opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0, transition: { duration: DURATIONS.tabIn, ease: CAMERA_EASE } }}
                exit={{ opacity: 0, transition: { duration: DURATIONS.tabOut, ease: EXIT_EASE } }}
              >
                {viewMode === 'compact' ? (
                  <>
                    <div className="vault-index-header">
                      {COMPACT_SORT_COLUMNS.map((col) => (
                        <button
                          key={col.key}
                          type="button"
                          className={`vault-header-sort-btn ${sortConfig.key === col.key && sortConfig.direction ? 'is-active' : ''}`}
                          onClick={() => handleSort(col.key)}
                          title={col.title}
                        >
                          <span>{col.label}</span>
                          {sortConfig.key === col.key && sortConfig.direction && (
                            <span className="vault-sort-arrow">{sortConfig.direction === 'asc' ? '↑' : '↓'}</span>
                          )}
                        </button>
                      ))}
                      <span className="vault-header-col-action">İşlem</span>
                    </div>

                    {sortedProjects.length === 0 ? (
                      <div className="vault-filter-empty">
                        <span>BU FİLTREDE KAYIT BULUNAMADI.</span>
                        <button
                          type="button"
                          className="btn-outline"
                          onClick={() => {
                            setActiveFilter('all');
                            setSearchQuery('');
                          }}
                        >
                          FİLTRELERİ TEMİZLE
                        </button>
                      </div>
                    ) : (
                      <ul className="vault-index-list">
                        {sortedProjects.map((project, idx) => (
                          <VaultIndexRow
                            key={project._id || idx}
                            project={project}
                            index={idx}
                            catNumber={`CAT-${String(idx + 1).padStart(2, '0')}`}
                            isFocused={focusedIndex === idx}
                            isCurrentPlaying={Boolean(currentTrack && project.tracks?.some((t) => t._id === currentTrack._id))}
                            isPlaying={isPlaying}
                            onHover={handleProjectHover}
                            onLeave={handleProjectLeave}
                            onClick={() => navigate(`/project/${project._id}`)}
                            onQuickPlay={() => handleQuickPlay(project)}
                            onDelete={handleDeleteProject}
                          />
                        ))}
                      </ul>
                    )}
                  </>
                ) : viewMode === 'comfortable' ? (
                  <div className="vault-view-scroll-wrap">
                    <VaultSortBar sortConfig={sortConfig} onSort={handleSort} />
                    {sortedProjects.length === 0 ? (
                      <div className="vault-filter-empty">
                        <span>BU FİLTREDE KAYIT BULUNAMADI.</span>
                        <button
                          type="button"
                          className="btn-outline"
                          onClick={() => {
                            setActiveFilter('all');
                            setSearchQuery('');
                          }}
                        >
                          FİLTRELERİ TEMİZLE
                        </button>
                      </div>
                    ) : (
                      <div className="vault-release-list-container">
                        {sortedProjects.map((project, idx) => (
                          <VaultReleaseBlock
                            key={project._id || idx}
                            project={project}
                            index={idx}
                            catNumber={`CAT-${String(idx + 1).padStart(2, '0')}`}
                            isPlaying={isPlaying}
                            currentTrack={currentTrack}
                            onHover={handleProjectHover}
                            onClick={() => navigate(`/project/${project._id}`)}
                            onQuickPlay={handleQuickPlay}
                            onPlayTrack={handlePlayMonitorTrack}
                            onEdit={handleOpenEditProject}
                            onDelete={handleDeleteProject}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="vault-view-scroll-wrap">
                    <VaultSortBar sortConfig={sortConfig} onSort={handleSort} />
                    {sortedProjects.length === 0 ? (
                      <div className="vault-filter-empty">
                        <span>BU FİLTREDE KAYIT BULUNAMADI.</span>
                        <button
                          type="button"
                          className="btn-outline"
                          onClick={() => {
                            setActiveFilter('all');
                            setSearchQuery('');
                          }}
                        >
                          FİLTRELERİ TEMİZLE
                        </button>
                      </div>
                    ) : (
                      <div className="vault-album-grid-container">
                        {sortedProjects.map((project, idx) => (
                          <VaultAlbumGridCard
                            key={project._id || idx}
                            project={project}
                            index={idx}
                            isFocused={focusedIndex === idx}
                            isCurrentPlaying={Boolean(currentTrack && project.tracks?.some((t) => t._id === currentTrack._id))}
                            isPlaying={isPlaying}
                            onHover={handleProjectHover}
                            onClick={() => navigate(`/project/${project._id}`)}
                            onQuickPlay={handleQuickPlay}
                            onEdit={handleOpenEditProject}
                            onDelete={handleDeleteProject}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          )}
        </section>

        {/* RIGHT STICKY INSPECTOR MONITOR (Compact View Only) */}
        <AnimatePresence>
          {viewMode === 'compact' && (
            <motion.aside
              key="vault-inspector-aside"
              className="vault-monitor-panel"
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0, transition: { duration: DURATIONS.drawerIn, ease: CAMERA_EASE } }}
              exit={{ opacity: 0, x: 20, transition: { duration: DURATIONS.drawerOut, ease: EXIT_EASE } }}
            >
            <div className="vault-monitor-top-section">
              <div className="vault-monitor-header">
                <span className="vault-monitor-title">Proje Detayı</span>
                {focusedProject && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <button
                      type="button"
                      className="vault-monitor-edit-btn"
                      onClick={() => handleOpenEditProject(focusedProject)}
                      title="Projeyi Düzenle"
                    >
                      DÜZENLE
                    </button>
                    <span className="vault-monitor-badge-format">{getReleaseFormat(focusedProject)}</span>
                  </div>
                )}
              </div>

            {focusedProject ? (
              <>
                <div
                  className="vault-monitor-art-wrap"
                  onClick={() => navigate(`/project/${focusedProject._id}`)}
                  title="Projeyi Aç"
                >
                  {focusedProject.coverImageUrl ? (
                    <motion.img
                      key={focusedProject._id}
                      src={formatUrl(focusedProject.coverImageUrl)}
                      alt=""
                      className="vault-monitor-art"
                      initial={{ opacity: 0.5, scale: 1.015 }}
                      animate={{ opacity: 1, scale: 1, transition: { duration: 0.16, ease: CAMERA_EASE } }}
                    />
                  ) : (
                    <div className="vault-monitor-art-empty">Kapak Görseli Yok</div>
                  )}
                </div>

                <div className="vault-monitor-meta">
                  <h3
                    className="vault-monitor-proj-title"
                    onClick={() => navigate(`/project/${focusedProject._id}`)}
                    title="Projeyi Aç"
                  >
                    {focusedProject.title}
                  </h3>
                  <span className="vault-monitor-proj-artist">
                    {resolveArtistName(null, focusedProject, null, 'BERAT')}
                  </span>

                  {focusedProject.description && (
                    <div className={`vault-desc-section ${isDescExpanded ? 'is-expanded' : ''}`}>
                      <div ref={descRef} className={`vault-desc-content ${isDescExpanded ? 'is-expanded' : ''}`}>
                        <p className="vault-desc-text">{focusedProject.description}</p>
                      </div>
                      {isDescOverflowing && (
                        <button
                          type="button"
                          className="vault-desc-toggle-btn"
                          onClick={() =>
                            setExpandedDescId((prev) =>
                              prev === focusedProject._id ? null : focusedProject._id
                            )
                          }
                          title={isDescExpanded ? 'Daha az göster' : 'Tüm açıklamayı göster'}
                        >
                          <span>{isDescExpanded ? 'Daha Az Göster' : 'Devamını Oku'}</span>
                          <svg
                            className={`vault-desc-chevron ${isDescExpanded ? 'is-rotated' : ''}`}
                            width="11"
                            height="11"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.4"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M6 9l6 6 6-6" />
                          </svg>
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="vault-monitor-tracklist-section">
                  <span className="vault-monitor-tracklist-label">
                    Şarkılar ({focusedProject.tracks?.length || 0})
                  </span>
                  <div className="vault-monitor-tracklist-scroll">
                    {!focusedProject.tracks || focusedProject.tracks.length === 0 ? (
                      <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', color: 'var(--text-dim)', padding: '12px 0' }}>BU PROJEDE PARÇA YOK.</span>
                    ) : (
                      focusedProject.tracks.map((track, tIdx) => {
                        const isTrackCurrent = currentTrack?._id === track._id;
                        return (
                          <div
                            key={track._id || tIdx}
                            className={`vault-monitor-track-item ${isTrackCurrent ? 'is-current' : ''}`}
                            onClick={() => handlePlayMonitorTrack(track, focusedProject)}
                          >
                            <span className="vault-monitor-track-title">
                              {String(tIdx + 1).padStart(2, '0')}. {track.title}
                            </span>
                            <span style={{ fontSize: '11px', opacity: 0.6 }}>
                              {isTrackCurrent && isPlaying ? 'Çalıyor' : 'Çal'}
                            </span>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </>
            ) : (
              <div style={{ padding: '40px 20px', textAlign: 'center', color: 'var(--text-dim)', fontSize: '11px', fontFamily: 'var(--font-mono)', letterSpacing: '0.18em', textTransform: 'uppercase' }}>
                İncelemek için sol listeden bir proje seçin.
              </div>
            )}
          </div>

          {focusedProject && (
            <div className="vault-monitor-actions">
              <button onClick={() => navigate(`/project/${focusedProject._id}`)} className="vault-action-link-btn is-primary">
                Projeyi Aç
              </button>
              <button onClick={() => handleQuickPlay(focusedProject)} className="vault-action-link-btn" title="Tümünü çal">
                Tümünü Çal
              </button>
            </div>
          )}
            </motion.aside>
          )}
        </AnimatePresence>
      </main>

      <footer className="studio-bottom-bar">
        <div className="studio-bottom-status">[projects]</div>
        <div className="studio-bottom-clock">
          <TimeDisplay />
        </div>
      </footer>

      {/* CREATION MODALS */}
      <Modal isOpen={formType === 'project'} onClose={() => setFormType(null)} title="YENİ KLASÖR / ALBÜM">
        <form onSubmit={handleCreateProject}>
          <label className="vault-modal-label"><span>KLASÖR / PROJE ADI</span></label>
          <input
            className="vault-modal-input"
            type="text"
            placeholder="ÖRN: STUDIO SESSIONS 2026"
            value={projectData.title}
            onChange={(e) => setProjectData({ ...projectData, title: e.target.value })}
            required
          />
          <label className="vault-modal-label"><span>AÇIKLAMA</span></label>
          <input
            className="vault-modal-input"
            type="text"
            placeholder="Notlar veya katalog açıklaması..."
            value={projectData.description}
            onChange={(e) => setProjectData({ ...projectData, description: e.target.value })}
          />
          <label className="vault-modal-label">
            <span>KAPAK GÖRSELİ (.JPG / .PNG)</span>
            {coverFile && <span className="vault-modal-tag">KADRAJLANDI</span>}
          </label>
          <div
            className="vault-file-dropzone"
            onClick={() => document.getElementById('projectCoverUploadInput')?.click()}
          >
            <span className="vault-file-dropzone-text">
              {coverFile ? coverFile.name : 'KAPAK GÖRSELİ SEÇ'}
            </span>
            <span>+</span>
            <input
              id="projectCoverUploadInput"
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={(e) => handleCoverSelect(e, 'project')}
            />
          </div>
          <button type="submit" className="btn-primary" style={{ width: '100%', marginTop: '4px' }} disabled={isUploading}>
            {isUploading ? 'YÜKLENİYOR...' : 'KLASÖRÜ OLUŞTUR'}
          </button>
        </form>
      </Modal>

      <Modal isOpen={formType === 'single'} onClose={() => setFormType(null)} title="TEKLİ ŞARKI (SINGLE)">
        <form onSubmit={handleUploadTrack}>
          <p style={{ color: 'var(--text-muted)', fontSize: '12px', marginBottom: '20px', lineHeight: '1.6' }}>
            Bu kayıt için arşivinde otomatik olarak özel bir Single klasörü oluşturulur.
          </p>
          <label className="vault-modal-label"><span>PARÇA ADI</span></label>
          <input
            className="vault-modal-input"
            type="text"
            placeholder="ÖRN: NOCTURNE IN F# MINOR"
            value={trackForm.title}
            onChange={(e) => setTrackForm({ ...trackForm, title: e.target.value })}
            required
          />
          <label className="vault-modal-label">
            <span>KAPAK GÖRSELİ (OPSİYONEL)</span>
            {singleCoverFile && <span className="vault-modal-tag">KADRAJLANDI</span>}
          </label>
          <div
            className="vault-file-dropzone"
            onClick={() => document.getElementById('singleCoverUploadInput')?.click()}
          >
            <span className="vault-file-dropzone-text">
              {singleCoverFile ? singleCoverFile.name : 'KAPAK GÖRSELİ SEÇ'}
            </span>
            <span>+</span>
            <input
              id="singleCoverUploadInput"
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={(e) => handleCoverSelect(e, 'single')}
            />
          </div>
          <label className="vault-modal-label">
            <span>SES DOSYASI (.MP3 / .WAV)</span>
            {audioFile && <span className="vault-modal-tag">SEÇİLDİ</span>}
          </label>
          <div
            className="vault-file-dropzone"
            onClick={() => document.getElementById('singleAudioUploadInput')?.click()}
          >
            <span className="vault-file-dropzone-text">
              {audioFile ? audioFile.name : 'SES DOSYASI SEÇ (.MP3 / .WAV)'}
            </span>
            <span>+</span>
            <input
              id="singleAudioUploadInput"
              type="file"
              accept="audio/*"
              style={{ display: 'none' }}
              onChange={(e) => setAudioFile(e.target.files[0])}
            />
          </div>
          <button type="submit" className="btn-primary" style={{ width: '100%', marginTop: '4px' }} disabled={isUploading}>
            {isUploading ? 'YÜKLENİYOR...' : 'SINGLE YAYINLA'}
          </button>
        </form>
      </Modal>

      {/* EDIT PROJECT MODAL */}
      <Modal isOpen={Boolean(editingProject)} onClose={() => setEditingProject(null)} title="PROJEYİ DÜZENLE">
        <form onSubmit={handleUpdateProject}>
          <label className="vault-modal-label"><span>PROJE ADI</span></label>
          <input
            className="vault-modal-input"
            type="text"
            placeholder="PROJE ADI"
            value={editProjectForm.title}
            onChange={(e) => setEditProjectForm({ ...editProjectForm, title: e.target.value })}
            required
          />
          <label className="vault-modal-label"><span>AÇIKLAMA</span></label>
          <input
            className="vault-modal-input"
            type="text"
            placeholder="Notlar veya katalog açıklaması..."
            value={editProjectForm.description}
            onChange={(e) => setEditProjectForm({ ...editProjectForm, description: e.target.value })}
          />
          <label className="vault-modal-label">
            <span>KAPAK GÖRSELİ DEĞİŞTİR</span>
            {editCoverFile && <span className="vault-modal-tag">KADRAJLANDI</span>}
          </label>
          <div
            className="vault-file-dropzone"
            onClick={() => document.getElementById('editProjectCoverInput')?.click()}
          >
            <span className="vault-file-dropzone-text">
              {editCoverFile ? editCoverFile.name : 'YENİ KAPAK SEÇ (.JPG / .PNG)'}
            </span>
            <span>+</span>
            <input
              id="editProjectCoverInput"
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={(e) => handleCoverSelect(e, 'editProject')}
            />
          </div>
          <button type="submit" className="btn-primary" style={{ width: '100%', marginTop: '4px' }} disabled={isUploading}>
            {isUploading ? 'KAYDEDİLİYOR...' : 'DEĞİŞİKLİKLERİ KAYDET'}
          </button>
        </form>
      </Modal>

      <ConfirmModal
        isOpen={Boolean(deleteTargetId)}
        title="PROJEYİ SİL"
        message="Bu projeyi ve içindeki tüm kayıtları kalıcı olarak silmek istediğinize emin misiniz?"
        confirmLabel="KALICI SİL"
        onConfirm={confirmDeleteProject}
        onClose={() => setDeleteTargetId(null)}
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

export default HomePage;
