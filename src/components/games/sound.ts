// Lightweight Web Audio API sound effects for mini-games (no external assets required)

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctx();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function playTone(
  enabled: boolean,
  freq: number,
  durationMs = 80,
  type: OscillatorType = 'sine',
  volume = 0.08
): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationMs / 1000);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + durationMs / 1000);
  } catch {
    // Ignore audio errors on restricted devices
  }
}

export const gameSounds = {
  tap: (enabled: boolean) => playTone(enabled, 440, 45, 'sine', 0.05),
  match: (enabled: boolean) => {
    playTone(enabled, 523.25, 70, 'triangle', 0.07);
    setTimeout(() => playTone(enabled, 659.25, 90, 'triangle', 0.07), 60);
  },
  win: (enabled: boolean) => {
    playTone(enabled, 523.25, 90, 'triangle', 0.08);
    setTimeout(() => playTone(enabled, 659.25, 90, 'triangle', 0.08), 85);
    setTimeout(() => playTone(enabled, 783.99, 140, 'triangle', 0.09), 170);
  },
  lose: (enabled: boolean) => {
    playTone(enabled, 300, 110, 'sawtooth', 0.05);
    setTimeout(() => playTone(enabled, 220, 150, 'sawtooth', 0.05), 100);
  },
  jump: (enabled: boolean) => playTone(enabled, 380, 55, 'sine', 0.05),
  score: (enabled: boolean) => playTone(enabled, 720, 60, 'sine', 0.06),
};
