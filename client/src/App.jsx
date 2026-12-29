import { useContext } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import GlobalAudioPlayer from './components/GlobalAudioPlayer';
import { PlayerContext } from './context/PlayerContext';

import HomePage from './pages/HomePage';
import ProjectPage from './pages/ProjectPage';
import AuthPage from './pages/AuthPage';
import ProfilePage from './pages/ProfilePage';
import SharedProjectPage from './pages/SharedProjectPage';

function App() {
  const { currentTrack } = useContext(PlayerContext);

  return (
    <div style={{ paddingBottom: currentTrack ? '90px' : '0', minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <main style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/project/:id" element={<ProjectPage />} />
          <Route path="/shared/:token" element={<SharedProjectPage />} />
          <Route path="/auth" element={<AuthPage />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/profile/:id" element={<ProfilePage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <GlobalAudioPlayer />
    </div>
  );
}

export default App;
