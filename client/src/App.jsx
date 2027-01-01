import { useContext } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { MotionConfig, LayoutGroup } from 'motion/react';
import GlobalAudioPlayer from './components/GlobalAudioPlayer';
import CommandPalette from './components/CommandPalette';
import MotionRouteStage from './motion/MotionRouteStage';
import { PlayerContext } from './context/PlayerContext';
import { AuthContext } from './context/AuthContext';

import HomePage from './pages/HomePage';
import ProjectPage from './pages/ProjectPage';
import AuthPage from './pages/AuthPage';
import ProfilePage from './pages/ProfilePage';
import SharedProjectPage from './pages/SharedProjectPage';
import SocialPage from './pages/SocialPage';
import SharedDemoPage from './pages/SharedDemoPage';

function App() {
  const { currentTrack } = useContext(PlayerContext);
  const { user } = useContext(AuthContext);
  const location = useLocation();

  return (
    <MotionConfig reducedMotion="user">
      <LayoutGroup>
        <div
          style={{
            paddingBottom: currentTrack ? '84px' : '0',
            minHeight: '100vh',
            display: 'flex',
            flexDirection: 'column',
            background: 'var(--bg-color)',
            color: 'var(--text-color)',
          }}
        >
          <main style={{ flex: 1, display: 'flex', flexDirection: 'column', overflowX: 'clip' }}>
            <MotionRouteStage isAuthenticated={Boolean(user)}>
              <Routes location={location}>
                <Route path="/" element={<HomePage />} />
                <Route path="/project/:id" element={<ProjectPage />} />
                <Route path="/shared/:token" element={<SharedProjectPage />} />
                <Route path="/auth" element={<AuthPage />} />
                <Route path="/profile" element={<ProfilePage />} />
                <Route path="/profile/:id" element={<ProfilePage />} />
                <Route path="/social" element={<SocialPage />} />
                <Route path="/social/:friendId" element={<SocialPage />} />
                <Route path="/shared-demo/:token" element={<SharedDemoPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </MotionRouteStage>
          </main>
          <GlobalAudioPlayer />
          <CommandPalette />
        </div>
      </LayoutGroup>
    </MotionConfig>
  );
}

export default App;
