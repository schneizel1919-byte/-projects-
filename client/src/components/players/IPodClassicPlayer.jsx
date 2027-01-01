import { useState, useRef, useCallback } from 'react';
import { formatUrl } from '../../utils/formatUrl';
import { playWheelTick, playMicroClick } from '../../utils/hardwareSounds';
import './RetroPlayers.css';

const IPOD_THEMES = [
  { id: 'classic', label: 'Classic' },
  { id: 'black', label: 'Black' },
  { id: 'u2', label: 'U2' },
  { id: 'chrome', label: 'Chrome' },
];

function fmt(s) {
  if (!isFinite(s) || isNaN(s) || s < 0) return '0:00';
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec < 10 ? '0' : ''}${sec}`;
}

export const IPodClassicPlayer = ({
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
  const [skin, setSkin] = useState(() => localStorage.getItem('projects_ipod_theme') || 'u2');
  const [screen, setScreen] = useState('nowPlaying'); // 'nowPlaying' | 'menu' | 'queue'
  const [menuIdx, setMenuIdx] = useState(0);
  const [queueIdx, setQueueIdx] = useState(0);
  const [backlight, setBacklight] = useState(true);
  const [wheelMode, setWheelMode] = useState('volume'); // 'volume' | 'scrub'

  const wheelRef = useRef(null);
  const dragAngleRef = useRef(null);
  const accumDegRef = useRef(0);

  const changeSkin = (id) => {
    setSkin(id);
    localStorage.setItem('projects_ipod_theme', id);
    playMicroClick();
  };

  const menuItems = [
    {
      label: 'Now Playing',
      right: '›',
      run: () => setScreen('nowPlaying'),
    },
    {
      label: `Çalma Sırası (${trackList.length})`,
      right: '›',
      run: () => {
        const cur = trackList.findIndex((t) => t._id === currentTrack?._id);
        setQueueIdx(cur >= 0 ? cur : 0);
        setScreen('queue');
      },
    },
    {
      label: `Karışık: ${shuffled ? 'Açık' : 'Kapalı'}`,
      right: shuffled ? '●' : '',
      run: () => onToggleShuffle(),
    },
    {
      label: `Tekrar: ${loopMode === 'one' ? 'Tek' : loopMode === 'all' ? 'Tümü' : 'Kapalı'}`,
      right: loopMode !== 'off' ? '●' : '',
      run: () => onCycleLoop(),
    },
    {
      label: `Arka Işık: ${backlight ? 'Açık' : 'Kapalı'}`,
      right: backlight ? '●' : '',
      run: () => setBacklight((b) => !b),
    },
    {
      label: `Kasa: ${IPOD_THEMES.find((t) => t.id === skin)?.label || 'Classic'}`,
      right: '↻',
      run: () => {
        const idx = IPOD_THEMES.findIndex((t) => t.id === skin);
        const next = IPOD_THEMES[(idx + 1) % IPOD_THEMES.length];
        changeSkin(next.id);
      },
    },
  ];

  const stepWheel = useCallback(
    (delta) => {
      playWheelTick();
      if (screen === 'menu') {
        setMenuIdx((prev) => (prev + delta + menuItems.length) % menuItems.length);
      } else if (screen === 'queue') {
        if (trackList.length > 0) {
          setQueueIdx((prev) => (prev + delta + trackList.length) % trackList.length);
        }
      } else if (screen === 'nowPlaying') {
        if (wheelMode === 'scrub' && duration > 0) {
          const nextTime = Math.max(0, Math.min(duration, currentTime + delta * 4));
          onSeek(nextTime);
        } else {
          const curVol = isMuted ? 0 : volume;
          const nextVol = Math.max(0, Math.min(1, Math.round((curVol + delta * 0.05) * 20) / 20));
          onVolumeChange(nextVol);
        }
      }
    },
    [
      screen,
      menuItems.length,
      trackList.length,
      wheelMode,
      duration,
      currentTime,
      isMuted,
      volume,
      onSeek,
      onVolumeChange,
    ]
  );

  // Circular Click-Wheel pointer drag tracking
  const handleWheelPointerDown = (e) => {
    if (e.target.closest('.ipod-center-btn') || e.target.closest('.ipod-wheel-hit')) return;
    const rect = wheelRef.current?.getBoundingClientRect();
    if (!rect) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    dragAngleRef.current = Math.atan2(e.clientY - cy, e.clientX - cx) * (180 / Math.PI);
    accumDegRef.current = 0;

    const onMove = (moveEvt) => {
      const ang = Math.atan2(moveEvt.clientY - cy, moveEvt.clientX - cx) * (180 / Math.PI);
      let diff = ang - dragAngleRef.current;
      if (diff > 180) diff -= 360;
      if (diff < -180) diff += 360;
      dragAngleRef.current = ang;
      accumDegRef.current += diff;
      if (Math.abs(accumDegRef.current) >= 24) {
        const steps = Math.trunc(accumDegRef.current / 24);
        accumDegRef.current -= steps * 24;
        stepWheel(steps > 0 ? 1 : -1);
      }
    };

    const onUp = () => {
      dragAngleRef.current = null;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const handleWheelScroll = (e) => {
    e.preventDefault();
    stepWheel(e.deltaY > 0 ? 1 : -1);
  };

  const handleMenuClick = () => {
    playMicroClick();
    if (screen === 'queue') setScreen('menu');
    else if (screen === 'nowPlaying') setScreen('menu');
    else setScreen('nowPlaying');
  };

  const handleSelectClick = () => {
    playMicroClick();
    if (screen === 'menu') {
      menuItems[menuIdx]?.run();
    } else if (screen === 'queue') {
      const picked = trackList[queueIdx];
      if (picked) {
        onPlayTrack(picked, trackList, projectInfo);
        setScreen('nowPlaying');
      }
    } else if (screen === 'nowPlaying') {
      setWheelMode((m) => (m === 'volume' ? 'scrub' : 'volume'));
    }
  };

  const trackIndex = Math.max(0, trackList.findIndex((t) => t._id === currentTrack?._id));
  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const volPct = Math.round((isMuted ? 0 : volume) * 100);

  return (
    <div className="retro-device-stage">
      {/* On-Stage Finish Selector */}
      <div className="retro-finish-bar">
        <span className="retro-finish-label">KASA</span>
        {IPOD_THEMES.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`retro-finish-btn ${skin === t.id ? 'is-active' : ''}`}
            onClick={() => changeSkin(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Physical iPod Classic Hardware Body */}
      <div className={`ipod-shell is-${skin}`}>
        <div className="ipod-screen-bezel">
          <div className={`ipod-lcd ${backlight ? 'is-lit' : ''}`}>
            {/* LCD Top Status Bar */}
            <div className="ipod-lcd-topbar">
              <span className="ipod-lcd-play-icon">{isPlaying ? '▶' : '❚❚'}</span>
              <span className="ipod-lcd-header-title">
                {screen === 'nowPlaying' ? 'Now Playing' : screen === 'queue' ? 'Çalma Sırası' : '[PROJECTS]'}
              </span>
              <span className="ipod-lcd-battery">
                <span className="ipod-lcd-battery-fill" />
              </span>
            </div>

            {/* LCD Body */}
            <div className="ipod-lcd-body">
              {screen === 'nowPlaying' && (
                <div className="ipod-np-screen">
                  <div className="ipod-np-meta-top">
                    <span>{trackIndex + 1} of {Math.max(1, trackList.length)}</span>
                    <span>{shuffled ? 'SHF' : ''} {loopMode === 'one' ? 'RPT1' : loopMode === 'all' ? 'RPT' : ''}</span>
                  </div>

                  <div className="ipod-np-main">
                    <div className="ipod-np-art">
                      {currentCover ? (
                        <img src={formatUrl(currentCover)} alt="" />
                      ) : (
                        <span>♪</span>
                      )}
                    </div>
                    <div className="ipod-np-text">
                      <div className="ipod-np-title">{currentTrack?.title || 'Parça Yok'}</div>
                      <div className="ipod-np-artist">{artistName}</div>
                      <div className="ipod-np-album">{projectInfo?.title || 'Archive Vault'}</div>
                    </div>
                  </div>

                  {/* Interactive Progress / Volume / Scrub Bar */}
                  <div className="ipod-np-bar-wrap">
                    <div className="ipod-np-mode-hint">
                      {wheelMode === 'scrub' ? '◆ SARMA MODU (TEKERLEK)' : `SES: %${volPct}`}
                    </div>
                    <div
                      className="ipod-np-bar-track"
                      onClick={(e) => {
                        if (!duration) return;
                        const rect = e.currentTarget.getBoundingClientRect();
                        const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                        onSeek(ratio * duration);
                      }}
                    >
                      <div
                        className={`ipod-np-bar-fill ${wheelMode === 'scrub' ? 'is-scrub' : ''}`}
                        style={{ width: `${wheelMode === 'scrub' ? progressPct : progressPct}%` }}
                      />
                    </div>
                    <div className="ipod-np-times">
                      <span>{fmt(currentTime)}</span>
                      <span>-{fmt(Math.max(0, duration - currentTime))}</span>
                    </div>
                  </div>
                </div>
              )}

              {screen === 'menu' && (
                <ul className="ipod-menu-list">
                  {menuItems.map((item, idx) => (
                    <li
                      key={item.label}
                      className={`ipod-menu-item ${idx === menuIdx ? 'is-selected' : ''}`}
                      onClick={() => {
                        setMenuIdx(idx);
                        playMicroClick();
                        item.run();
                      }}
                    >
                      <span>{item.label}</span>
                      <span className="ipod-menu-chevron">{item.right}</span>
                    </li>
                  ))}
                </ul>
              )}

              {screen === 'queue' && (
                <ul className="ipod-menu-list">
                  {trackList.length === 0 ? (
                    <li className="ipod-menu-empty">Kuyruk boş</li>
                  ) : (
                    trackList.map((tr, idx) => (
                      <li
                        key={tr._id || idx}
                        className={`ipod-menu-item ${idx === queueIdx ? 'is-selected' : ''}`}
                        onClick={() => {
                          setQueueIdx(idx);
                          playMicroClick();
                          onPlayTrack(tr, trackList, projectInfo);
                          setScreen('nowPlaying');
                        }}
                      >
                        <span className="ipod-queue-name">
                          {tr._id === currentTrack?._id ? '▶ ' : `${idx + 1}. `}
                          {tr.title}
                        </span>
                        <span className="ipod-menu-chevron">›</span>
                      </li>
                    ))
                  )}
                </ul>
              )}
            </div>
          </div>
        </div>

        {/* Authentic Interactive Click Wheel */}
        <div
          ref={wheelRef}
          className="ipod-click-wheel"
          onPointerDown={handleWheelPointerDown}
          onWheel={handleWheelScroll}
          title="Tekerleği dairesel çevir veya kaydır"
        >
          <button type="button" className="ipod-wheel-hit is-top" onClick={handleMenuClick}>
            MENU
          </button>
          <button
            type="button"
            className="ipod-wheel-hit is-left"
            onClick={() => {
              playMicroClick();
              onPlayPrev();
            }}
          >
            ⏮
          </button>
          <button
            type="button"
            className="ipod-wheel-hit is-right"
            onClick={() => {
              playMicroClick();
              onPlayNext();
            }}
          >
            ⏭
          </button>
          <button
            type="button"
            className="ipod-wheel-hit is-bottom"
            onClick={() => {
              playMicroClick();
              onTogglePlay();
            }}
          >
            ⏯
          </button>

          <button
            type="button"
            className="ipod-center-btn"
            onClick={handleSelectClick}
            title={screen === 'nowPlaying' ? 'Ses / Sarma Modu Değiştir' : 'Seç'}
          />
        </div>
      </div>

      <div className="retro-device-hint">
        TEKERLEĞİ ÇEVİR VEYA SCROLL YAP · <strong>MENU</strong> İLE LİSTEYE GİR · ORTA TUŞLA <strong>SES / SARMA</strong> DEĞİŞTİR
      </div>
    </div>
  );
};

export default IPodClassicPlayer;
