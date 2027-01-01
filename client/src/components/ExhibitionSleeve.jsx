import { useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { formatUrl } from '../utils/formatUrl';
import { CAMERA_EASE, EXIT_EASE } from '../motion/motionConfig';

const SEGMENT_COUNT = 28;

/**
 * Monolithic Exhibition Sleeve + Live Audio-Reactive Stereo L/R VU Meter
 * Replaces the toy spinning vinyl with a razor-sharp 0px museum archival plate.
 */
export function ExhibitionSleeve({
  coverUrl,
  title = '',
  artist = '',
  trackNumber = 1,
  isPlaying = false,
  isZoomed = false,
  trackKey = 0,
  direction = null,
  getFrequencyData,
  onZoomToggle = () => {},
}) {
  const leftBarRefs = useRef([]);
  const rightBarRefs = useRef([]);
  const dbReadoutRef = useRef(null);
  const peakRef = useRef({ l: 0, r: 0, holdL: 0, holdR: 0 });

  useEffect(() => {
    let rafId = 0;

    const updateMeters = () => {
      let targetL = 0;
      let targetR = 0;

      if (isPlaying && typeof getFrequencyData === 'function') {
        const freq = getFrequencyData();
        if (freq && freq.length > 0) {
          // Derive expressive left (low-mid weight) & right (mid-high weight) stereo energy
          const lowEnd = Math.max(4, Math.floor(freq.length * 0.22));
          const midEnd = Math.max(lowEnd + 4, Math.floor(freq.length * 0.65));
          let sumLow = 0;
          let sumMid = 0;
          for (let i = 0; i < lowEnd; i++) sumLow += freq[i];
          for (let i = lowEnd; i < midEnd; i++) sumMid += freq[i];
          const avgLow = sumLow / (lowEnd * 255);
          const avgMid = sumMid / ((midEnd - lowEnd) * 255);
          targetL = Math.min(1, Math.pow(avgLow * 0.72 + avgMid * 0.48, 0.82));
          targetR = Math.min(1, Math.pow(avgLow * 0.56 + avgMid * 0.64, 0.82));
        }
      }

      const p = peakRef.current;
      // Fast analog attack, smooth gravity decay
      p.l = targetL > p.l ? p.l + (targetL - p.l) * 0.42 : p.l * 0.86;
      p.r = targetR > p.r ? p.r + (targetR - p.r) * 0.42 : p.r * 0.86;
      if (p.l < 0.005) p.l = 0;
      if (p.r < 0.005) p.r = 0;

      p.holdL = p.l >= p.holdL ? p.l : Math.max(0, p.holdL - 0.008);
      p.holdR = p.r >= p.holdR ? p.r : Math.max(0, p.holdR - 0.008);

      const litL = Math.round(p.l * SEGMENT_COUNT);
      const litR = Math.round(p.r * SEGMENT_COUNT);
      const holdIdxL = p.holdL > 0.04 ? Math.min(SEGMENT_COUNT - 1, Math.floor(p.holdL * SEGMENT_COUNT)) : -1;
      const holdIdxR = p.holdR > 0.04 ? Math.min(SEGMENT_COUNT - 1, Math.floor(p.holdR * SEGMENT_COUNT)) : -1;

      for (let i = 0; i < SEGMENT_COUNT; i++) {
        const elL = leftBarRefs.current[i];
        if (elL) {
          const isHot = i >= SEGMENT_COUNT - 5;
          const on = i < litL;
          const isHold = i === holdIdxL;
          elL.dataset.state = on ? (isHot ? 'hot' : 'on') : isHold ? 'hold' : 'off';
        }
        const elR = rightBarRefs.current[i];
        if (elR) {
          const isHot = i >= SEGMENT_COUNT - 5;
          const on = i < litR;
          const isHold = i === holdIdxR;
          elR.dataset.state = on ? (isHot ? 'hot' : 'on') : isHold ? 'hold' : 'off';
        }
      }

      if (dbReadoutRef.current) {
        const avg = (p.l + p.r) * 0.5;
        if (avg < 0.01) {
          dbReadoutRef.current.textContent = '-∞ dB';
        } else {
          const db = Math.max(-48, Math.min(0, Math.round(20 * Math.log10(avg))));
          dbReadoutRef.current.textContent = `${db === 0 ? ' 0' : db} dB`;
        }
      }

      rafId = requestAnimationFrame(updateMeters);
    };

    rafId = requestAnimationFrame(updateMeters);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, getFrequencyData]);

  const resolvedCover = coverUrl ? formatUrl(coverUrl) : null;
  const plateCode = String(Math.max(1, trackNumber)).padStart(2, '0');
  const monogram = (title || artist || 'P').trim().charAt(0).toUpperCase();

  return (
    <div
      className={`exhibition-sleeve-stage ${isZoomed ? 'is-zoomed' : ''}`}
      onClick={(e) => {
        e.stopPropagation();
        onZoomToggle();
      }}
      title={isZoomed ? 'Normal boyuta dön' : 'Kapağa odaklan'}
    >
      {/* 4 Outer Archival Registration Crop Marks */}
      <span className="sleeve-crop-mark is-tl" aria-hidden="true" />
      <span className="sleeve-crop-mark is-tr" aria-hidden="true" />
      <span className="sleeve-crop-mark is-bl" aria-hidden="true" />
      <span className="sleeve-crop-mark is-br" aria-hidden="true" />

      <div className="exhibition-sleeve-chassis">
        {/* Top Archival Plate Bar */}
        <div className="sleeve-plate-header">
          <div className="sleeve-plate-left">
            <span className="sleeve-plate-code">PLATE // {plateCode}</span>
            <span className="sleeve-plate-sep">·</span>
            <span className="sleeve-plate-sub">ARCHIVE EDITION</span>
          </div>
          <div className={`sleeve-plate-status ${isPlaying ? 'is-active' : ''}`}>
            <span className="sleeve-status-square" />
            <span>{isPlaying ? 'ACTIVE' : 'STANDBY'}</span>
          </div>
        </div>

        {/* Full-Fidelity 1:1 Gallery Artwork Frame */}
        <div className="sleeve-art-frame">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`sleeve-art-${trackKey}-${resolvedCover || 'none'}`}
              className="sleeve-art-motion"
              initial={{ opacity: 0, x: direction === 'prev' ? -18 : 18, scale: 1.015 }}
              animate={{ opacity: 1, x: 0, scale: 1, transition: { duration: 0.24, ease: CAMERA_EASE } }}
              exit={{ opacity: 0, x: direction === 'prev' ? 14 : -14, transition: { duration: 0.14, ease: EXIT_EASE } }}
            >
              {resolvedCover ? (
                <img
                  src={resolvedCover}
                  alt={`${title} — ${artist}`}
                  className="sleeve-art-img"
                  draggable={false}
                />
              ) : (
                <div className="sleeve-art-placeholder">
                  <span className="sleeve-art-monogram">{monogram}</span>
                  <span className="sleeve-art-empty-tag">[NO ARTWORK]</span>
                </div>
              )}
            </motion.div>
          </AnimatePresence>

          {/* Subtle registration corner index inside frame */}
          <span className="sleeve-frame-index">{plateCode}</span>
        </div>

        {/* Live Web Audio Stereo L/R VU Meter Module */}
        <div className="sleeve-vu-module">
          <div className="sleeve-vu-meters">
            <div className="sleeve-vu-row">
              <span className="sleeve-vu-ch">L</span>
              <div className="sleeve-vu-segments">
                {Array.from({ length: SEGMENT_COUNT }).map((_, i) => (
                  <span
                    key={`l-${i}`}
                    ref={(el) => {
                      leftBarRefs.current[i] = el;
                    }}
                    className="sleeve-vu-seg"
                    data-state="off"
                  />
                ))}
              </div>
            </div>

            <div className="sleeve-vu-row">
              <span className="sleeve-vu-ch">R</span>
              <div className="sleeve-vu-segments">
                {Array.from({ length: SEGMENT_COUNT }).map((_, i) => (
                  <span
                    key={`r-${i}`}
                    ref={(el) => {
                      rightBarRefs.current[i] = el;
                    }}
                    className="sleeve-vu-seg"
                    data-state="off"
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="sleeve-vu-readout-col">
            <span className="sleeve-vu-label">VU</span>
            <span ref={dbReadoutRef} className="sleeve-vu-db">-∞ dB</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default ExhibitionSleeve;
