import { useState, useEffect, useContext } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import api from '../api/axios';
import { AuthContext } from '../context/AuthContext';
import { PlayerContext } from '../context/PlayerContext';
import { uploadFile } from '../utils/uploadFile';
import ImageCropModal from '../components/ImageCropModal';
import Modal from '../components/Modal';
import ConfirmModal from '../components/ConfirmModal';
import PosterExportModal from '../components/PosterExportModal';
import MusicPortfolioView from '../components/MusicPortfolioView';
import toast from 'react-hot-toast';

const ProjectPage = () => {
  const { id } = useParams();
  const { user } = useContext(AuthContext);
  const { playTrack, currentTrack, isPlaying, togglePlay, updateCurrentTrackData } = useContext(PlayerContext);

  const [project, setProject] = useState(null);
  const [loading, setLoading] = useState(true);
  const [trackForm, setTrackForm] = useState({ title: '', bpm: '', musicalKey: '' });
  const [audioFile, setAudioFile] = useState(null);
  const [trackCoverFile, setTrackCoverFile] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [showTrackModal, setShowTrackModal] = useState(false);
  const [batchUploadStatus, setBatchUploadStatus] = useState(null);

  // Edit Track State (Title, BPM, Musical Key, Cover)
  const [editingTrack, setEditingTrack] = useState(null);
  const [editTrackForm, setEditTrackForm] = useState({ title: '', bpm: '', musicalKey: '' });
  const [editTrackCoverFile, setEditTrackCoverFile] = useState(null);

  // Image Cropping State
  const [cropConfig, setCropConfig] = useState(null);
  const [confirmState, setConfirmState] = useState(null);

  // Edit Project State
  const [showEditProjectModal, setShowEditProjectModal] = useState(false);
  const [editProjectForm, setEditProjectForm] = useState({ title: '', description: '' });
  const [editProjectCoverFile, setEditProjectCoverFile] = useState(null);

  // Taşıma (Move) & Poster Export state'leri
  const [showMoveModal, setShowMoveModal] = useState(false);
  const [showPosterModal, setShowPosterModal] = useState(false);
  const [userProjects, setUserProjects] = useState([]);
  const [selectedTargetProject, setSelectedTargetProject] = useState('');
  const [isMoving, setIsMoving] = useState(false);

  const navigate = useNavigate();

  const closeCropModal = () => {
    setCropConfig((prev) => {
      if (prev?.imageSrc) URL.revokeObjectURL(prev.imageSrc);
      return null;
    });
  };

  const handleTrackCoverSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const src = URL.createObjectURL(file);
    setCropConfig((prev) => {
      if (prev?.imageSrc) URL.revokeObjectURL(prev.imageSrc);
      return {
        imageSrc: src,
        fileName: file.name,
        type: 'trackCover',
        aspect: 1,
        cropShape: 'rect',
        title: 'ŞARKI KAPAĞINI KADRAJLA',
      };
    });
    e.target.value = '';
  };

  const handleProjectCoverSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const src = URL.createObjectURL(file);
    setCropConfig((prev) => {
      if (prev?.imageSrc) URL.revokeObjectURL(prev.imageSrc);
      return {
        imageSrc: src,
        fileName: file.name,
        type: 'projectCover',
        aspect: 1,
        cropShape: 'rect',
        title: 'PROJE KAPAĞINI KADRAJLA',
      };
    });
    e.target.value = '';
  };

  const handleCropComplete = (croppedFile) => {
    if (cropConfig?.type === 'projectCover') {
      setEditProjectCoverFile(croppedFile);
      toast.success('Proje kapağı kadrajlandı.');
    } else if (cropConfig?.type === 'editTrackCover') {
      setEditTrackCoverFile(croppedFile);
      toast.success('Yeni parça kapağı kadrajlandı.');
    } else {
      setTrackCoverFile(croppedFile);
      toast.success('Şarkı kapağı kadrajlandı.');
    }
    closeCropModal();
  };

  const handleEditTrackCoverSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const src = URL.createObjectURL(file);
    setCropConfig((prev) => {
      if (prev?.imageSrc) URL.revokeObjectURL(prev.imageSrc);
      return {
        imageSrc: src,
        fileName: file.name,
        type: 'editTrackCover',
        aspect: 1,
        cropShape: 'rect',
        title: 'PARÇA KAPAĞINI KADRAJLA',
      };
    });
    e.target.value = '';
  };

  const handleOpenEditTrack = (track) => {
    setEditingTrack(track);
    setEditTrackForm({
      title: track.title || '',
      bpm: track.bpm || '',
      musicalKey: track.musicalKey || '',
    });
    setEditTrackCoverFile(null);
  };

  const handleSaveTrackEdit = async (e) => {
    e.preventDefault();
    if (!editingTrack) return;
    setIsUploading(true);
    try {
      const finalCoverUrl = editTrackCoverFile
        ? await uploadFile(editTrackCoverFile)
        : editingTrack.coverImageUrl || '';
      const { data } = await api.put(`/api/tracks/${editingTrack._id}`, {
        title: editTrackForm.title,
        bpm: editTrackForm.bpm,
        musicalKey: editTrackForm.musicalKey,
        coverImageUrl: finalCoverUrl,
      });
      setProject((prev) => ({
        ...prev,
        tracks: (prev.tracks || []).map((t) => (t._id === data._id ? data : t)),
      }));
      updateCurrentTrackData(data);
      setEditingTrack(null);
      setEditTrackCoverFile(null);
      toast.success('Parça bilgileri güncellendi.');
    } catch (error) {
      console.error(error);
      toast.error('Parça güncellenemedi.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleReorderTracks = async (reorderedTracks) => {
    setProject((prev) => ({ ...prev, tracks: reorderedTracks }));
    try {
      const { data } = await api.put(`/api/projects/${id}/reorder`, {
        trackIds: reorderedTracks.map((t) => t._id),
      });
      setProject(data);
      toast.success('Parça sırası kaydedildi.');
    } catch {
      toast.error('Sıralama kaydedilemedi.');
    }
  };

  const handleDropAudioFiles = async (files) => {
    const audioExts = /\.(mp3|wav|flac|ogg|m4a|aac)$/i;
    const valid = files.filter((f) => f.type?.startsWith('audio/') || audioExts.test(f.name));
    if (valid.length === 0) {
      toast.error('Yalnızca ses dosyaları (.wav, .flac, .mp3, .m4a, .ogg) bırakılabilir.');
      return;
    }

    let uploadedCount = 0;
    for (let i = 0; i < valid.length; i++) {
      const file = valid[i];
      setBatchUploadStatus({ current: i + 1, total: valid.length, fileName: file.name });
      try {
        const audioUrl = await uploadFile(file);
        const cleanTitle = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim() || `TRACK ${i + 1}`;
        const { data } = await api.post('/api/tracks', {
          title: cleanTitle,
          audioUrl,
          projectId: id,
        });
        setProject((prev) => ({ ...prev, tracks: [...(prev.tracks || []), data] }));
        uploadedCount++;
      } catch (err) {
        console.error(err);
      }
    }
    setBatchUploadStatus(null);
    if (uploadedCount > 0) {
      toast.success(`${uploadedCount} parça klasöre yüklendi.`);
    }
  };

  const handleOpenEditProject = () => {
    if (!project) return;
    setEditProjectForm({
      title: project.title || '',
      description: project.description || '',
    });
    setEditProjectCoverFile(null);
    setShowEditProjectModal(true);
  };

  const handleSaveProjectEdit = async (e) => {
    e.preventDefault();
    setIsUploading(true);
    try {
      const finalCoverUrl = editProjectCoverFile
        ? await uploadFile(editProjectCoverFile)
        : project.coverImageUrl || '';
      const { data } = await api.put(`/api/projects/${id}`, {
        title: editProjectForm.title,
        description: editProjectForm.description,
        coverImageUrl: finalCoverUrl,
      });
      setProject((prev) => ({
        ...prev,
        title: data.title,
        description: data.description,
        coverImageUrl: data.coverImageUrl,
      }));
      setShowEditProjectModal(false);
      setEditProjectCoverFile(null);
      toast.success('Proje güncellendi.');
    } catch (error) {
      console.error(error);
      toast.error('Proje güncellenemedi.');
    } finally {
      setIsUploading(false);
    }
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
        bpm: trackForm.bpm,
        musicalKey: trackForm.musicalKey,
        audioUrl: finalAudioUrl,
        coverImageUrl: finalCoverUrl,
        projectId: id
      });

      setProject((prev) => ({ ...prev, tracks: [...(prev.tracks || []), data] }));
      setTrackForm({ title: '', bpm: '', musicalKey: '' });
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

  const handleDeleteTrack = (trackId) => {
    setConfirmState({
      title: 'PARÇAYI SİL',
      message: 'Bu parçayı projeden kalıcı olarak silmek istediğinize emin misiniz?',
      confirmLabel: 'PARÇAYI SİL',
      action: async () => {
        try {
          await api.delete(`/api/tracks/${trackId}`);
          setProject((prev) => ({
            ...prev,
            tracks: prev.tracks.filter((t) => t._id !== trackId),
          }));
          toast.success('Şarkı silindi.');
        } catch {
          toast.error('Şarkı silinirken hata oluştu.');
        }
      },
    });
  };

  const handleDeleteProject = () => {
    setConfirmState({
      title: 'PROJEYİ SİL',
      message: 'Bu projeyi ve içindeki tüm kayıtları kalıcı olarak silmek istediğinize emin misiniz?',
      confirmLabel: 'PROJEYİ SİL',
      action: async () => {
        try {
          await api.delete(`/api/projects/${id}`);
          toast.success('Proje silindi.');
          navigate('/');
        } catch {
          toast.error('Proje silinemedi.');
        }
      },
    });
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
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-color)' }}>
        <div className="spinner" />
      </div>
    );
  }

  if (!project) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', gap: '18px', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-color)', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: '11px', letterSpacing: '0.2em', textTransform: 'uppercase' }}>
        <span>PROJE BULUNAMADI.</span>
        <Link to="/" className="btn-outline">ARŞİVE DÖN</Link>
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
        onEditTrack={handleOpenEditTrack}
        onDeleteTrack={handleDeleteTrack}
        onReorderTracks={handleReorderTracks}
        onDropFiles={handleDropAudioFiles}
        batchUploadStatus={batchUploadStatus}
        onShare={handleShare}
        onPosterClick={() => setShowPosterModal(true)}
        onAddTrackClick={() => setShowTrackModal(true)}
        onEditProjectClick={handleOpenEditProject}
        onMoveClick={handleOpenMoveModal}
        onDeleteProject={handleDeleteProject}
      />

      {/* Projeyi Düzenle Modalı */}
      <Modal isOpen={showEditProjectModal} onClose={() => setShowEditProjectModal(false)} title="PROJEYİ DÜZENLE">
        <form onSubmit={handleSaveProjectEdit}>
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
            {editProjectCoverFile && <span className="vault-modal-tag">KADRAJLANDI</span>}
          </label>
          <div
            className="vault-file-dropzone"
            onClick={() => document.getElementById('editSingleProjectCoverInput')?.click()}
          >
            <span className="vault-file-dropzone-text">
              {editProjectCoverFile ? editProjectCoverFile.name : 'YENİ KAPAK SEÇ (.JPG / .PNG)'}
            </span>
            <span>+</span>
            <input
              id="editSingleProjectCoverInput"
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={handleProjectCoverSelect}
            />
          </div>
          <button type="submit" className="btn-primary" style={{ width: '100%', marginTop: '4px' }} disabled={isUploading}>
            {isUploading ? 'KAYDEDİLİYOR...' : 'DEĞİŞİKLİKLERİ KAYDET'}
          </button>
        </form>
      </Modal>

      {/* Şarkı Ekleme Modalı */}
      <Modal isOpen={showTrackModal} onClose={() => setShowTrackModal(false)} title="YENİ PARÇA EKLE">
        <form onSubmit={handleAddTrack}>
          <label className="vault-modal-label"><span>PARÇA ADI</span></label>
          <input
            className="vault-modal-input"
            type="text"
            placeholder="ÖRN: TRACK 01"
            value={trackForm.title}
            onChange={(e) => setTrackForm({ ...trackForm, title: e.target.value })}
            required
          />

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div>
              <label className="vault-modal-label"><span>BPM (OPSİYONEL)</span></label>
              <input
                className="vault-modal-input"
                type="number"
                min="20"
                max="300"
                placeholder="140"
                value={trackForm.bpm}
                onChange={(e) => setTrackForm({ ...trackForm, bpm: e.target.value })}
              />
            </div>
            <div>
              <label className="vault-modal-label"><span>TON (OPSİYONEL)</span></label>
              <input
                className="vault-modal-input"
                type="text"
                placeholder="C# Min"
                maxLength={20}
                value={trackForm.musicalKey}
                onChange={(e) => setTrackForm({ ...trackForm, musicalKey: e.target.value })}
              />
            </div>
          </div>

          <label className="vault-modal-label">
            <span>PARÇA KAPAĞI (OPSİYONEL)</span>
            {trackCoverFile && <span className="vault-modal-tag">KADRAJLANDI</span>}
          </label>
          <div
            className="vault-file-dropzone"
            onClick={() => document.getElementById('trackCoverInput')?.click()}
          >
            <span className="vault-file-dropzone-text">
              {trackCoverFile ? trackCoverFile.name : 'KAPAK GÖRSELİ SEÇ (.JPG / .PNG)'}
            </span>
            <span>+</span>
            <input
              id="trackCoverInput"
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={handleTrackCoverSelect}
            />
          </div>

          <label className="vault-modal-label">
            <span>SES DOSYASI (.MP3 / .WAV)</span>
            {audioFile && <span className="vault-modal-tag">SEÇİLDİ</span>}
          </label>
          <div
            className="vault-file-dropzone"
            onClick={() => document.getElementById('audioInput')?.click()}
          >
            <span className="vault-file-dropzone-text">
              {audioFile ? audioFile.name : 'SES DOSYASI SEÇ (.MP3 / .WAV)'}
            </span>
            <span>+</span>
            <input
              id="audioInput"
              type="file"
              accept="audio/*"
              style={{ display: 'none' }}
              onChange={(e) => setAudioFile(e.target.files[0])}
            />
          </div>

          <button type="submit" className="btn-primary" style={{ width: '100%', marginTop: '4px' }} disabled={isUploading}>
            {isUploading ? 'YÜKLENİYOR...' : 'PARÇAYI EKLE'}
          </button>
        </form>
      </Modal>

      {/* Parça Düzenle Modalı (Başlık, BPM, Ton, Kapak) */}
      <Modal isOpen={Boolean(editingTrack)} onClose={() => setEditingTrack(null)} title="PARÇAYI DÜZENLE">
        <form onSubmit={handleSaveTrackEdit}>
          <label className="vault-modal-label"><span>PARÇA ADI</span></label>
          <input
            className="vault-modal-input"
            type="text"
            value={editTrackForm.title}
            onChange={(e) => setEditTrackForm({ ...editTrackForm, title: e.target.value })}
            required
          />

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div>
              <label className="vault-modal-label"><span>BPM</span></label>
              <input
                className="vault-modal-input"
                type="number"
                min="20"
                max="300"
                placeholder="140"
                value={editTrackForm.bpm}
                onChange={(e) => setEditTrackForm({ ...editTrackForm, bpm: e.target.value })}
              />
            </div>
            <div>
              <label className="vault-modal-label"><span>MÜZİKAL TON</span></label>
              <input
                className="vault-modal-input"
                type="text"
                placeholder="C# Min"
                maxLength={20}
                value={editTrackForm.musicalKey}
                onChange={(e) => setEditTrackForm({ ...editTrackForm, musicalKey: e.target.value })}
              />
            </div>
          </div>

          <label className="vault-modal-label">
            <span>PARÇA KAPAĞI DEĞİŞTİR</span>
            {editTrackCoverFile && <span className="vault-modal-tag">KADRAJLANDI</span>}
          </label>
          <div
            className="vault-file-dropzone"
            onClick={() => document.getElementById('editTrackCoverInput')?.click()}
          >
            <span className="vault-file-dropzone-text">
              {editTrackCoverFile ? editTrackCoverFile.name : 'YENİ KAPAK SEÇ (.JPG / .PNG)'}
            </span>
            <span>+</span>
            <input
              id="editTrackCoverInput"
              type="file"
              accept="image/*"
              style={{ display: 'none' }}
              onChange={handleEditTrackCoverSelect}
            />
          </div>

          <button type="submit" className="btn-primary" style={{ width: '100%', marginTop: '4px' }} disabled={isUploading}>
            {isUploading ? 'KAYDEDİLİYOR...' : 'PARÇAYI GÜNCELLE'}
          </button>
        </form>
      </Modal>

      {/* Şarkı Taşıma Modalı */}
      <Modal isOpen={showMoveModal} onClose={() => setShowMoveModal(false)} title="PARÇALARI TAŞI">
        <form onSubmit={handleMoveProject}>
          <p style={{ color: 'var(--text-muted)', fontSize: '12px', marginBottom: '20px', lineHeight: '1.65' }}>
            Bu projedeki tüm parçalar seçeceğiniz hedef projeye aktarılır ve mevcut klasör silinir.
          </p>
          <label className="vault-modal-label"><span>HEDEF KLASÖR / PROJE</span></label>
          <select
            className="input-field"
            value={selectedTargetProject}
            onChange={(e) => setSelectedTargetProject(e.target.value)}
            required
          >
            <option value="" disabled>SEÇİNİZ...</option>
            {userProjects.map((p) => (
              <option key={p._id} value={p._id}>{p.title}</option>
            ))}
          </select>
          <button type="submit" className="btn-primary" style={{ width: '100%', marginTop: '4px' }} disabled={isMoving || !selectedTargetProject}>
            {isMoving ? 'TAŞINIYOR...' : 'PARÇALARI TAŞI'}
          </button>
        </form>
      </Modal>

      <PosterExportModal
        isOpen={showPosterModal}
        onClose={() => setShowPosterModal(false)}
        mode="project"
        title={project.title}
        subtitle={project.artist?.name || 'ARCHIVE RELEASE'}
        kicker={
          (project.tracks?.length || 0) > 6
            ? '[ALBUM]'
            : (project.tracks?.length || 0) >= 2
            ? '[EP]'
            : '[SINGLE]'
        }
        coverImageUrl={project.coverImageUrl}
        items={(project.tracks || []).map((t, idx) => ({
          code: String(idx + 1).padStart(2, '0'),
          label: t.title,
          right: [t.bpm ? `${t.bpm} BPM` : '', t.musicalKey || ''].filter(Boolean).join(' / '),
        }))}
        footerMeta={`${project.tracks?.length || 0} PARÇA // ${
          project.createdAt ? new Date(project.createdAt).getFullYear() : new Date().getFullYear()
        }`}
      />

      <ConfirmModal
        isOpen={Boolean(confirmState)}
        title={confirmState?.title}
        message={confirmState?.message}
        confirmLabel={confirmState?.confirmLabel}
        onConfirm={() => confirmState?.action?.()}
        onClose={() => setConfirmState(null)}
      />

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
          onClose={closeCropModal}
        />
      )}
    </>
  );
};

export default ProjectPage;
