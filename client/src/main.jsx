import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './index.css';
import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { PlayerProvider } from './context/PlayerContext';
import { Toaster } from 'react-hot-toast';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <ThemeProvider>
          <PlayerProvider>
            <App />
            <Toaster
              position="bottom-right"
              toastOptions={{
                style: {
                  borderRadius: '0',
                  background: '#111',
                  color: '#fff',
                  border: '1px solid #333',
                  fontSize: '14px',
                },
                iconTheme: {
                  primary: '#fff',
                  secondary: '#111',
                },
              }}
            />
          </PlayerProvider>
        </ThemeProvider>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);
