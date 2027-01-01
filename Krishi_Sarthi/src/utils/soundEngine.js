const STORAGE_KEY = "kiran_sound_enabled";

let audioCtx = null;
let lastDropTime = 0;
let lastChimeTime = 0;

function readSavedPreference() {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

let enabled = readSavedPreference();

function ensureContext() {
  if (typeof window === "undefined") return null;
  if (!audioCtx) {
    const AudioContextClass =
      window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    try {
      audioCtx = new AudioContextClass();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function isSoundEnabled() {
  return enabled;
}

export function setSoundEnabled(next) {
  enabled = Boolean(next);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, String(enabled));
    } catch {
      // ignore storage errors
    }
  }
  if (enabled) {
    ensureContext();
    playClick();
  }
  return enabled;
}

/**
 * Crisp, soft wooden/glass tap for UI interactions + subtle mobile haptic.
 */
export function playClick() {
  if (!enabled) return;
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(10);
    }
  } catch {
    // ignore unsupported vibration API
  }
  const ctx = ensureContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(520, now);
  osc.frequency.exponentialRampToValueAtTime(190, now + 0.055);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.06, now + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.07);
}

/**
 * Soft filtered sine-sweep ripple sound when the seed crosses the GLSL water surface.
 * Includes a cooldown so scrubbing never spams.
 */
export function playWaterDrop() {
  if (!enabled) return;
  const nowMs = Date.now();
  if (nowMs - lastDropTime < 3500) return;
  lastDropTime = nowMs;

  const ctx = ensureContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  osc.type = "sine";
  osc.frequency.setValueAtTime(290, now);
  osc.frequency.exponentialRampToValueAtTime(640, now + 0.08);
  osc.frequency.exponentialRampToValueAtTime(220, now + 0.34);

  filter.type = "lowpass";
  filter.frequency.setValueAtTime(1400, now);
  filter.Q.value = 3.5;

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(0.08, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.4);
}

/**
 * Delicate warm harmonic swell triggered once when FooterVine blooms into view.
 */
export function playBloomChime() {
  if (!enabled) return;
  const nowMs = Date.now();
  if (nowMs - lastChimeTime < 6000) return;
  lastChimeTime = nowMs;

  const ctx = ensureContext();
  if (!ctx) return;

  const now = ctx.currentTime;
  const freqs = [392.0, 523.25, 659.25]; // soft G4 - C5 - E5 warm major triad
  freqs.forEach((f, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(f, now + idx * 0.07);

    gain.gain.setValueAtTime(0.0001, now + idx * 0.07);
    gain.gain.linearRampToValueAtTime(0.045 - idx * 0.008, now + idx * 0.07 + 0.09);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.07 + 0.85);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + idx * 0.07);
    osc.stop(now + idx * 0.07 + 0.9);
  });
}
