import { useState, useEffect, useRef, useMemo } from 'react';
import './WaveformScrubber.css';

// In-memory waveform peak cache keyed by track/stream ID so decoding only happens once
const waveformPeakCache = new Map();

let sharedDecodeCtx = null;
function getDecodeAudioContext() {
  if (!sharedDecodeCtx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) sharedDecodeCtx = new AudioCtx();
  }
  return sharedDecodeCtx;
}

function generateDeterministicFallback(seedStr, count) {
  let hash = 2166136261;
  const s = String(seedStr || 'projects-wave');
  for (let i = 0; i < s.length; i++) {
    hash ^= s.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const bars = [];
  for (let i = 0; i < count; i++) {
    hash ^= i * 2654435761;
    hash = Math.imul(hash, 16777619);
    const rand = ((hash >>> 0) % 1000) / 1000;
    const envelope = Math.sin((i / count) * Math.PI);
    const height = 0.16 + (0.28 + 0.56 * envelope) * (0.32 + 0.68 * rand);
    bars.push(Math.min(1, Math.max(0.14, height)));
  }
  return bars;
}

async function decodeWaveformPeaks(url, barCount, signal) {
  const ctx = getDecodeAudioContext();
  if (!ctx || !url) return null;
  const res = await fetch(url, { signal });
  if (!res.ok) return null;
  const arrayBuffer = await res.arrayBuffer();
  if (signal?.aborted) return null;
  const audioBuffer = await ctx.decodeAudioData(arrayBuffer.slice(0));
  const raw = audioBuffer.getChannelData(0);
  const blockSize = Math.max(1, Math.floor(raw.length / barCount));
  const peaks = new Array(barCount);
  let maxPeak = 0.001;

  for (let i = 0; i < barCount; i++) {
    const start = i * blockSize;
    const end = Math.min(raw.length, start + blockSize);
    const step = Math.max(1, Math.floor((end - start) / 64));
    let sumSq = 0;
    let samples = 0;
    for (let j = start; j < end; j += step) {
      const v = raw[j];
      sumSq += v * v;
      samples++;
    }
    const rms = Math.sqrt(sumSq / Math.max(1, samples));
    peaks[i] = rms;
    if (rms > maxPeak) maxPeak = rms;
  }

  return peaks.map((p) => Math.max(0.14, Math.min(1, Math.pow(p / maxPeak, 0.78))));
}

function fmtWaveTime(sec) {
  if (!isFinite(sec) || isNaN(sec) || sec < 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Architectural Bar Waveform Scrubber — Oscilloscope / Split-Mirror Edition
 * Variants:
 *  - 'oscilloscope': Fullscreen machined tape-window module with ruler ticks, 70/30 mirror split & telemetry rail
 *  - 'compact': Sleek inline scrubber for TTL chat cards & Synced Listening bar
 *  - 'miniPreview': Non-interactive studio tape silhouette for Project Tracklist cards
 */
const WaveformScrubber = ({
  audioUrl,
  cacheKey,
  currentTime = 0,
  duration = 0,
  onSeek,
  notes = [],
  onNoteClick,
  barCount = 80,
  height = 56,
  compact = false,
  variant,
  isActiveTrack = false,
}) => {
  const mode = variant || (compact ? 'compact' : 'oscilloscope');
  const isInteractive = mode !== 'miniPreview' && Boolean(onSeek);
  const effectiveKey = `${cacheKey || audioUrl || 'wave'}:${barCount}`;
  const fallbackBars = useMemo(
    () => generateDeterministicFallback(effectiveKey, barCount),
    [effectiveKey, barCount]
  );

  const [decodedMap, setDecodedMap] = useState({});
  const [hoverRatio, setHoverRatio] = useState(null);
  const [activeNoteId, setActiveNoteId] = useState(null);
  const wrapRef = useRef(null);
  const isDraggingRef = useRef(false);

  const bars = waveformPeakCache.get(effectiveKey) || decodedMap[effectiveKey] || fallbackBars;

  useEffect(() => {
    // Only decode audio for interactive waveforms (miniPreview uses lightweight silhouette unless cached)
    if (!audioUrl || mode === 'miniPreview' || waveformPeakCache.has(effectiveKey)) return;
    const controller = new AbortController();
    decodeWaveformPeaks(audioUrl, barCount, controller.signal)
      .then((peaks) => {
        if (peaks && !controller.signal.aborted) {
          waveformPeakCache.set(effectiveKey, peaks);
          setDecodedMap((prev) => ({ ...prev, [effectiveKey]: peaks }));
        }
      })
      .catch(() => {
        // Fallback silhouette remains cleanly displayed
      });
    return () => controller.abort();
  }, [audioUrl, effectiveKey, barCount, mode]);

  const progressRatio = duration > 0 ? Math.max(0, Math.min(1, currentTime / duration)) : 0;
  const remainingSec = Math.max(0, (duration || 0) - (currentTime || 0));

  const computeRatio = (clientX) => {
    if (!wrapRef.current) return 0;
    const rect = wrapRef.current.getBoundingClientRect();
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  };

  const handlePointerDown = (e) => {
    if (!isInteractive || !duration) return;
    if (e.target.closest('.waveform-pin-dot')) return;
    e.preventDefault();
    isDraggingRef.current = true;
    const ratio = computeRatio(e.clientX);
    onSeek(ratio * duration);

    const onMove = (moveEvt) => {
      const r = computeRatio(moveEvt.clientX);
      setHoverRatio(r);
      onSeek(r * duration);
    };

    const onUp = () => {
      isDraggingRef.current = false;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const handlePointerMove = (e) => {
    if (!isInteractive || !duration) return;
    setHoverRatio(computeRatio(e.clientX));
  };

  const handlePointerLeave = () => {
    if (!isDraggingRef.current) setHoverRatio(null);
  };

  const waveformCore = (
    <div
      ref={wrapRef}
      className={`waveform-scrubber is-${mode} ${isInteractive && duration > 0 ? 'is-interactive' : ''} ${isActiveTrack ? 'is-active-track' : ''}`}
      style={{ height: `${height}px` }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      role={isInteractive ? 'slider' : undefined}
      aria-label={isInteractive ? 'Ses Dalga Formu' : undefined}
      aria-valuemin={isInteractive ? 0 : undefined}
      aria-valuemax={isInteractive ? Math.round(duration || 0) : undefined}
      aria-valuenow={isInteractive ? Math.round(currentTime || 0) : undefined}
    >
      {/* Center 1px horizon axis for split-mirror reflection */}
      <div className="waveform-horizon-line" />

      <div className="waveform-bars-grid">
        {bars.map((amp, idx) => {
          const barPos = (idx + 0.5) / bars.length;
          const isPlayed = mode === 'miniPreview' ? isActiveTrack && barPos <= progressRatio : barPos <= progressRatio;
          const isHoverAhead =
            isInteractive &&
            hoverRatio !== null &&
            ((barPos > progressRatio && barPos <= hoverRatio) ||
              (barPos < progressRatio && barPos >= hoverRatio));

          const topPct = Math.round(amp * 100);
          const bottomPct = Math.max(12, Math.round(amp * 46));

          return (
            <span
              key={idx}
              className={`waveform-bar-col ${isPlayed ? 'is-played' : ''} ${isHoverAhead ? 'is-preview' : ''}`}
            >
              <span className="waveform-bar-top" style={{ height: `${topPct}%` }} />
              <span className="waveform-bar-reflect" style={{ height: `${bottomPct}%` }} />
            </span>
          );
        })}
      </div>

      {/* Playhead laser hairline */}
      {mode !== 'miniPreview' && duration > 0 && (
        <div
          className="waveform-playhead"
          style={{ left: `${progressRatio * 100}%` }}
        />
      )}

      {/* Hover laser + timestamp readout */}
      {isInteractive && hoverRatio !== null && duration > 0 && (
        <div
          className="waveform-hover-cursor"
          style={{ left: `${hoverRatio * 100}%` }}
        >
          <span className="waveform-hover-time">{fmtWaveTime(hoverRatio * duration)}</span>
        </div>
      )}

      {/* Timestamped Studio Note Pins */}
      {mode === 'oscilloscope' && duration > 0 && notes.length > 0 && (
        <div className="waveform-pins-layer">
          {notes.map((note) => {
            const pct = Math.max(0, Math.min(100, (note.timestamp / duration) * 100));
            const isOpen = activeNoteId === note._id;
            return (
              <button
                key={note._id || `${note.timestamp}-${note.text}`}
                type="button"
                className={`waveform-pin-dot ${isOpen ? 'is-open' : ''}`}
                style={{ left: `${pct}%` }}
                onMouseEnter={() => setActiveNoteId(note._id)}
                onMouseLeave={() => setActiveNoteId(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  if (onNoteClick) onNoteClick(note);
                  else if (onSeek) onSeek(note.timestamp);
                }}
                title={`${fmtWaveTime(note.timestamp)} — ${note.text}`}
              >
                {isOpen && (
                  <span className="waveform-pin-tooltip">
                    <span className="waveform-pin-time">{fmtWaveTime(note.timestamp)}</span>
                    <span className="waveform-pin-text">{note.text}</span>
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );

  if (mode !== 'oscilloscope') {
    return waveformCore;
  }

  // Oscilloscope Tape-Window Hardware Module (Fullscreen Player)
  return (
    <div className="oscilloscope-module">
      {/* Top Analog Scale Ruler */}
      <div className="oscilloscope-ruler">
        <span>00</span>
        <span className="oscilloscope-tick" />
        <span>25</span>
        <span className="oscilloscope-tick" />
        <span>50</span>
        <span className="oscilloscope-tick" />
        <span>75</span>
        <span className="oscilloscope-tick" />
        <span>100%</span>
      </div>

      {/* Main Split-Mirror Waveform Window */}
      <div className="oscilloscope-viewport">{waveformCore}</div>

      {/* Bottom Integrated Telemetry Rail */}
      <div className="oscilloscope-telemetry">
        <div className="oscilloscope-tel-cell">
          <span className="oscilloscope-tel-label">GEÇEN</span>
          <span className="oscilloscope-tel-val is-primary">{fmtWaveTime(currentTime)}</span>
        </div>
        <div className="oscilloscope-tel-cell is-center">
          <span className="oscilloscope-tel-label">KALAN</span>
          <span className="oscilloscope-tel-val">-{fmtWaveTime(remainingSec)}</span>
        </div>
        <div className="oscilloscope-tel-cell is-right">
          <span className="oscilloscope-tel-label">TOPLAM</span>
          <span className="oscilloscope-tel-val">{fmtWaveTime(duration)}</span>
        </div>
      </div>
    </div>
  );
};

export default WaveformScrubber;
