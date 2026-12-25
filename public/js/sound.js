/**
 * Zero-Asset Web Audio Toy Sound Effects for Possum Print
 *
 * Lazy-initializes a shared AudioContext on first playback and stays completely
 * silent when muted or unsupported. Fires subtle Capacitor Haptics on native builds
 * (safe no-op on web).
 */

import { hapticImpact, hapticNotify } from './native/platform.js';

let soundEnabled = true;
let audioCtx = null;

function getAudioContext() {
  if (!soundEnabled) return null;
  if (typeof window === 'undefined') return null;

  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;

  if (!audioCtx) {
    try {
      audioCtx = new AudioCtx();
    } catch {
      return null;
    }
  }

  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }

  return audioCtx;
}

function playTone({
  type = 'sine',
  startFreq = 440,
  endFreq = startFreq,
  duration = 0.08,
  delay = 0,
  gain = 0.12,
}) {
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    if (endFreq !== startFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.linearRampToValueAtTime(gain, now + Math.min(0.012, duration * 0.25));
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(amp);
    amp.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.01);
  } catch {
    // Ignore audio errors cleanly
  }
}

export function setSoundEnabled(enabled) {
  soundEnabled = Boolean(enabled);
}

export function isSoundEnabled() {
  return soundEnabled;
}

/**
 * Playful soft bubble pop (buttons, color/size picks).
 */
export function playPop() {
  playTone({
    type: 'sine',
    startFreq: 340,
    endFreq: 640,
    duration: 0.065,
    gain: 0.11,
  });
}

/**
 * Chunky rubber-stamp thump + tiny sparkle (placing stickers/stamps).
 */
export function playStamp() {
  hapticImpact('LIGHT');
  playTone({
    type: 'triangle',
    startFreq: 250,
    endFreq: 110,
    duration: 0.075,
    gain: 0.14,
  });
  playTone({
    type: 'sine',
    startFreq: 780,
    endFreq: 1040,
    duration: 0.055,
    delay: 0.035,
    gain: 0.07,
  });
}

/**
 * Gentle descending two-note boop (undo/clear).
 */
export function playUndo() {
  playTone({
    type: 'sine',
    startFreq: 520,
    endFreq: 440,
    duration: 0.06,
    gain: 0.1,
  });
  playTone({
    type: 'sine',
    startFreq: 400,
    endFreq: 310,
    duration: 0.08,
    delay: 0.055,
    gain: 0.09,
  });
}

/**
 * Crisp wooden toy tick (camera countdown 3-2-1 or slider detent).
 */
export function playTick() {
  playTone({
    type: 'triangle',
    startFreq: 960,
    endFreq: 620,
    duration: 0.032,
    gain: 0.09,
  });
}

/**
 * Retro toy camera shutter click (short filtered noise burst + mechanical snap).
 */
export function playShutter() {
  hapticImpact('LIGHT');
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const dur = 0.065;
    const sampleCount = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      channel[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sampleCount * 0.35));
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1800, now);
    filter.Q.setValueAtTime(1.2, now);

    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0.16, now);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    noise.connect(filter);
    filter.connect(amp);
    amp.connect(ctx.destination);
    noise.start(now);

    // Subtle mechanical click follow-through
    playTone({
      type: 'triangle',
      startFreq: 420,
      endFreq: 180,
      duration: 0.04,
      delay: 0.03,
      gain: 0.08,
    });
  } catch {
    // Ignore audio errors cleanly
  }
}

/**
 * Cheerful ascending 3-note chime when printing starts.
 */
export function playPrintStart() {
  const notes = [523.25, 659.25, 783.99]; // C5, E5, G5
  notes.forEach((freq, i) => {
    playTone({
      type: 'triangle',
      startFreq: freq,
      duration: 0.11,
      delay: i * 0.075,
      gain: 0.11,
    });
  });
}

/**
 * Bright celebratory toy chime when a sticker finishes printing.
 */
export function playPrintDone() {
  hapticNotify('SUCCESS');
  const notes = [
    { freq: 523.25, delay: 0, dur: 0.1 },     // C5
    { freq: 659.25, delay: 0.08, dur: 0.1 },  // E5
    { freq: 783.99, delay: 0.16, dur: 0.12 }, // G5
    { freq: 1046.5, delay: 0.25, dur: 0.26 }, // C6
  ];
  for (const n of notes) {
    playTone({
      type: 'triangle',
      startFreq: n.freq,
      duration: n.dur,
      delay: n.delay,
      gain: 0.12,
    });
  }
}

/**
 * Warm two-note chime when parent gate unlocks.
 */
export function playUnlock() {
  playTone({
    type: 'sine',
    startFreq: 587.33, // D5
    duration: 0.09,
    gain: 0.1,
  });
  playTone({
    type: 'sine',
    startFreq: 880, // A5
    duration: 0.16,
    delay: 0.08,
    gain: 0.11,
  });
}

/**
 * Gentle, non-scary low double-bonk for blocked/error states.
 */
export function playError() {
  playTone({
    type: 'sine',
    startFreq: 260,
    endFreq: 210,
    duration: 0.11,
    gain: 0.11,
  });
  playTone({
    type: 'sine',
    startFreq: 210,
    endFreq: 165,
    duration: 0.15,
    delay: 0.11,
    gain: 0.1,
  });
}
