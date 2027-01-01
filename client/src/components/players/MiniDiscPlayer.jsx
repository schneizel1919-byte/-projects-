import { useState, useEffect, useRef } from 'react';
import { formatUrl } from '../../utils/formatUrl';
import { playMicroClick, playWheelTick } from '../../utils/hardwareSounds';
import './RetroPlayers.css';

const MD_FINISHES = [
  { id: 'titanium', label: 'Titanium' },
  { id: 'obsidian', label: 'Obsidian' },
  { id: 'cobalt', label: 'Cobalt' },
];

const EQ_BARS = 12;

function fmt(s) {
  if (!isFinite(s) || isNaN(s) || s < 0) return '00:00';
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export const MiniDiscPlayer = ({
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
  getFrequencyData,
  onTogglePlay,
  onPlayNext,
  onPlayPrev,
  onPlayTrack,
  onSeek,
  onVolumeChange,
  onToggleShuffle,
  onCycleLoop,
}) => {
  const [finish, setFinish] = useState(() => localStorage.getItem('projects_md_finish') || 'titanium');
  const [showGroup, setShowGroup] = useState(false);
  const [jogRotation, setJogRotation] = useState(0);
  const eqRefs = useRef([]);

  const changeFinish = (id) => {
    setFinish(id);
    localStorage.setItem('projects_md_finish', id);
    playMicroClick();
  };

  // Live 12-band dot-matrix LCD spectrum driven by Web Audio API
  useEffect(() => {
    let rafId = 0;
    const renderEq = () => {
      const freq = isPlaying && typeof getFrequencyData === 'function' ? getFrequencyData() : null;
      for (let i = 0; i < EQ_BARS; i++) {
        const el = eqRefs.current[i];
        if (!el) continue;
        if (!freq || !isPlaying) {
          el.style.height = '12%';
        } else {
          const bin = Math.min(freq.length - 1, Math.floor((i / EQ_BARS) * freq.length * 0.65));
          const level = Math.max(12, Math.min(100, Math.round((freq[bin] / 255) * 100)));
          el.style.height = `${level}%`;
        }
      }
      rafId = requestAnimationFrame(renderEq);
    };
    rafId = requestAnimationFrame(renderEq);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, getFrequencyData]);

  const handleJogWheel = (e) => {
    e.preventDefault();
    const dir = e.deltaY > 0 ? 1 : -1;
    playWheelTick();
    setJogRotation((r) => r + dir * 22);
    if (duration > 0) {
      onSeek(Math.max(0, Math.min(duration, currentTime + dir * 5)));
    }
  };

  const trackIdx = Math.max(0, trackList.findIndex((t) => t._id === currentTrack?._id));
  const trackNum = String(trackIdx + 1).padStart(2, '0');
  const volPct = Math.round((isMuted ? 0 : volume) * 100);

  return (
    <div className="retro-device-stage">
      <div className="retro-finish-bar">
        <span className="retro-finish-label">KASA</span>
        {MD_FINISHES.map((f) => (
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

      <div className={`minidisc-deck is-${finish}`}>
        {/* Top Brushed Magnesium Housing */}
        <div className="md-top-header">
          <div className="md-brand-block">
            <span className="md-logo-badge">MD</span>
            <div className="md-brand-lines">
              <span className="md-brand-name">MINIDISC // MZ-R900</span>
              <span className="md-brand-sub">ATRAC3 DSP · [PROJECTS] ARCHIVE</span>
            </div>
          </div>
          <span className="md-format-stamp">74 MIN · HI-MD</span>
        </div>

        {/* Authentic Backlit Dot-Matrix Pixel LCD Strip */}
        <div className="md-dotmatrix-lcd">
          <div className="md-lcd-left">
            <div className="md-lcd-status-row">
              <span className="md-lcd-badge">{isPlaying ? '▶ PLAY' : '❚❚ PAUSE'}</span>
              <span className="md-lcd-trk">TRK {trackNum}</span>
              <span className="md-lcd-time">{fmt(currentTime)}</span>
              {shuffled && <span className="md-lcd-flag">SHF</span>}
              {loopMode !== 'off' && <span className="md-lcd-flag">{loopMode === 'one' ? 'REP1' : 'REP'}</span>}
            </div>
            <div className="md-lcd-scroll-title">
              {(currentTrack?.title || 'NO DISC').toUpperCase()} // {artistName}
            </div>
            <div className="md-lcd-progress-rail" onClick={(e) => {
              if (!duration) return;
              const rect = e.currentTarget.getBoundingClientRect();
              onSeek(Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)) * duration);
            }}>
              <div
                className="md-lcd-progress-fill"
                style={{ width: `${duration > 0 ? (currentTime / duration) * 100 : 0}%` }}
              />
            </div>
          </div>

          {/* Live 12-band Dot-Matrix Spectrum */}
          <div className="md-lcd-eq">
            {Array.from({ length: EQ_BARS }).map((_, i) => (
              <span
                key={i}
                ref={(el) => { eqRefs.current[i] = el; }}
                className="md-lcd-eq-bar"
              />
            ))}
          </div>
        </div>

        {/* Center Deck Split: Square Translucent MiniDisc Cartridge Window + Jog-Dial */}
        <div className="md-body-split">
          <div className="md-cartridge-window" onClick={() => { playMicroClick(); setShowGroup((g) => !g); }} title="Disk listesini aç/kapat">
            {!showGroup ? (
              <div className="md-cartridge-shell">
                <div className="md-cartridge-shutter">
                  <span>MD·74</span>
                </div>
                <div className={`md-micro-disc ${isPlaying ? 'is-spinning' : ''}`}>
                  {currentCover && (
                    <img src={formatUrl(currentCover)} alt="" className="md-micro-disc-art" />
                  )}
                  <div className="md-micro-disc-holo" />
                  <div className="md-micro-disc-hub" />
                </div>
              </div>
            ) : (
              <div className="md-group-list">
                {trackList.map((tr, idx) => (
                  <button
                    key={tr._id || idx}
                    type="button"
                    className={`md-group-item ${tr._id === currentTrack?._id ? 'is-active' : ''}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      playMicroClick();
                      onPlayTrack(tr, trackList, projectInfo);
                      setShowGroup(false);
                    }}
                  >
                    <span>{String(idx + 1).padStart(2, '0')}</span>
                    <span className="md-group-title">{tr.title}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right Control Deck: Iconic Silver Jog-Dial + Etched Micro Buttons */}
          <div className="md-controls-deck">
            <div className="md-jog-section">
              <div
                className="md-jog-dial"
                onWheel={handleJogWheel}
                title="Scroll ile sar · Tıkla oynat/duraklat"
                onClick={() => {
                  playMicroClick();
                  onTogglePlay();
                }}
              >
                <div className="md-jog-ring" style={{ transform: `rotate(${jogRotation}deg)` }}>
                  <span className="md-jog-dimple" />
                </div>
                <span className="md-jog-center">{isPlaying ? '❚❚' : '▶'}</span>
              </div>
              <span className="md-jog-caption">JOG DIAL · SCROLL SARMA</span>
            </div>

            <div className="md-micro-grid">
              <button type="button" className="md-micro-btn" onClick={() => { playMicroClick(); onPlayPrev(); }}>⏮ PRV</button>
              <button type="button" className="md-micro-btn" onClick={() => { playMicroClick(); onPlayNext(); }}>NXT ⏭</button>
              <button type="button" className={`md-micro-btn ${shuffled ? 'is-active' : ''}`} onClick={() => { playMicroClick(); onToggleShuffle(); }}>SHF</button>
              <button type="button" className={`md-micro-btn ${loopMode !== 'off' ? 'is-active' : ''}`} onClick={() => { playMicroClick(); onCycleLoop(); }}>RPT</button>
              <button type="button" className={`md-micro-btn is-wide ${showGroup ? 'is-active' : ''}`} onClick={() => { playMicroClick(); setShowGroup((g) => !g); }}>
                GROUP / LİSTE ({trackList.length})
              </button>
            </div>

            <div className="md-vol-strip">
              <span>VOL {volPct}%</span>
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
        </div>
      </div>

      <div className="retro-device-hint">
        <strong>JOG DIAL</strong> ÜSTÜNDE SCROLL İLE SAR · <strong>GROUP</strong> İLE MİNİDİSC PARÇALARINI DEĞİŞTİR
      </div>
    </div>
  );
};

export default MiniDiscPlayer;
