import { useState } from 'react';
import { formatUrl } from '../../utils/formatUrl';
import { playMicroClick, playMechanicalClack } from '../../utils/hardwareSounds';
import './RetroPlayers.css';

const DISCMAN_FINISHES = [
  { id: 'smoke', label: 'Obsidian Smoke' },
  { id: 'silver', label: 'Silver Y2K' },
  { id: 'ice', label: 'Clear Ice' },
];

function fmt(s) {
  if (!isFinite(s) || isNaN(s) || s < 0) return '00:00';
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export const DiscmanPlayer = ({
  currentTrack,
  trackList = [],
  projectInfo,
  currentCover,
  artistName,
  isPlaying,
  currentTime,
  duration,
  volume,
  isMuted,
  shuffled,
  loopMode,
  onTogglePlay,
  onPlayNext,
  onPlayPrev,
  onPlayTrack,
  onSeek,
  onVolumeChange,
  onToggleShuffle,
  onCycleLoop,
}) => {
  const [finish, setFinish] = useState(() => localStorage.getItem('projects_discman_finish') || 'smoke');
  const [lidOpen, setLidOpen] = useState(false);

  const changeFinish = (id) => {
    setFinish(id);
    localStorage.setItem('projects_discman_finish', id);
    playMicroClick();
  };

  const trackIdx = Math.max(0, trackList.findIndex((t) => t._id === currentTrack?._id));
  const trackNum = String(trackIdx + 1).padStart(2, '0');

  return (
    <div className="retro-device-stage">
      <div className="retro-finish-bar">
        <span className="retro-finish-label">KASA</span>
        {DISCMAN_FINISHES.map((f) => (
          <button
            key={f.id}
            type="button"
            className={`retro-finish-btn ${finish === f.id ? 'is-active' : ''}`}
            onClick={() => changeFinish(f.id)}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className={`discman-deck is-${finish}`}>
        {/* Top Square-Rounded Compact Disc Chassis with Transparent Circular Dome */}
        <div className="discman-lid-housing">
          <div className="discman-hinge-bar">
            <span>COMPACT DISC DIGITAL AUDIO</span>
            <span>ESP · ANTI-SHOCK // [PROJECTS]</span>
          </div>

          <div className="discman-window-well">
            {!lidOpen ? (
              <div
                className="discman-cd-chamber"
                onClick={() => {
                  playMicroClick();
                  onTogglePlay();
                }}
                title={isPlaying ? 'Duraklatmak için tıkla' : 'Oynatmak için tıkla'}
              >
                {/* Photorealistic Spinning Compact Disc with Holographic Rainbow Shimmer */}
                <div className={`discman-cd-disc ${isPlaying ? 'is-spinning' : ''}`}>
                  {currentCover && (
                    <img
                      src={formatUrl(currentCover)}
                      alt=""
                      className="discman-cd-art"
                      draggable={false}
                    />
                  )}
                  <div className="discman-cd-holo" />
                  <div className="discman-cd-rings" />
                  <div className="discman-cd-label-ring">
                    <span className="discman-cd-print-title">
                      {(currentTrack?.title || 'DISC 01').toUpperCase()}
                    </span>
                  </div>
                  <div className="discman-cd-clamp">
                    <div className="discman-cd-spindle" />
                  </div>
                </div>

                {/* Smoked Acrylic Glass Reflection Over Dome */}
                <div className="discman-glass-glare" />
              </div>
            ) : (
              <div className="discman-tray-selector">
                <div className="walkman-tray-header">
                  <span>DİSK PARÇALARI ({trackList.length})</span>
                  <button
                    type="button"
                    className="walkman-tray-close"
                    onClick={() => {
                      playMechanicalClack(false);
                      setLidOpen(false);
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
                        playMechanicalClack(false);
                        onPlayTrack(tr, trackList, projectInfo);
                        setLidOpen(false);
                      }}
                    >
                      <span className="walkman-tray-idx">TRK {String(idx + 1).padStart(2, '0')}</span>
                      <span className="walkman-tray-title">{tr.title}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Lower Control Bezel: Retro Segmented LCD + Brushed Metal Buttons */}
        <div className="discman-control-bezel">
          {/* Segmented Digital LCD Strip */}
          <div className="discman-lcd-display">
            <div className="discman-lcd-top">
              <span className="discman-lcd-trk">TRK {trackNum}</span>
              <span className="discman-lcd-time">
                {fmt(currentTime)} <small>/ {fmt(duration)}</small>
              </span>
              <span className="discman-lcd-flags">
                {isPlaying ? '▶' : '❚❚'} {shuffled ? 'SHF' : ''} {loopMode !== 'off' ? 'RPT' : ''}
              </span>
            </div>
            <div className="discman-lcd-marquee">
              {(currentTrack?.title || 'NO DISC').toUpperCase()} — {artistName}
            </div>
          </div>

          {/* Scrub & Volume Row */}
          <div className="discman-sliders-row">
            <input
              type="range"
              min="0"
              max={duration || 1}
              step="0.5"
              value={currentTime}
              onChange={(e) => onSeek(Number(e.target.value))}
              className="retro-range-slider"
              title="Parça Konumu"
            />
            <div className="discman-vol-mini">
              <span>VOL</span>
              <input
                type="range"
                min="0"
                max="1"
                step="0.02"
                value={isMuted ? 0 : volume}
                onChange={(e) => onVolumeChange(Number(e.target.value))}
                className="retro-range-slider"
              />
            </div>
          </div>

          {/* Tactile Metallic Buttons */}
          <div className="discman-btn-row">
            <button
              type="button"
              className={`discman-metal-btn ${shuffled ? 'is-active' : ''}`}
              onClick={() => {
                playMicroClick();
                onToggleShuffle();
              }}
            >
              SHF
            </button>
            <button
              type="button"
              className="discman-metal-btn"
              onClick={() => {
                playMicroClick();
                onPlayPrev();
              }}
            >
              ⏮
            </button>
            <button
              type="button"
              className={`discman-metal-btn is-play ${isPlaying ? 'is-active' : ''}`}
              onClick={() => {
                playMicroClick();
                if (lidOpen) setLidOpen(false);
                onTogglePlay();
              }}
            >
              {isPlaying ? '❚❚ PAUSE' : '▶ PLAY'}
            </button>
            <button
              type="button"
              className="discman-metal-btn"
              onClick={() => {
                playMicroClick();
                onPlayNext();
              }}
            >
              ⏭
            </button>
            <button
              type="button"
              className={`discman-metal-btn ${loopMode !== 'off' ? 'is-active' : ''}`}
              onClick={() => {
                playMicroClick();
                onCycleLoop();
              }}
            >
              {loopMode === 'one' ? 'RPT1' : 'RPT'}
            </button>
            <button
              type="button"
              className={`discman-metal-btn is-open-btn ${lidOpen ? 'is-active' : ''}`}
              onClick={() => {
                playMechanicalClack(true);
                setLidOpen((o) => !o);
              }}
            >
              ⏏ OPEN
            </button>
          </div>
        </div>
      </div>

      <div className="retro-device-hint">
        DİSKE TIKLA OYNAT/DURAKLAT · <strong>OPEN</strong> İLE ŞEFFAF KAPAĞI AÇIP PARÇA SEÇ
      </div>
    </div>
  );
};

export default DiscmanPlayer;
