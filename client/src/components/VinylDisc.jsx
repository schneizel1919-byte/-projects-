import { useRef, useEffect } from 'react';
import { formatUrl } from '../utils/formatUrl';

const SPIN_MAX = 0.45;
const BURST_DURATION = 600;

export function VinylDisc({
  coverUrl,
  title = '',
  artist = '',
  isPlaying = false,
  isZoomed = false,
  trackKey = 0,
  direction = null,
  onZoomToggle = () => {},
}) {
  const spinRef = useRef(null);
  const rotRef = useRef(0);
  const velRef = useRef(0);
  const burstRef = useRef({ from: 0, start: 0, active: false, pending: false });
  const lastKey = useRef(trackKey);

  useEffect(() => {
    if (trackKey !== lastKey.current) {
      lastKey.current = trackKey;
      if (direction) {
        burstRef.current.from = direction === 'prev' ? 360 : -360;
        burstRef.current.pending = true;
      }
    }
  }, [trackKey, direction]);

  useEffect(() => {
    let raf = 0;

    const loop = (now) => {
      const el = spinRef.current;
      if (el) {
        if (isPlaying) {
          velRef.current += (SPIN_MAX - velRef.current) * 0.15;
        } else {
          velRef.current *= 0.95;
          if (velRef.current < 0.001) velRef.current = 0;
        }

        if (isZoomed) {
          const target = Math.round(rotRef.current / 360) * 360;
          const nx = rotRef.current + (target - rotRef.current) * 0.08;
          rotRef.current = Math.abs(target - nx) < 0.1 ? target : nx;
        } else {
          rotRef.current += velRef.current;
        }

        const burst = burstRef.current;
        if (burst.pending) {
          burst.start = now;
          burst.pending = false;
          burst.active = true;
        }

        let b = 0;
        if (burst.active) {
          const t = (now - burst.start) / BURST_DURATION;
          if (t >= 1) {
            burst.active = false;
          } else {
            b = burst.from * (1 - Math.pow(1 - t, 3));
          }
        }

        el.style.transform = `rotate(${rotRef.current + b}deg)`;
      }

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, isZoomed]);

  const resolvedCover = coverUrl ? formatUrl(coverUrl) : null;

  return (
    <div
      className={`vinyl-stage ${isZoomed ? 'is-zoomed' : ''}`}
      onClick={(e) => {
        e.stopPropagation();
        onZoomToggle();
      }}
      title="Plak görünümünü büyütmek/küçültmek için tıklayın"
    >
      {/* Tonearm (Turntable Needle) */}
      <div className={`tonearm ${isPlaying ? 'is-playing' : ''}`}>
        <div className="tonearm-base" />
        <div className="tonearm-arm" />
        <div className="tonearm-cartridge" />
      </div>

      {/* Rotating Vinyl Record */}
      <div className="vinyl-disc-wrapper">
        <div className="vinyl-disc-reflection" />
        <div className="vinyl-disc" ref={spinRef}>
          {/* Vinyl Grooves */}
          <div className="vinyl-groove-ring ring-1" />
          <div className="vinyl-groove-ring ring-2" />
          <div className="vinyl-groove-ring ring-3" />

          {/* Center Label with Cover Image */}
          <div className="vinyl-center-label">
            {resolvedCover ? (
              <img
                key={`cover-${trackKey}-${resolvedCover}`}
                src={resolvedCover}
                alt={`${title} — ${artist}`}
                className="vinyl-cover-img vinyl-cover-transition"
                draggable={false}
              />
            ) : (
              <div
                key={`placeholder-${trackKey}`}
                className="vinyl-cover-placeholder vinyl-cover-transition"
              >
                <div className="vinyl-placeholder-disc" />
              </div>
            )}
            <div className="vinyl-spindle-hole">
              <div className="spindle-inner" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default VinylDisc;
