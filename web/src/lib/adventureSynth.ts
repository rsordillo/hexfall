import { cents, envGain, noiseBuffer, soundEngine } from './soundEngine.js';

export const HARSH_WAVES: ReadonlySet<OscillatorType> = new Set(['square', 'sawtooth']);
export const ADVENTURE_WAVES: ReadonlySet<OscillatorType> = new Set(['sine', 'triangle']);

export interface VoiceRecord {
  kind: 'oscillator' | 'noise';
  wave?: OscillatorType;
  filtered: boolean;
  peakHz: number;
}

const voiceLog: VoiceRecord[] = [];

export function resetVoiceLog(): void {
  voiceLog.length = 0;
}

export function recordedVoices(): readonly VoiceRecord[] {
  return voiceLog;
}

export function recordVoice(voice: VoiceRecord): void {
  voiceLog.push(voice);
}

function graph() {
  soundEngine.unlock();
  return soundEngine.ensureGraph();
}

function level(base: number): number {
  return base * soundEngine.intensity();
}

function canPlay(): boolean {
  return Boolean(graph()) && !soundEngine.isMuted();
}

function record(voice: VoiceRecord): void {
  voiceLog.push(voice);
}

function lowpass(ac: AudioContext, freq: number, q = 0.7): BiquadFilterNode {
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = freq;
  filter.Q.value = q;
  return filter;
}

function connectVoice(node: AudioNode, wet: number): void {
  soundEngine.connect(node, wet);
}

export function playBodyTone(
  freq: number,
  duration: number,
  wave: 'sine' | 'triangle',
  gain: number,
  when = 0,
  wet = 0.28,
  detune = 0,
  filterHz = 1400,
): void {
  if (!canPlay()) return;
  const g = graph();
  if (!g) return;
  const { ctx } = g;
  const start = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  osc.type = wave;
  osc.frequency.value = cents(freq, detune);
  const filter = lowpass(ctx, Math.max(80, filterHz));
  const amp = envGain(ctx, start, level(gain), 0.014, Math.max(0.02, duration * 0.28), duration * 0.7);
  osc.connect(filter);
  filter.connect(amp);
  connectVoice(amp, wet);
  osc.start(start);
  osc.stop(start + duration + 0.05);
  record({ kind: 'oscillator', wave, filtered: true, peakHz: freq });
}

export function playFilteredNoise(
  duration: number,
  gain: number,
  freq: number,
  when = 0,
  wet = 0.18,
  endFreq?: number,
): void {
  if (!canPlay()) return;
  const g = graph();
  if (!g) return;
  const { ctx } = g;
  const start = ctx.currentTime + when;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx, duration);
  const filter = lowpass(ctx, freq, 0.65);
  filter.frequency.setValueAtTime(freq, start);
  if (endFreq) filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), start + duration);
  const amp = envGain(ctx, start, level(gain), 0.008, duration * 0.16, duration * 0.8);
  src.connect(filter);
  filter.connect(amp);
  connectVoice(amp, wet);
  src.start(start);
  src.stop(start + duration + 0.02);
  record({ kind: 'noise', filtered: true, peakHz: freq });
}

export function playTaiko(when: number, freq: number, duration: number, gain: number): void {
  if (!canPlay()) return;
  const g = graph();
  if (!g) return;
  const { ctx } = g;
  const start = ctx.currentTime + when;
  const body = ctx.createOscillator();
  body.type = 'sine';
  body.frequency.setValueAtTime(freq, start);
  body.frequency.exponentialRampToValueAtTime(Math.max(22, freq * 0.34), start + duration);
  const bodyFilter = lowpass(ctx, 220);
  const bodyAmp = envGain(ctx, start, level(gain), 0.01, 0.05, duration);
  body.connect(bodyFilter);
  bodyFilter.connect(bodyAmp);
  connectVoice(bodyAmp, 0.2);
  body.start(start);
  body.stop(start + duration + 0.04);
  record({ kind: 'oscillator', wave: 'sine', filtered: true, peakHz: freq });

  const overtone = ctx.createOscillator();
  overtone.type = 'triangle';
  overtone.frequency.setValueAtTime(freq * 1.5, start);
  overtone.frequency.exponentialRampToValueAtTime(Math.max(28, freq * 0.55), start + duration * 0.7);
  const overFilter = lowpass(ctx, 340);
  const overAmp = envGain(ctx, start, level(gain * 0.28), 0.008, 0.03, duration * 0.55);
  overtone.connect(overFilter);
  overFilter.connect(overAmp);
  connectVoice(overAmp, 0.16);
  overtone.start(start);
  overtone.stop(start + duration * 0.75);
  record({ kind: 'oscillator', wave: 'triangle', filtered: true, peakHz: freq * 1.5 });

  playFilteredNoise(Math.min(0.12, duration * 0.28), gain * 0.42, 280, when, 0.1, 90);
}

export function playTimpani(when: number, freq: number, duration: number, gain: number): void {
  playTaiko(when, freq, duration, gain);
  playBodyTone(freq * 2.02, duration * 0.55, 'sine', gain * 0.18, when, 0.24, -4, 520);
}

export function playDrumRoll(hits: number, startWhen: number, freq: number, gain: number, spacing = 0.07): void {
  const count = Math.max(2, hits);
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const swell = 0.38 + t * 0.62;
    playTimpani(startWhen + i * spacing, freq + t * 8, 0.16 + t * 0.08, gain * swell);
  }
}

