import { useState, useEffect, useContext } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import api from '../api/axios';
import { AuthContext } from '../context/AuthContext';
import { PlayerContext } from '../context/PlayerContext';
import MusicPortfolioView from '../components/MusicPortfolioView';
import toast from 'react-hot-toast';

const SharedProjectPage = () => {
  const { token } = useParams();
  const { user } = useContext(AuthContext);
  const { playTrack, currentTrack, isPlaying, togglePlay } = useContext(PlayerContext);
  const navigate = useNavigate();

  const [project, setProject] = useState(null);
  const [loading, setLoading] = useState(true);
  const [cloning, setCloning] = useState(false);

  useEffect(() => {
    api.get(`/api/projects/shared/${token}`)
      .then(({ data }) => setProject(data))
      .catch(() => toast.error('Proje bulunamadı veya link geçersiz.'))
      .finally(() => setLoading(false));
  }, [token]);

  const handleClone = async () => {
    if (!user) {
      toast.error('Kütüphanene eklemek için önce giriş yapmalısın!');
      navigate('/auth');
      return;
    }
    setCloning(true);
    try {
      await api.post(`/api/projects/shared/${token}/clone`);
      toast.success('Proje kütüphanenize eklendi.');
      navigate('/');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Bir hata oluştu.');
    } finally {
      setCloning(false);
    }
  };

  const handleShare = () => {
    const link = window.location.href;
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
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-color)', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: '11px', letterSpacing: '0.2em', textTransform: 'uppercase' }}>
        PROJE BULUNAMADI.
      </div>
    );
  }

  const isOwner = user && project.artist && user._id === project.artist._id;

  return (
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
      onShare={handleShare}
      onCloneClick={!isOwner ? handleClone : null}
      cloning={cloning}
    />
  );
};

export default SharedProjectPage;
