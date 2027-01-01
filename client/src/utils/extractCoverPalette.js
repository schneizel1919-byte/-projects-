// ==========================================================================
// ADAPTIVE COVER PALETTE EXTRACTOR (Offscreen Canvas — Cached per URL)
// Extracts dominant deep darkroom tone, mid atmosphere glow, and signature
// highlight accent directly from the album cover pixels.
// ==========================================================================

const paletteCache = new Map();

function rgbToHsl(r, g, b) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
  }
  return [h * 360, s * 100, l * 100];
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export const DEFAULT_CINEMA_PALETTE = {
  roomDark: 'hsl(240, 8%, 11%)',
  glowDark: 'hsl(240, 10%, 24%)',
  roomLight: 'hsl(40, 18%, 92%)',
  glowLight: 'hsl(40, 16%, 82%)',
  accent: null,
};

export async function extractCoverPalette(imageUrl) {
  if (!imageUrl) return DEFAULT_CINEMA_PALETTE;
  if (paletteCache.has(imageUrl)) return paletteCache.get(imageUrl);

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';

    img.onload = () => {
      try {
        const size = 40;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          resolve(DEFAULT_CINEMA_PALETTE);
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);

        let sumR = 0;
        let sumG = 0;
        let sumB = 0;
        let count = 0;

        let bestAccent = null;
        let bestAccentScore = 0;

        for (let i = 0; i < data.length; i += 4) {
          const a = data[i + 3];
          if (a < 180) continue;
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          sumR += r;
          sumG += g;
          sumB += b;
          count++;

          const [h, s, l] = rgbToHsl(r, g, b);
          // Favor vivid signature spot colors (like the orange corner on Madvillainy!)
          if (s > 36 && l > 22 && l < 76) {
            const score = s * (1 - Math.abs(l - 52) / 55);
            if (score > bestAccentScore) {
              bestAccentScore = score;
              bestAccent = [h, clamp(s, 55, 86), clamp(l, 48, 60)];
            }
          }
        }

        if (count === 0) {
          resolve(DEFAULT_CINEMA_PALETTE);
          return;
        }

        const avgR = sumR / count;
        const avgG = sumG / count;
        const avgB = sumB / count;
        const [avgH, avgS] = rgbToHsl(avgR, avgG, avgB);

        // Build refined darkroom & gallery-paper atmosphere tones
        const roomH = Math.round(bestAccent && avgS < 12 ? bestAccent[0] : avgH);
        const roomSatDark = Math.round(clamp(avgS * 0.45, 6, 28));
        const glowSatDark = Math.round(clamp(avgS * 0.65, 10, 42));

        const result = {
          roomDark: `hsl(${roomH}, ${roomSatDark}%, 12%)`,
          glowDark: `hsl(${roomH}, ${glowSatDark}%, 26%)`,
          roomLight: `hsl(${roomH}, ${Math.round(clamp(avgS * 0.28, 6, 20))}%, 92%)`,
          glowLight: `hsl(${roomH}, ${Math.round(clamp(avgS * 0.45, 10, 32))}%, 80%)`,
          accent: bestAccent
            ? `hsl(${Math.round(bestAccent[0])}, ${Math.round(bestAccent[1])}%, ${Math.round(bestAccent[2])}%)`
            : null,
        };

        paletteCache.set(imageUrl, result);
        resolve(result);
      } catch {
        resolve(DEFAULT_CINEMA_PALETTE);
      }
    };

    img.onerror = () => resolve(DEFAULT_CINEMA_PALETTE);
    img.src = imageUrl;
  });
}