export function playHornSwell(freqs: number[], duration: number, gain: number, when = 0): void {
  freqs.forEach((freq, index) => {
    if (!canPlay()) return;
    const g = graph();
    if (!g) return;
    const { ctx } = g;
    const start = ctx.currentTime + when + index * 0.028;
    const mix = ctx.createGain();
    mix.gain.value = 1;
    const filter = lowpass(ctx, 280, 0.8);
    filter.frequency.setValueAtTime(240, start);
    filter.frequency.linearRampToValueAtTime(780, start + Math.min(0.42, duration * 0.35));
    const amp = envGain(ctx, start, level(gain * (1 - index * 0.07)), 0.08, duration * 0.42, duration * 0.5);

    const brass = ctx.createOscillator();
    brass.type = 'sawtooth';
    brass.frequency.value = cents(freq, index % 2 === 0 ? -6 : 5);
    const body = ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.value = cents(freq, 0);
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.value = freq * 0.5;

    const brassGain = ctx.createGain();
    brassGain.gain.value = 0.22;
    const bodyGain = ctx.createGain();
    bodyGain.gain.value = 0.62;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.34;

    brass.connect(brassGain);
    body.connect(bodyGain);
    sub.connect(subGain);
    brassGain.connect(filter);
    bodyGain.connect(filter);
    subGain.connect(filter);
    filter.connect(amp);
    mix.gain.value = 1;
    amp.connect(mix);
    connectVoice(mix, 0.48);

    brass.start(start);
    body.start(start);
    sub.start(start);
    const stopAt = start + duration + 0.06;
    brass.stop(stopAt);
    body.stop(stopAt);
    sub.stop(stopAt);

    record({ kind: 'oscillator', wave: 'sawtooth', filtered: true, peakHz: freq });
    record({ kind: 'oscillator', wave: 'triangle', filtered: true, peakHz: freq });
    record({ kind: 'oscillator', wave: 'sine', filtered: true, peakHz: freq * 0.5 });
  });
}

export function playWoodPluck(freq: number, when = 0, gain = 0.05, wet = 0.22): void {
  if (!canPlay()) return;
  const g = graph();
  if (!g) return;
  const { ctx } = g;
  const start = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, start);
  osc.frequency.exponentialRampToValueAtTime(Math.max(80, freq * 0.92), start + 0.18);
  const filter = lowpass(ctx, 980);
  const amp = envGain(ctx, start, level(gain), 0.006, 0.03, 0.2);
  osc.connect(filter);
  filter.connect(amp);
  connectVoice(amp, wet);
  osc.start(start);
  osc.stop(start + 0.26);
  record({ kind: 'oscillator', wave: 'triangle', filtered: true, peakHz: freq });
  playBodyTone(freq * 2, 0.12, 'sine', gain * 0.28, when + 0.01, wet * 0.8, 3, 1200);
}

export function playHarp(freq: number, when = 0, gain = 0.04): void {
  playWoodPluck(freq, when, gain, 0.34);
  playBodyTone(freq * 1.5, 0.28, 'sine', gain * 0.35, when + 0.02, 0.4, 0, 1100);
}

export function playMysteryChime(when = 0, gain = 0.045): void {
  playBodyTone(196, 0.7, 'sine', gain, when, 0.52, -5, 640);
  playBodyTone(246.9, 0.78, 'triangle', gain * 0.72, when + 0.05, 0.54, 6, 700);
  playBodyTone(311.1, 0.86, 'sine', gain * 0.5, when + 0.11, 0.56, 0, 760);
  playFilteredNoise(0.42, gain * 0.55, 520, when, 0.4, 180);
}

export function playWarmChord(freqs: number[], duration: number, gain: number, when = 0): void {
  freqs.forEach((freq, index) => {
    playBodyTone(freq, duration, 'triangle', gain * (1 - index * 0.06), when, 0.46, index === 0 ? -4 : 5, 900);
    playBodyTone(freq * 0.5, duration * 0.9, 'sine', gain * 0.4, when, 0.28, 0, 280);
  });
}

export function playBraam(when = 0, gain = 0.16): void {
  playBodyTone(36.7, 1.35, 'sine', gain, when, 0.28, 0, 120);
  playBodyTone(55, 1.2, 'triangle', gain * 0.55, when, 0.24, -6, 180);
  playHornSwell([73.4, 87.3, 110], 1.15, gain * 0.28, when + 0.02);
  playFilteredNoise(0.55, gain * 0.7, 280, when, 0.32, 70);
  playTaiko(when + 0.03, 32, 0.85, gain * 0.9);
}

export function playCannonBoom(when = 0): void {
  if (!canPlay()) return;
  const g = graph();
  if (!g) return;
  const { ctx } = g;
  const start = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(72, start);
  osc.frequency.exponentialRampToValueAtTime(22, start + 1.15);
  const filter = lowpass(ctx, 180);
  const amp = envGain(ctx, start, level(0.4), 0.016, 0.08, 1.15);
  osc.connect(filter);
  filter.connect(amp);
  connectVoice(amp, 0.42);
  osc.start(start);
  osc.stop(start + 1.25);
  record({ kind: 'oscillator', wave: 'sine', filtered: true, peakHz: 72 });
  playFilteredNoise(0.7, 0.26, 420, when, 0.34, 70);
  playTaiko(when + 0.02, 36, 0.7, 0.22);
}
