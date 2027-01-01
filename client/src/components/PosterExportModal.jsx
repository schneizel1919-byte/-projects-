import { useState, useEffect, useRef } from 'react';
import Modal from './Modal';
import { formatUrl } from '../utils/formatUrl';
import toast from 'react-hot-toast';

const FORMATS = [
  { id: 'story', label: 'STORY (9:16)', width: 1080, height: 1920 },
  { id: 'card', label: 'ARŞİV KARTI (4:5)', width: 1080, height: 1350 },
];

const PALETTES = {
  obsidian: {
    label: 'OBSIDIAN (KOYU)',
    bg: '#0b0b0e',
    surface: '#131318',
    text: '#f5f5f7',
    muted: '#9b9ba6',
    dim: '#5e5e68',
    border: '#27272e',
    accent: '#d63b30',
  },
  bone: {
    label: 'BONE PAPER (AÇIK)',
    bg: '#f3f1ec',
    surface: '#eae7e0',
    text: '#0c0c0f',
    muted: '#4d4c52',
    dim: '#85838a',
    border: '#cbc7be',
    accent: '#b82d23',
  },
};

function loadCorsImage(url) {
  return new Promise((resolve) => {
    if (!url) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function drawTruncatedText(ctx, text, x, y, maxWidth) {
  let out = String(text || '');
  if (ctx.measureText(out).width <= maxWidth) {
    ctx.fillText(out, x, y);
    return;
  }
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  ctx.fillText(`${out}…`, x, y);
}

/**
 * Archival Exhibition Poster & Instagram Story PNG Generator
 * Supports both Project Releases and Artist Profiles with Obsidian & Bone Paper finishes.
 */
const PosterExportModal = ({
  isOpen,
  onClose,
  mode = 'project', // 'project' | 'profile'
  title = '',
  subtitle = '',
  kicker = '',
  coverImageUrl = '',
  items = [], // Array<{ code: string, label: string, right?: string }>
  footerMeta = '',
}) => {
  const [formatId, setFormatId] = useState('story');
  const [paletteId, setPaletteId] = useState('obsidian');
  const [rendering, setRendering] = useState(false);
  const canvasRef = useRef(null);

  const fmt = FORMATS.find((f) => f.id === formatId) || FORMATS[0];
  const pal = PALETTES[paletteId] || PALETTES.obsidian;

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    const renderPoster = async () => {
      setRendering(true);
      await document.fonts?.ready?.catch(() => {});
      const canvas = canvasRef.current;
      if (!canvas || cancelled) return;

      const W = fmt.width;
      const H = fmt.height;
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');

      // 1. Background + Subtle Gallery Architectural Frame
      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, W, H);

      const pad = 72;
      ctx.strokeStyle = pal.border;
      ctx.lineWidth = 2;
      ctx.strokeRect(pad - 24, pad - 24, W - (pad - 24) * 2, H - (pad - 24) * 2);

      // 2. Top Archival Masthead
      ctx.fillStyle = pal.text;
      ctx.font = '600 34px "Oswald", sans-serif';
      ctx.fillText('[PROJECTS]', pad, pad + 32);

      ctx.fillStyle = pal.accent;
      ctx.font = '600 20px "IBM Plex Mono", monospace';
      const rightStamp = kicker || (mode === 'profile' ? 'ARTIST MONOGRAPH' : 'ARCHIVAL EDITION');
      const stampW = ctx.measureText(rightStamp).width;
      ctx.fillText(rightStamp, W - pad - stampW, pad + 26);

      ctx.strokeStyle = pal.border;
      ctx.beginPath();
      ctx.moveTo(pad, pad + 56);
      ctx.lineTo(W - pad, pad + 56);
      ctx.stroke();

      // 3. Large Square Artwork
      const artSize = formatId === 'story' ? 760 : 540;
      const artX = (W - artSize) / 2;
      const artY = pad + (formatId === 'story' ? 105 : 82);

      ctx.fillStyle = pal.surface;
      ctx.fillRect(artX, artY, artSize, artSize);

      const img = await loadCorsImage(coverImageUrl ? formatUrl(coverImageUrl) : '');
      if (cancelled) return;

      if (img) {
        const scale = Math.max(artSize / img.width, artSize / img.height);
        const sw = artSize / scale;
        const sh = artSize / scale;
        const sx = (img.width - sw) / 2;
        const sy = (img.height - sh) / 2;
        ctx.drawImage(img, sx, sy, sw, sh, artX, artY, artSize, artSize);
      } else {
        ctx.fillStyle = pal.dim;
        ctx.font = '500 24px "IBM Plex Mono", monospace';
        const emptyLbl = '[NO COVER ART]';
        ctx.fillText(emptyLbl, artX + (artSize - ctx.measureText(emptyLbl).width) / 2, artY + artSize / 2);
      }

      ctx.strokeStyle = pal.border;
      ctx.lineWidth = 2;
      ctx.strokeRect(artX, artY, artSize, artSize);

      // Accent registration notch top-left of artwork
      ctx.fillStyle = pal.accent;
      ctx.fillRect(artX, artY, 18, 18);

      // 4. Title & Subtitle Block
      let cursorY = artY + artSize + (formatId === 'story' ? 88 : 68);
      ctx.fillStyle = pal.accent;
      ctx.font = '600 20px "IBM Plex Mono", monospace';
      drawTruncatedText(ctx, (subtitle || 'PRIVATE SOUND ARCHIVE').toUpperCase(), pad, cursorY, W - pad * 2);

      cursorY += 74;
      ctx.fillStyle = pal.text;
      ctx.font = '700 72px "Oswald", sans-serif';
      drawTruncatedText(ctx, (title || 'UNTITLED').toUpperCase(), pad, cursorY, W - pad * 2);

      cursorY += 32;
      ctx.strokeStyle = pal.border;
      ctx.beginPath();
      ctx.moveTo(pad, cursorY);
      ctx.lineTo(W - pad, cursorY);
      ctx.stroke();

      // 5. Tracklist / Discography Index Ledger
      const maxRows = formatId === 'story' ? 9 : 6;
      const visibleItems = items.slice(0, maxRows);
      cursorY += 46;

      for (let i = 0; i < visibleItems.length; i++) {
        const it = visibleItems[i];
        ctx.fillStyle = pal.accent;
        ctx.font = '600 20px "IBM Plex Mono", monospace';
        ctx.fillText(it.code || String(i + 1).padStart(2, '0'), pad, cursorY);

        ctx.fillStyle = pal.text;
        ctx.font = '500 24px "Space Grotesk", sans-serif';
        drawTruncatedText(ctx, (it.label || '').toUpperCase(), pad + 72, cursorY, W - pad * 2 - 220);

        if (it.right) {
          ctx.fillStyle = pal.muted;
          ctx.font = '500 18px "IBM Plex Mono", monospace';
          const rw = ctx.measureText(it.right).width;
          ctx.fillText(it.right, W - pad - rw, cursorY);
        }

        cursorY += 20;
        ctx.strokeStyle = pal.border;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(pad, cursorY);
        ctx.lineTo(W - pad, cursorY);
        ctx.stroke();
        cursorY += 38;
      }

      if (items.length > maxRows) {
        ctx.fillStyle = pal.dim;
        ctx.font = '500 18px "IBM Plex Mono", monospace';
        ctx.fillText(`+ ${items.length - maxRows} DAHA FAZLA KAYIT`, pad, cursorY);
      }

      // 6. Bottom Colophon
      const footY = H - pad - 12;
      ctx.strokeStyle = pal.border;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(pad, footY - 40);
      ctx.lineTo(W - pad, footY - 40);
      ctx.stroke();

      ctx.fillStyle = pal.muted;
      ctx.font = '500 18px "IBM Plex Mono", monospace';
      ctx.fillText('[PROJECTS] // PRIVATE SOUND VAULT', pad, footY);

      const metaRight = footerMeta || String(new Date().getFullYear());
      const mw = ctx.measureText(metaRight).width;
      ctx.fillText(metaRight, W - pad - mw, footY);

      if (!cancelled) setRendering(false);
    };

    renderPoster();
    return () => {
      cancelled = true;
    };
  }, [isOpen, fmt, pal, formatId, mode, title, subtitle, kicker, coverImageUrl, items, footerMeta]);

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      const safeName = (title || 'projects-poster').toLowerCase().replace(/[^a-z0-9]+/g, '-');
      link.download = `projects-${safeName}-${formatId}-${paletteId}.png`;
      link.href = dataUrl;
      link.click();
      toast.success('Yüksek çözünürlüklü PNG poster indirildi.');
    } catch {
      toast.error('Poster dışa aktarılamadı.');
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="ARŞİV POSTER & KATALOG KARTI" maxWidth="620px">
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
          <div style={{ display: 'flex', border: '1px solid var(--gray-border)' }}>
            {FORMATS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFormatId(f.id)}
                style={{
                  flex: 1,
                  padding: '9px 6px',
                  border: 'none',
                  background: formatId === f.id ? 'var(--invert-bg)' : 'transparent',
                  color: formatId === f.id ? 'var(--invert-text)' : 'var(--text-muted)',
                  fontFamily: 'var(--font-mono)',
                  fontSize: '9px',
                  fontWeight: 600,
                  letterSpacing: '0.12em',
                  cursor: 'pointer',
                }}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', border: '1px solid var(--gray-border)' }}>
            {Object.entries(PALETTES).map(([id, p]) => (
              <button
                key={id}
                type="button"
                onClick={() => setPaletteId(id)}
                style={{
                  flex: 1,
                  padding: '9px 6px',
                  border: 'none',
                  background: paletteId === id ? 'var(--accent-color)' : 'transparent',
                  color: paletteId === id ? 'var(--accent-contrast)' : 'var(--text-muted)',
                  fontFamily: 'var(--font-mono)',
                  fontSize: '9px',
                  fontWeight: 600,
                  letterSpacing: '0.12em',
                  cursor: 'pointer',
                }}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'center',
            padding: '16px',
            background: 'var(--bg-color)',
            border: '1px solid var(--gray-border)',
          }}
        >
          <canvas
            ref={canvasRef}
            style={{
              maxHeight: '420px',
              width: 'auto',
              maxWidth: '100%',
              display: 'block',
              border: '1px solid var(--gray-border-strong)',
            }}
          />
        </div>

        <button
          type="button"
          className="btn-primary"
          style={{ width: '100%' }}
          onClick={handleDownload}
          disabled={rendering}
        >
          {rendering ? 'HAZIRLANIYOR...' : `PNG İNDİR (${fmt.width} × ${fmt.height})`}
        </button>
      </div>
    </Modal>
  );
};

export default PosterExportModal;
