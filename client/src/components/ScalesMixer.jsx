import { useId, useRef, useEffect } from 'react';

const COLS = 10;
const ROWS = 10;
const BAND_RANGES = [
  [0, 1], [1, 3], [3, 6], [6, 10], [10, 16],
  [16, 24], [24, 36], [36, 52], [52, 74], [74, 100],
];

const sineOut = (x) => Math.sin((x * Math.PI) / 2);
const sineIn = (x) => 1 - Math.cos((x * Math.PI) / 2);
const sineInOut = (x) => -(Math.cos(Math.PI * x) - 1) / 2;
const lerp = (a, b, t) => a + (b - a) * t;

const PART_A_DUR = 1.5;
const PART_A_TO = 11;
const PART_A_STEP = 3 / (COLS - 1);
const PART_B_DUR = 1;
const SCALE_FROM = 0.133;
const SCALE_TO = 0.8;

function partAColumnY(time, col) {
  const local = time - col * PART_A_STEP;
  const period = PART_A_DUR * 2;
  const cyc = ((local % period) + period) % period;
  if (cyc < PART_A_DUR) return PART_A_TO * sineInOut(cyc / PART_A_DUR);
  return PART_A_TO * sineInOut(1 - (cyc - PART_A_DUR) / PART_A_DUR);
}

function partBCircle(time, col, row) {
  const frac = row / ROWS;
  const yFrom = lerp(77, -77, frac);
  const yTo = lerp(col, -col, frac);
  const local = time - col / COLS;
  const period = PART_B_DUR * 2;
  const cyc = ((local % period) + period) % period;
  let e;
  if (cyc < PART_B_DUR) e = sineOut(cyc / PART_B_DUR);
  else e = sineIn(1 - (cyc - PART_B_DUR) / PART_B_DUR);
  return [lerp(yFrom, yTo, e), lerp(SCALE_FROM, SCALE_TO, e)];
}

export function ScalesMixer({ isPlaying, getFrequencyData }) {
  const maskId = useId().replace(/:/g, '_');
  const colRefs = useRef([]);
  const circleRefs = useRef(Array.from({ length: COLS }, () => []));
  const tRef = useRef(50);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();

    const loop = (now) => {
      const dt = now - last;
      last = now;

      if (isPlaying) {
        tRef.current += dt / 1000;
      }
      const time = tRef.current;
      const freqData = getFrequencyData ? getFrequencyData() : null;

      for (let c = 0; c < COLS; c++) {
        let energy = 1.0;
        if (freqData && freqData.length > 0) {
          const [binStart, binEnd] = BAND_RANGES[c];
          let sum = 0;
          for (let b = binStart; b < binEnd; b++) {
            sum += freqData[b] || 0;
          }
          energy = Math.sqrt(sum / (binEnd - binStart) / 255);
        }

        const bobGain = freqData ? 0.35 + energy * 1.2 : 1;
        const scaleGain = freqData ? 0.4 + energy * 1.4 : 1;
        const colEl = colRefs.current[c];

        if (colEl) {
          const ay = partAColumnY(time, c) * bobGain;
          colEl.style.transform = `translate(${c * 10}px, ${ay}px)`;
        }

        for (let r = 0; r < ROWS; r++) {
          const circle = circleRefs.current[c]?.[r];
          if (!circle) continue;
          const [ty, s] = partBCircle(time, c, r);
          circle.style.transform = `translateY(${ty}px) scale(${s * scaleGain})`;
        }
      }

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, getFrequencyData]);

  return (
    <div className="scales-mixer-container" style={{ width: '100px', height: '110px' }}>
      <svg className="scales-svg" viewBox="0 0 98 108" aria-hidden="true" style={{ width: '100%', height: '100%', overflow: 'visible' }}>
        <mask id={maskId}>
          <rect width="10" height="10" fill="#fff" />
        </mask>
        {Array.from({ length: COLS }, (_, c) => (
          <g
            key={c}
            ref={(el) => {
              colRefs.current[c] = el;
            }}
            style={{ transform: `translate(${c * 10}px, 0px)` }}
          >
            {Array.from({ length: ROWS }, (_, r) => (
              <g
                key={r}
                mask={`url(#${maskId})`}
                transform={`translate(0 ${r * 10})`}
              >
                <circle
                  ref={(el) => {
                    if (!circleRefs.current[c]) circleRefs.current[c] = [];
                    circleRefs.current[c][r] = el;
                  }}
                  cx="5"
                  cy="5"
                  r="5"
                  fill="currentColor"
                  style={{
                    transformBox: 'fill-box',
                    transformOrigin: 'center',
                    transition: 'transform 0.05s ease-out'
                  }}
                />
              </g>
            ))}
          </g>
        ))}
      </svg>
    </div>
  );
}

export default ScalesMixer;
