import { cents, envGain, noiseBuffer, soundEngine, type AudioRole } from './soundEngine';

type CraftCue = 'shield' | 'medkit' | 'extraLife' | 'doubleMove';

function graph() {
  soundEngine.unlock();
  return soundEngine.ensureGraph();
}

function level(base: number): number {
  return base * soundEngine.intensity();
}

function playTone(
  freq: number,
  duration: number,
  type: OscillatorType,
  gain: number,
  when = 0,
  wet = 0.28,
  detune = 0,
): void {
  const g = graph();
  if (!g || soundEngine.isMuted()) return;
  const { ctx } = g;
  const start = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.value = cents(freq, detune);
  const amp = envGain(ctx, start, level(gain), 0.012, Math.max(0.02, duration * 0.28), duration * 0.7);
  osc.connect(amp);
  soundEngine.connect(amp, wet);
  osc.start(start);
  osc.stop(start + duration + 0.05);
}

function playNoise(
  duration: number,
  gain: number,
  filterType: BiquadFilterType,
  freq: number,
  when = 0,
  wet = 0.22,
  endFreq?: number,
): void {
  const g = graph();
  if (!g || soundEngine.isMuted()) return;
  const { ctx } = g;
  const start = ctx.currentTime + when;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx, duration);
  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(freq, start);
  if (endFreq) filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), start + duration);
  filter.Q.value = filterType === 'bandpass' ? 0.9 : 0.7;
  const amp = envGain(ctx, start, level(gain), 0.008, duration * 0.18, duration * 0.78);
  src.connect(filter);
  filter.connect(amp);
  soundEngine.connect(amp, wet);
  src.start(start);
  src.stop(start + duration + 0.02);
}

function warDrum(when: number, freq: number, duration: number, gain: number): void {
  const g = graph();
  if (!g || soundEngine.isMuted()) return;
  const { ctx } = g;
  const start = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, start);
  osc.frequency.exponentialRampToValueAtTime(Math.max(22, freq * 0.38), start + duration);
  const amp = envGain(ctx, start, level(gain), 0.012, 0.04, duration);
  osc.connect(amp);
  soundEngine.connect(amp, 0.18);
  osc.start(start);
  osc.stop(start + duration + 0.04);
  playNoise(0.08, gain * 0.45, 'lowpass', 380, when, 0.1);
}

function brass(freqs: number[], duration: number, gain: number, when = 0): void {
  freqs.forEach((freq, index) => {
    playTone(freq, duration, 'sawtooth', gain * (1 - index * 0.08), when + index * 0.03, 0.46, index % 2 === 0 ? -7 : 6);
    playTone(freq, duration * 0.92, 'triangle', gain * 0.55, when + index * 0.03, 0.4);
  });
}

function cannon(when = 0): void {
  const g = graph();
  if (!g || soundEngine.isMuted()) return;
  const { ctx } = g;
  const start = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(78, start);
  osc.frequency.exponentialRampToValueAtTime(24, start + 1.15);
  const amp = envGain(ctx, start, level(0.42), 0.016, 0.08, 1.15);
  osc.connect(amp);
  soundEngine.connect(amp, 0.42);
  osc.start(start);
  osc.stop(start + 1.25);
  playNoise(0.7, 0.28, 'lowpass', 1100, when, 0.36, 90);
  playNoise(0.18, 0.16, 'bandpass', 1800, when, 0.2, 420);
}

function chord(freqs: number[], duration: number, gain: number, when = 0, type: OscillatorType = 'triangle'): void {
  freqs.forEach((freq, index) => {
    playTone(freq, duration, type, gain * (1 - index * 0.06), when, 0.5, index === 0 ? -4 : 5);
  });
}

