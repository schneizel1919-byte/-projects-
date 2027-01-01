// ==========================================================================
// TACTILE HARDWARE SOUND SYNTHESIZER (Web Audio API — Zero External Assets)
// Synthesizes authentic iPod Click Wheel ticks, Walkman mechanical clacks,
// Discman lid clicks, and MiniDisc micro-switches.
// ==========================================================================

let sfxCtx = null;

function getSfxCtx() {
  if (typeof window === 'undefined') return null;
  if (!sfxCtx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) sfxCtx = new AudioCtx();
  }
  if (sfxCtx && sfxCtx.state === 'suspended') {
    sfxCtx.resume().catch(() => {});
  }
  return sfxCtx;
}

/** Crisp 4ms piezo click-wheel tick (iPod Classic) */
export function playWheelTick() {
  const ctx = getSfxCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(2400, now);
  osc.frequency.exponentialRampToValueAtTime(620, now + 0.009);
  gain.gain.setValueAtTime(0.08, now);
  gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.011);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.012);
}

/** Tactile micro-switch snap (iPod center button / MiniDisc / Discman keys) */
export function playMicroClick() {
  const ctx = getSfxCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'square';
  osc.frequency.setValueAtTime(1450, now);
  osc.frequency.exponentialRampToValueAtTime(320, now + 0.014);
  gain.gain.setValueAtTime(0.055, now);
  gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.016);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.018);
}

/** Heavy mechanical cassette transport latch ("KLAK!" — Walkman keys / Eject) */
export function playMechanicalClack(heavy = false) {
  const ctx = getSfxCtx();
  if (!ctx) return;
  const now = ctx.currentTime;

  // Low chassis thud
  const bodyOsc = ctx.createOscillator();
  const bodyGain = ctx.createGain();
  bodyOsc.type = 'sine';
  bodyOsc.frequency.setValueAtTime(heavy ? 185 : 240, now);
  bodyOsc.frequency.exponentialRampToValueAtTime(52, now + (heavy ? 0.065 : 0.04));
  bodyGain.gain.setValueAtTime(heavy ? 0.16 : 0.11, now);
  bodyGain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.07 : 0.045));
  bodyOsc.connect(bodyGain);
  bodyGain.connect(ctx.destination);
  bodyOsc.start(now);
  bodyOsc.stop(now + (heavy ? 0.075 : 0.05));

  // Crisp metallic latch transient
  const latchOsc = ctx.createOscillator();
  const latchGain = ctx.createGain();
  latchOsc.type = 'sawtooth';
  latchOsc.frequency.setValueAtTime(1850, now + 0.008);
  latchOsc.frequency.exponentialRampToValueAtTime(420, now + 0.028);
  latchGain.gain.setValueAtTime(0.045, now + 0.008);
  latchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
  latchOsc.connect(latchGain);
  latchGain.connect(ctx.destination);
  latchOsc.start(now + 0.008);
  latchOsc.stop(now + 0.035);
}
