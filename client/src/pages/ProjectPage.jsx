import { useState, useEffect, useContext } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import api from '../api/axios';
import { AuthContext } from '../context/AuthContext';
import { PlayerContext } from '../context/PlayerContext';
import { uploadFile } from '../utils/uploadFile';
import ImageCropModal from '../components/ImageCropModal';
import Modal from '../components/Modal';
import MusicPortfolioView from '../components/MusicPortfolioView';
import toast from 'react-hot-toast';

const ProjectPage = () => {
  const { id } = useParams();
  const { user } = useContext(AuthContext);
  const { playTrack, currentTrack, isPlaying, togglePlay } = useContext(PlayerContext);

  const [project, setProject] = useState(null);
  const [loading, setLoading] = useState(true);
  const [trackForm, setTrackForm] = useState({ title: '' });
  const [audioFile, setAudioFile] = useState(null);
  const [trackCoverFile, setTrackCoverFile] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [showTrackModal, setShowTrackModal] = useState(false);

  // Image Cropping State
  const [cropConfig, setCropConfig] = useState(null);

  // Taşıma (Move) işlemi state'leri
  const [showMoveModal, setShowMoveModal] = useState(false);
  const [userProjects, setUserProjects] = useState([]);
  const [selectedTargetProject, setSelectedTargetProject] = useState('');
  const [isMoving, setIsMoving] = useState(false);

  const navigate = useNavigate();

  const handleTrackCoverSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const src = URL.createObjectURL(file);
    setCropConfig({
      imageSrc: src,
      fileName: file.name,
      aspect: 1,
      cropShape: 'rect',
      title: 'Şarkı Kapağını Kadrajla',
    });
    e.target.value = '';
  };

  const handleCropComplete = (croppedFile) => {
    setTrackCoverFile(croppedFile);
    toast.success('Şarkı kapağı kadrajlandı.');
    setCropConfig(null);
  };

  useEffect(() => {
    const fetchProject = async () => {
      try {
        const { data } = await api.get(`/api/projects/${id}`);
        setProject(data);
      } catch (error) {
        console.error(error);
      } finally {
        setLoading(false);
      }
    };
    fetchProject();
  }, [id]);

  const handleAddTrack = async (e) => {
    e.preventDefault();
    if (!audioFile) {
      toast.error('Lütfen bir ses dosyası seçin.');
      return;
    }

    setIsUploading(true);
    try {
      // 1. Ses dosyasını yükle
      const finalAudioUrl = await uploadFile(audioFile);

      // 2. Varsa Şarkı Kapağını yükle
      const finalCoverUrl = trackCoverFile ? await uploadFile(trackCoverFile) : '';

      // 3. Track oluştur
      const { data } = await api.post('/api/tracks', {
        title: trackForm.title,
        audioUrl: finalAudioUrl,
        coverImageUrl: finalCoverUrl,
        projectId: id
      });

      setProject((prev) => ({ ...prev, tracks: [...(prev.tracks || []), data] }));
      setTrackForm({ title: '' });
      setAudioFile(null);
      setTrackCoverFile(null);
      setShowTrackModal(false);
      toast.success('Şarkı ve kapak başarıyla eklendi.');
    } catch (error) {
      console.error(error);
      toast.error('Şarkı yüklenirken bir hata oluştu.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleDeleteTrack = async (trackId) => {
    if (!window.confirm('Bu şarkıyı silmek istediğinize emin misiniz?')) return;
    try {
      await api.delete(`/api/tracks/${trackId}`);
      setProject((prev) => ({
        ...prev,
        tracks: prev.tracks.filter(t => t._id !== trackId)
      }));
      toast.success('Şarkı silindi.');
    } catch (error) {
      toast.error('Şarkı silinirken hata oluştu.');
    }
  };

  const handleDeleteProject = async () => {
    if (!window.confirm('Bu projeyi tamamen silmek istediğinize emin misiniz?')) return;
    try {
      await api.delete(`/api/projects/${id}`);
      toast.success('Proje silindi.');
      navigate('/');
    } catch (error) {
      toast.error('Proje silinemedi.');
    }
  };

  const handleOpenMoveModal = async () => {
    setShowMoveModal(true);
    if (userProjects.length === 0 && user) {
      try {
        const { data } = await api.get(`/api/users/${user._id}/projects`);
        setUserProjects(data.projects.filter(p => p._id !== id));
      } catch (error) {
        console.error(error);
      }
    }
  };

  const handleMoveProject = async (e) => {
    e.preventDefault();
    if (!selectedTargetProject) return;
    setIsMoving(true);
    try {
      await api.post(`/api/projects/${id}/move`, { targetProjectId: selectedTargetProject });
      toast.success('Şarkılar taşındı.');
      navigate(`/project/${selectedTargetProject}`);
    } catch (error) {
      console.error(error);
      toast.error('Taşıma sırasında hata oluştu.');
    } finally {
      setIsMoving(false);
    }
  };

  const handleShare = () => {
    if (!project?.shareToken) return;
    const link = `${window.location.origin}/shared/${project.shareToken}`;
    navigator.clipboard.writeText(link);
    toast.success('Paylaşım linki panoya kopyalandı.');
  };

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#000' }}>
        <div className="spinner" />
      </div>
    );
  }

  if (!project) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', gap: '14px', alignItems: 'center', justifyContent: 'center', background: '#08090b', color: 'rgba(255,255,255,0.55)' }}>
        <span>Proje bulunamadı.</span>
        <Link to="/" className="btn-outline">Kütüphaneye Dön</Link>
      </div>
    );
  }

  const isOwner = user && project.artist && user._id === project.artist._id;

  return (
    <>
      {/* FULLSCREEN EDITORIAL MUSIC PORTFOLIO UI */}
      <MusicPortfolioView
        project={project}
        tracks={project.tracks || []}
        currentTrack={currentTrack}
        isPlaying={isPlaying}
        isOwner={isOwner}
        onPlayTrack={(track, list, p) => {
          if (currentTrack?._id === track._id) {
            togglePlay();
          } else {
            playTrack(track, list, p);
          }
        }}
        onDeleteTrack={handleDeleteTrack}
        onShare={handleShare}
        onAddTrackClick={() => setShowTrackModal(true)}
        onMoveClick={handleOpenMoveModal}
        onDeleteProject={handleDeleteProject}
      />

      {/* Şarkı Ekleme Modalı */}
      <Modal isOpen={showTrackModal} onClose={() => setShowTrackModal(false)} title="Yeni Şarkı Ekle">
        <form onSubmit={handleAddTrack} style={{ padding: '8px' }}>
          <div style={{ marginBottom: '16px' }}>
            <label style={{ display: 'block', fontSize: '13px', marginBottom: '8px', color: 'rgba(255,255,255,0.7)' }}>Şarkı Adı</label>
            <input
              className="input-field"
              type="text"
              placeholder="Örn: Track 01"
              value={trackForm.title}
              onChange={(e) => setTrackForm({ ...trackForm, title: e.target.value })}
              required
            />
          </div>

          <div style={{ marginBottom: '16px' }}>
            <label style={{ display: 'block', fontSize: '13px', marginBottom: '8px', color: 'rgba(255,255,255,0.7)' }}>
              Şarkı Kapağı (İsteğe Bağlı - .jpg, .png) {trackCoverFile && <span style={{ color: '#34d399', fontSize: '11px' }}>✓ Kadrajlandı</span>}
            </label>
            <input
              id="trackCoverInput"
              className="input-field"
              type="file"
              accept="image/*"
              onChange={handleTrackCoverSelect}
            />
          </div>

          <div style={{ marginBottom: '24px' }}>
            <label style={{ display: 'block', fontSize: '13px', marginBottom: '8px', color: 'rgba(255,255,255,0.7)' }}>Ses Dosyası (.mp3, .wav)</label>
            <input
              id="audioInput"
              className="input-field"
              type="file"
              accept="audio/*"
              onChange={(e) => setAudioFile(e.target.files[0])}
              required
            />
          </div>

          <button type="submit" className="btn-primary" style={{ width: '100%' }} disabled={isUploading}>
            {isUploading ? 'Yükleniyor...' : 'Şarkıyı Ekle'}
          </button>
        </form>
      </Modal>

      {/* Şarkı Taşıma Modalı */}
      <Modal isOpen={showMoveModal} onClose={() => setShowMoveModal(false)} title="Şarkıları Taşı">
        <form onSubmit={handleMoveProject} style={{ padding: '8px' }}>
          <p style={{ color: 'gray', fontSize: '13px', marginBottom: '16px', lineHeight: '1.5' }}>
            Bu projedeki tüm şarkılar seçeceğiniz başka bir projeye taşınacak ve bu proje silinecektir.
          </p>
          <div style={{ marginBottom: '20px' }}>
            <label style={{ display: 'block', fontSize: '13px', marginBottom: '8px', color: 'rgba(255,255,255,0.7)' }}>Hedef Klasör / Proje Seç</label>
            <select
              className="input-field"
              value={selectedTargetProject}
              onChange={(e) => setSelectedTargetProject(e.target.value)}
              required
            >
              <option value="" disabled>Seçiniz...</option>
              {userProjects.map((p) => (
                <option key={p._id} value={p._id}>{p.title}</option>
              ))}
            </select>
          </div>
          <button type="submit" className="btn-primary" style={{ width: '100%' }} disabled={isMoving || !selectedTargetProject}>
            {isMoving ? 'Taşınıyor...' : 'Şarkıları Taşı'}
          </button>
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
    </>
  );
};

export default ProjectPage;
