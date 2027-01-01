import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './index.css';
import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import { ThemeProvider } from './context/ThemeContext';
import { PlayerProvider } from './context/PlayerContext';
import { Toaster } from 'react-hot-toast';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <SocketProvider>
          <ThemeProvider>
          <PlayerProvider>
            <App />
            <Toaster
              position="bottom-right"
              containerStyle={{
                bottom: 52,
                right: 24,
              }}
              toastOptions={{
                style: {
                  borderRadius: '0',
                  background: 'var(--bg-surface-elevated)',
                  color: 'var(--text-color)',
                  border: '1px solid var(--gray-border-strong)',
                  fontFamily: "'IBM Plex Mono', monospace",
                  fontSize: '11px',
                  letterSpacing: '0.1em',
                  textTransform: 'uppercase',
                  padding: '12px 16px',
                  boxShadow: 'none',
                },
                iconTheme: {
                  primary: 'var(--accent-color)',
                  secondary: 'var(--bg-surface-elevated)',
                },
              }}
            />
          </PlayerProvider>
          </ThemeProvider>
        </SocketProvider>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);
