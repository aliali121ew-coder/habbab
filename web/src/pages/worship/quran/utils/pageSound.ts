import type { FlipSoundStyle } from '../store/quranStore';

/**
 * Phone-speaker-tuned acoustic Mushaf paper sound synthesizer (Web Audio API).
 * Uses warm Brownian/pink-filtered friction with dual paper-body formants and steep
 * high-frequency roll-off so it sounds like real smooth coated Mushaf paper (zero static hiss).
 */

let actx: AudioContext | null = null;
let velvetBuf: AudioBuffer | null = null;

function ensureAudio(): boolean {
  if (typeof window === 'undefined') return false;
  if (!actx) {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return false;
    actx = new Ctor();

    // Generate 1.5s of smooth Brownian-pink blended friction (rolls off harsh high frequencies naturally)
    const len = Math.floor(actx.sampleRate * 1.5);
    const buf = actx.createBuffer(1, len, actx.sampleRate);
    const d = buf.getChannelData(0);
    let brown = 0;
    let pink0 = 0;
    let pink1 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      brown = (brown + 0.025 * white) / 1.025;
      pink0 = 0.96 * pink0 + 0.04 * white;
      pink1 = 0.82 * pink1 + 0.18 * white;
      d[i] = brown * 2.4 + pink0 * 0.9 + pink1 * 0.35;
    }
    velvetBuf = buf;
  }
  if (actx.state === 'suspended') {
    void actx.resume().catch(() => undefined);
  }
  return Boolean(actx && velvetBuf);
}

export function warmPageAudio() {
  ensureAudio();
}

export function playPageFlipSound(style: FlipSoundStyle = 'soft', speedMul = 1) {
  if (!ensureAudio() || !actx || !velvetBuf) return;

  try {
    const t0 = actx.currentTime;
    const clampedSpeed = Math.max(0.5, Math.min(1.8, speedMul));

    if (style === 'whisper') {
      // Ultra-gentle quiet night-reading breeze
      const dur = 0.17 / Math.sqrt(clampedSpeed);
      const src = actx.createBufferSource();
      src.buffer = velvetBuf;
      src.playbackRate.value = 0.82 + Math.random() * 0.08;

      const bp = actx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 1.5;
      bp.frequency.setValueAtTime(340, t0);
      bp.frequency.exponentialRampToValueAtTime(640, t0 + dur * 0.45);
      bp.frequency.exponentialRampToValueAtTime(310, t0 + dur);

      const lp = actx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1150;

      const gain = actx.createGain();
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.16, t0 + dur * 0.28);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

      src.connect(bp);
      bp.connect(lp);
      lp.connect(gain);
      gain.connect(actx.destination);
      src.start(t0, Math.random() * 0.8);
      src.stop(t0 + dur + 0.02);
      return;
    }

    if (style === 'crisp') {
      // Classic parchment book leaf: gentle finger lift + smooth turn + soft air cushion
      const dur = 0.25 / Math.sqrt(clampedSpeed);
      const master = actx.createGain();
      master.gain.value = 0.28;
      master.connect(actx.destination);

      const src = actx.createBufferSource();
      src.buffer = velvetBuf;
      src.playbackRate.value = 0.95 + Math.random() * 0.1;

      const bp = actx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 1.35;
      bp.frequency.setValueAtTime(520, t0);
      bp.frequency.exponentialRampToValueAtTime(1280, t0 + dur * 0.36);
      bp.frequency.exponentialRampToValueAtTime(580, t0 + dur);

      const lp = actx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1950;

      const env = actx.createGain();
      env.gain.setValueAtTime(0.0001, t0);
      env.gain.linearRampToValueAtTime(0.85, t0 + dur * 0.18);
      env.gain.exponentialRampToValueAtTime(0.28, t0 + dur * 0.62);
      env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

      src.connect(bp);
      bp.connect(lp);
      lp.connect(env);
      env.connect(master);
      src.start(t0, Math.random() * 0.8);
      src.stop(t0 + dur + 0.02);
      return;
    }

    // Default 'soft': Silky Warm Mushaf Coated Paper (dual body-resonance formants + air cushion)
    const dur = 0.22 / Math.sqrt(clampedSpeed);
    const master = actx.createGain();
    master.gain.value = 0.24;
    master.connect(actx.destination);

    // Steep warm roll-off so phone speakers never hiss
    const lp = actx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1580;
    lp.connect(master);

    // Formant 1: Warm paper body flex
    const src1 = actx.createBufferSource();
    src1.buffer = velvetBuf;
    src1.playbackRate.value = 0.88 + Math.random() * 0.08;

    const f1 = actx.createBiquadFilter();
    f1.type = 'bandpass';
    f1.Q.value = 1.45;
    f1.frequency.setValueAtTime(420, t0);
    f1.frequency.exponentialRampToValueAtTime(790, t0 + dur * 0.42);
    f1.frequency.exponentialRampToValueAtTime(380, t0 + dur);

    const g1 = actx.createGain();
    g1.gain.setValueAtTime(0.0001, t0);
    g1.gain.linearRampToValueAtTime(0.78, t0 + dur * 0.24);
    g1.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

    src1.connect(f1);
    f1.connect(g1);
    g1.connect(lp);
    src1.start(t0, Math.random() * 0.7);
    src1.stop(t0 + dur + 0.02);

    // Formant 2: Silky surface glide
    const src2 = actx.createBufferSource();
    src2.buffer = velvetBuf;
    src2.playbackRate.value = 1.02 + Math.random() * 0.06;

    const f2 = actx.createBiquadFilter();
    f2.type = 'bandpass';
    f2.Q.value = 1.9;
    f2.frequency.setValueAtTime(860, t0 + 0.015);
    f2.frequency.exponentialRampToValueAtTime(1260, t0 + dur * 0.48);
    f2.frequency.exponentialRampToValueAtTime(720, t0 + dur);

    const g2 = actx.createGain();
    g2.gain.setValueAtTime(0.0001, t0);
    g2.gain.linearRampToValueAtTime(0.42, t0 + dur * 0.32);
    g2.gain.exponentialRampToValueAtTime(0.0001, t0 + dur * 0.92);

    src2.connect(f2);
    f2.connect(g2);
    g2.connect(lp);
    src2.start(t0, Math.random() * 0.7);
    src2.stop(t0 + dur + 0.02);
  } catch {
    // Ignore autoplay errors gracefully
  }
}