export const gameSounds = {
  configure(role: AudioRole): void {
    soundEngine.configure(role);
  },

  unlock(): void {
    soundEngine.unlock();
  },

  isMuted(): boolean {
    return soundEngine.isMuted();
  },

  setMuted(muted: boolean): void {
    soundEngine.setMuted(muted);
  },

  toggleMute(): boolean {
    return soundEngine.toggleMute();
  },

  join(): void {
    playTone(392, 0.12, 'triangle', 0.05, 0, 0.2);
    playTone(523.25, 0.16, 'sine', 0.04, 0.08, 0.22);
  },

  roundStart(): void {
    warDrum(0, 42, 0.55, 0.34);
    warDrum(0.12, 56, 0.38, 0.2);
    brass([110, 138.6, 164.8, 220], 1.35, 0.055, 0.04);
    playTone(55, 1.1, 'sine', 0.16, 0, 0.18);
    playNoise(0.45, 0.08, 'bandpass', 280, 0, 0.3, 1400);
  },

  countdownTick(secondsLeft: number): void {
    const clamped = Math.max(1, Math.min(5, secondsLeft));
    const heat = (6 - clamped) / 5;
    warDrum(0, 58 + heat * 10, 0.16, 0.1 + heat * 0.08);
    playTone(740 + heat * 180, 0.07, 'square', 0.018 + heat * 0.012, 0, 0.12);
    playTone(48, 0.18, 'sine', 0.08 + heat * 0.05, 0, 0.1);
    if (clamped <= 2) playTone(196, 0.12, 'sawtooth', 0.03, 0.02, 0.2);
  },

  blindCountdownTick(count: 3 | 2 | 1): void {
    const heat = (4 - count) / 3;
    playTone(880 + heat * 220, 0.07, 'square', 0.028 + heat * 0.01, 0, 0.1);
    playTone(1320 + heat * 180, 0.045, 'triangle', 0.016, 0.012, 0.08);
    playNoise(0.035, 0.05 + heat * 0.02, 'highpass', 2400, 0, 0.08);
    warDrum(0, 72 + heat * 8, 0.12, 0.08 + heat * 0.04);
  },

  blindGo(): void {
    playTone(523.25, 0.12, 'triangle', 0.05, 0, 0.22);
    playTone(659.25, 0.14, 'sine', 0.045, 0.05, 0.24);
    playTone(783.99, 0.22, 'triangle', 0.05, 0.1, 0.28);
    playTone(1046.5, 0.28, 'sine', 0.04, 0.16, 0.32);
    warDrum(0, 64, 0.18, 0.14);
    playNoise(0.08, 0.06, 'bandpass', 1800, 0.02, 0.16);
  },

  moveThud(): void {
    warDrum(0, 64, 0.22, 0.16);
    playNoise(0.12, 0.08, 'lowpass', 520, 0, 0.16, 140);
    playTone(98, 0.14, 'triangle', 0.04, 0.01, 0.18);
  },

  tileCollapse(): void {
    playNoise(0.85, 0.2, 'lowpass', 900, 0, 0.4, 80);
    warDrum(0.04, 36, 0.7, 0.28);
    playTone(46, 0.8, 'sine', 0.14, 0.08, 0.22);
    playNoise(0.28, 0.1, 'bandpass', 240, 0.18, 0.28, 90);
  },

  pickup(): void {
    playTone(659.25, 0.16, 'sine', 0.045, 0, 0.32);
    playTone(830.61, 0.18, 'triangle', 0.035, 0.07, 0.34);
    playTone(987.77, 0.22, 'sine', 0.03, 0.14, 0.36);
  },

  craft(item: CraftCue): void {
    if (item === 'shield') {
      chord([196, 246.9, 329.6], 0.55, 0.05);
      playTone(523.25, 0.28, 'sine', 0.04, 0.08, 0.4);
      return;
    }
    if (item === 'medkit' || item === 'extraLife') {
      chord([174.6, 220, 261.6, 349.2], 0.62, 0.048);
      playTone(440, 0.3, 'triangle', 0.035, 0.1, 0.38);
      return;
    }
    chord([220, 277.2, 329.6, 440], 0.42, 0.046);
    playTone(659.25, 0.2, 'sine', 0.03, 0.12, 0.3);
  },

  clash(): void {
    warDrum(0, 48, 0.32, 0.26);
    warDrum(0.08, 70, 0.22, 0.16);
    brass([146.8, 185, 220], 0.55, 0.06, 0.02);
    playNoise(0.16, 0.12, 'bandpass', 900, 0, 0.24, 300);
  },

  win(): void {
    brass([261.6, 329.6, 392, 523.25], 0.85, 0.055);
    playTone(784, 0.35, 'triangle', 0.04, 0.18, 0.4);
    warDrum(0, 52, 0.28, 0.16);
  },

  loss(): void {
    warDrum(0, 38, 0.55, 0.3);
    playTone(92.5, 0.7, 'sawtooth', 0.05, 0, 0.28, -12);
    playTone(87.3, 0.75, 'triangle', 0.045, 0.04, 0.3);
    playNoise(0.3, 0.1, 'lowpass', 280, 0, 0.22, 80);
  },

  draw(): void {
    chord([146.8, 174.6, 220], 0.7, 0.045, 0, 'triangle');
    playTone(207.7, 0.4, 'sine', 0.03, 0.12, 0.34);
  },

  murderSting(): void {
    playTone(73.4, 1.15, 'sawtooth', 0.055, 0, 0.42, -18);
    playTone(77.8, 1.2, 'sawtooth', 0.05, 0.02, 0.44, 16);
    playTone(110, 0.9, 'triangle', 0.04, 0.08, 0.4);
    warDrum(0.05, 34, 0.7, 0.22);
    playNoise(0.5, 0.07, 'bandpass', 180, 0, 0.36, 90);
  },

  accuseSuspense(): void {
    chord([110, 130.8, 164.8, 196], 1.15, 0.05, 0, 'sawtooth');
    playTone(55, 1.2, 'sine', 0.12, 0, 0.2);
    playNoise(0.6, 0.05, 'bandpass', 320, 0.1, 0.4, 180);
  },

  accuseCorrect(): void {
    brass([196, 246.9, 311.1, 392], 1.05, 0.06);
    playTone(523.25, 0.45, 'triangle', 0.04, 0.2, 0.42);
    warDrum(0, 50, 0.3, 0.18);
  },

  accuseWrong(): void {
    playTone(82.4, 1.4, 'sine', 0.16, 0, 0.28);
    playTone(87.3, 1.35, 'triangle', 0.05, 0.04, 0.4);
    cannon(0.08);
  },

  mysteryOpen(): void {
    playTone(523.25, 0.28, 'sine', 0.035, 0, 0.46);
    playTone(784, 0.32, 'triangle', 0.03, 0.06, 0.5);
    playTone(1046.5, 0.36, 'sine', 0.022, 0.12, 0.52);
    playNoise(0.35, 0.04, 'highpass', 2400, 0, 0.4);
  },

  memoryStep(tile: number): void {
    const scale = [392, 440, 493.9, 523.25, 587.3, 659.25, 698.5, 784, 880];
    const freq = scale[Math.abs(tile) % scale.length] ?? 523.25;
    playTone(freq, 0.16, 'triangle', 0.045, 0, 0.28);
    playTone(freq * 2, 0.1, 'sine', 0.018, 0.02, 0.22);
  },

  memoryCue(): void {
    playTone(392, 0.12, 'sine', 0.03, 0, 0.2);
  },

  coinFlip(): void {
    const ticks = [0, 0.07, 0.15, 0.24, 0.34, 0.46, 0.6, 0.76, 0.92];
    ticks.forEach((when, index) => {
      playTone(980 + index * 18, 0.045, 'square', 0.016, when, 0.12);
      playNoise(0.03, 0.03, 'bandpass', 2200 - index * 80, when, 0.1);
    });
    playTone(1320, 0.18, 'triangle', 0.03, 1.02, 0.28);
  },

  mysteryReward(): void {
    brass([329.6, 415.3, 493.9, 659.25], 0.7, 0.05);
    playTone(987.77, 0.28, 'sine', 0.035, 0.16, 0.4);
  },

  mysteryBust(): void {
    warDrum(0, 44, 0.4, 0.22);
    playTone(155.6, 0.45, 'sawtooth', 0.045, 0, 0.3, -10);
    playTone(146.8, 0.5, 'triangle', 0.04, 0.06, 0.28);
  },

  showdown(): void {
    playTone(220, 1.6, 'sawtooth', 0.05, 0, 0.48, -8);
    playTone(233.1, 1.55, 'sawtooth', 0.045, 0.04, 0.5, 9);
    brass([110, 146.8, 174.6, 220, 277.2], 1.8, 0.05, 0.1);
    warDrum(0, 36, 0.7, 0.3);
    warDrum(0.28, 48, 0.45, 0.18);
    playNoise(0.8, 0.08, 'bandpass', 400, 0, 0.42, 1600);
  },

  victory(): void {
    warDrum(0, 46, 0.4, 0.22);
    brass([196, 246.9, 311.1, 392, 493.9], 1.5, 0.058);
    chord([392, 493.9, 587.3, 784], 1.2, 0.04, 0.28);
    playTone(987.77, 0.7, 'triangle', 0.035, 0.55, 0.46);
  },

  cannon(): void {
    cannon(0);
  },

  quickDrawGo(): void {
    playTone(880, 0.09, 'square', 0.05, 0, 0.18);
    playTone(1320, 0.14, 'triangle', 0.04, 0.04, 0.22);
    playTone(1760, 0.12, 'sine', 0.03, 0.08, 0.24);
  },

  quickDrawPenalty(): void {
    playTone(140, 0.16, 'sawtooth', 0.07, 0, 0.18, -18);
    playTone(110, 0.2, 'square', 0.045, 0.04, 0.16);
    playNoise(0.14, 0.08, 'bandpass', 420, 0, 0.16, 180);
  },

  crackingWarn(): void {
    playNoise(0.55, 0.1, 'lowpass', 420, 0, 0.3, 90);
    playTone(62, 0.5, 'sine', 0.1, 0, 0.18);
    playTone(185, 0.28, 'sawtooth', 0.03, 0.04, 0.22);
  },
};
