import { useState } from 'react';
import { CassettePlayer } from '../ui/TranslucentCassettePlayer';
import { playMechanicalClack } from '../../utils/hardwareSounds';
import './RetroPlayers.css';

const CASSETTE_EDITIONS = [
  {
    id: 'teal',
    label: 'Emerald Clear',
    casingColor: '#2E6B64',
    casingOpacity: 0.55,
    accentColor: '#D9772B',
    metalColor: '#A3A3A3',
    doorColor: '#C9C5C6',
  },
  {
    id: 'obsidian',
    label: 'Obsidian Smoke',
    casingColor: '#1E2026',
    casingOpacity: 0.62,
    accentColor: '#D63B30',
    metalColor: '#8E929B',
    doorColor: '#B5B7BC',
  },
  {
    id: 'crimson',
    label: 'Ruby Clear',
    casingColor: '#6E1E22',
    casingOpacity: 0.56,
    accentColor: '#E84A3C',
    metalColor: '#A8A8B0',
    doorColor: '#CEC8C6',
  },
  {
    id: 'ice',
    label: 'Frosted Ice',
    casingColor: '#6D8196',
    casingOpacity: 0.45,
    accentColor: '#D63B30',
    metalColor: '#BFC4CC',
    doorColor: '#DCDFE4',
  },
];

function fmt(s) {
  if (!isFinite(s) || isNaN(s) || s < 0) return '00:00';
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export const WalkmanPlayer = ({
  currentTrack,
  trackList = [],
  projectInfo,
  artistName,
  isPlaying,
  currentTime,
  duration,
  volume,
  isMuted,
  onTogglePlay,
  onPlayNext,
  onPlayPrev,
  onPlayTrack,
  onSeek,
  onVolumeChange,
}) => {
  const [editionId, setEditionId] = useState(
    () => localStorage.getItem('projects_walkman_edition') || 'obsidian'
  );
  const [showInternals, setShowInternals] = useState(true);
  const [showTray, setShowTray] = useState(false);

  const edition = CASSETTE_EDITIONS.find((e) => e.id === editionId) || CASSETTE_EDITIONS[1];
  const progress = duration > 0 ? Math.max(0, Math.min(1, currentTime / duration)) : 0.25;

  const selectEdition = (id) => {
    setEditionId(id);
    localStorage.setItem('projects_walkman_edition', id);
    playMechanicalClack(false);
  };

  return (
    <div className="retro-device-stage">
      {/* Translucent Shell Finish + X-Ray Internals Toggle */}
      <div className="retro-finish-bar">
        <span className="retro-finish-label">KASA</span>
        {CASSETTE_EDITIONS.map((ed) => (
          <button
            key={ed.id}
            type="button"
            className={`retro-finish-btn ${edition.id === ed.id ? 'is-active' : ''}`}
            onClick={() => selectEdition(ed.id)}
          >
            {ed.label}
          </button>
        ))}
        <button
          type="button"
          className={`retro-finish-btn ${showInternals ? 'is-active' : ''}`}
          onClick={() => {
            playMechanicalClack(false);
            setShowInternals((v) => !v);
          }}
          title="İç Devre / Motor / Dişlileri Göster"
        >
          {showInternals ? 'X-RAY: AÇIK' : 'X-RAY: KAPALI'}
        </button>
        <button
          type="button"
          className={`retro-finish-btn ${showTray ? 'is-active' : ''}`}
          onClick={() => {
            playMechanicalClack(true);
            setShowTray((v) => !v);
          }}
        >
          ⏏ KASETLER ({trackList.length})
        </button>
      </div>

      {/* Photorealistic 21st.dev Translucent Cassette Player wired to real audio */}
      {!showTray ? (
        <div style={{ width: '100%', maxWidth: '580px' }}>
          <CassettePlayer
            casingColor={edition.casingColor}
            casingOpacity={edition.casingOpacity}
            accentColor={edition.accentColor}
            metalColor={edition.metalColor}
            doorColor={edition.doorColor}
            cassetteLabelColor="#EEE8DA"
            tapeColor="#4A2F1C"
            backgroundColor="transparent"
            brandName="[PROJECTS]"
            tapeLabel={`${currentTrack?.title || 'untitled'} — ${artistName}`}
            sideCode="C-60"
            size={560}
            showInternals={showInternals}
            clickSound={true}
            isPlaying={isPlaying}
            progress={progress}
            onTogglePlay={onTogglePlay}
            onRewind={() => {
              if (currentTime > 5) onSeek(Math.max(0, currentTime - 10));
              else onPlayPrev();
            }}
            onFastForward={() => {
              if (duration > 0 && currentTime + 12 < duration) onSeek(currentTime + 12);
              else onPlayNext();
            }}
          />
        </div>
      ) : (
        <div className="walkman-tray-modal">
          <div className="walkman-tray-header">
            <span>KASET SEÇ ({trackList.length} BANT)</span>
            <button
              type="button"
              className="walkman-tray-close"
              onClick={() => {
                playMechanicalClack(true);
                setShowTray(false);
              }}
            >
              KAPAĞI KAPAT
            </button>
          </div>
          <div className="walkman-tray-list">
            {trackList.map((tr, idx) => (
              <button
                key={tr._id || idx}
                type="button"
                className={`walkman-tray-item ${tr._id === currentTrack?._id ? 'is-active' : ''}`}
                onClick={() => {
                  playMechanicalClack(true);
                  onPlayTrack(tr, trackList, projectInfo);
                  setShowTray(false);
                }}
              >
                <span className="walkman-tray-idx">SIDE A-{String(idx + 1).padStart(2, '0')}</span>
                <span className="walkman-tray-title">{tr.title}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Compact Live Tape Telemetry + Scrub & Volume Strip */}
      <div className="translucent-hud-strip">
        <span className="translucent-hud-time">{fmt(currentTime)}</span>
        <input
          type="range"
          min="0"
          max={duration || 1}
          step="0.5"
          value={currentTime}
          onChange={(e) => onSeek(Number(e.target.value))}
          className="retro-range-slider"
          title="Bant Konumu"
        />
        <span className="translucent-hud-time">{fmt(duration)}</span>
        <span className="translucent-hud-sep">|</span>
        <span className="translucent-hud-time">VOL {Math.round((isMuted ? 0 : volume) * 100)}%</span>
        <input
          type="range"
          min="0"
          max="1"
          step="0.02"
          value={isMuted ? 0 : volume}
          onChange={(e) => onVolumeChange(Number(e.target.value))}
          className="retro-range-slider"
          style={{ maxWidth: '90px' }}
          title="Ses Seviyesi"
        />
      </div>

      <div className="retro-device-hint">
        KASETÇALARA VEYA ÜSTTEKİ <strong>REW / FF / STOP / PLAY</strong> TUŞLARINA TIKLA · MOTOR, KAYIŞ VE DİŞLİLER CANLI DÖNER
      </div>
    </div>
  );
};

export default WalkmanPlayer;
