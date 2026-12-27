import { VICTORY_FANFARE_SEC } from '../../../shared/presentation.ts';
import { recordVoice } from './adventureSynth.js';
import { cents, noiseBuffer, soundEngine } from './soundEngine.js';

export interface VictoryFanfareHandle {
  stop: () => void;
  playing: () => boolean;
}

type SourceNode = OscillatorNode | AudioBufferSourceNode;

interface FanfareSession {
  gen: number;
  bus: GainNode;
  wet: GainNode;
  sources: SourceNode[];
  nodes: AudioNode[];
  stopped: boolean;
}

const NOOP_HANDLE: VictoryFanfareHandle = {
  stop() {},
  playing: () => false,
};

let generation = 0;
let active: FanfareSession | null = null;

function graph() {
  soundEngine.unlock();
  return soundEngine.ensureGraph();
}

function canPlay(): boolean {
  return Boolean(graph()) && !soundEngine.isMuted();
}

function level(base: number): number {
  return base * soundEngine.intensity();
}

function lowpass(ac: AudioContext, freq: number, q = 0.7): BiquadFilterNode {
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = freq;
  filter.Q.value = q;
  return filter;
}

function track(session: FanfareSession, node: AudioNode): void {
  session.nodes.push(node);
}

function trackSource(session: FanfareSession, source: SourceNode): void {
  session.sources.push(source);
}

function envGain(
  ac: AudioContext,
  when: number,
  peak: number,
  attack: number,
  hold: number,
  release: number,
): GainNode {
  const gain = ac.createGain();
  const start = Math.max(when, ac.currentTime);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), start + Math.max(0.008, attack));
  gain.gain.setValueAtTime(Math.max(0.0002, peak), start + attack + hold);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + attack + hold + release);
  return gain;
}

function connectBus(session: FanfareSession, node: AudioNode, _wet = 0): void {
  node.connect(session.bus);
}

function trumpet(
  session: FanfareSession,
  ac: AudioContext,
  freq: number,
  when: number,
  duration: number,
  gain: number,
): void {
  const start = ac.currentTime + when;
  const mix = ac.createGain();
  mix.gain.value = 1;
  const filter = lowpass(ac, 280, 0.85);
  filter.frequency.setValueAtTime(260, start);
  filter.frequency.linearRampToValueAtTime(760, start + Math.min(0.28, duration * 0.4));
  const amp = envGain(ac, start, level(gain), 0.035, duration * 0.55, duration * 0.38);

  const brass = ac.createOscillator();
  brass.type = 'sawtooth';
  brass.frequency.value = cents(freq, -4);
  const body = ac.createOscillator();
  body.type = 'triangle';
  body.frequency.value = cents(freq, 3);
  const sub = ac.createOscillator();
  sub.type = 'sine';
  sub.frequency.value = freq * 0.5;

  const brassGain = ac.createGain();
  brassGain.gain.value = 0.2;
  const bodyGain = ac.createGain();
  bodyGain.gain.value = 0.64;
  const subGain = ac.createGain();
  subGain.gain.value = 0.32;

  brass.connect(brassGain);
  body.connect(bodyGain);
  sub.connect(subGain);
  brassGain.connect(filter);
  bodyGain.connect(filter);
  subGain.connect(filter);
  filter.connect(amp);
  amp.connect(mix);
  connectBus(session, mix, 0.46);

  const stopAt = start + duration + 0.08;
  brass.start(start);
  body.start(start);
  sub.start(start);
  brass.stop(stopAt);
  body.stop(stopAt);
  sub.stop(stopAt);

  track(session, mix);
  track(session, filter);
  track(session, amp);
  track(session, brassGain);
  track(session, bodyGain);
  track(session, subGain);
  trackSource(session, brass);
  trackSource(session, body);
  trackSource(session, sub);
  recordVoice({ kind: 'oscillator', wave: 'sawtooth', filtered: true, peakHz: freq });
  recordVoice({ kind: 'oscillator', wave: 'triangle', filtered: true, peakHz: freq });
  recordVoice({ kind: 'oscillator', wave: 'sine', filtered: true, peakHz: freq * 0.5 });
}

function chord(
  session: FanfareSession,
  ac: AudioContext,
  freqs: number[],
  when: number,
  duration: number,
  gain: number,
): void {
  freqs.forEach((freq, index) => {
    trumpet(session, ac, freq, when + index * 0.018, duration, gain * (1 - index * 0.06));
  });
}

function drum(
  session: FanfareSession,
  ac: AudioContext,
  when: number,
  freq: number,
  duration: number,
  gain: number,
): void {
  const start = ac.currentTime + when;
  const body = ac.createOscillator();
  body.type = 'sine';
  body.frequency.setValueAtTime(freq, start);
  body.frequency.exponentialRampToValueAtTime(Math.max(22, freq * 0.34), start + duration);
  const filter = lowpass(ac, 220);
  const amp = envGain(ac, start, level(gain), 0.01, 0.05, duration);
  body.connect(filter);
  filter.connect(amp);
  connectBus(session, amp, 0.22);
  body.start(start);
  body.stop(start + duration + 0.04);
  track(session, filter);
  track(session, amp);
  trackSource(session, body);
  recordVoice({ kind: 'oscillator', wave: 'sine', filtered: true, peakHz: freq });

  const noise = ac.createBufferSource();
  noise.buffer = noiseBuffer(ac, Math.min(0.12, duration * 0.28));
  const noiseFilter = lowpass(ac, 280, 0.65);
  const noiseAmp = envGain(ac, start, level(gain * 0.38), 0.006, 0.02, 0.1);
  noise.connect(noiseFilter);
  noiseFilter.connect(noiseAmp);
  connectBus(session, noiseAmp, 0.1);
  noise.start(start);
  noise.stop(start + 0.14);
  track(session, noiseFilter);
  track(session, noiseAmp);
  trackSource(session, noise);
  recordVoice({ kind: 'noise', filtered: true, peakHz: 280 });
}

function sparkle(session: FanfareSession, ac: AudioContext, freq: number, when: number, gain: number): void {
  const start = ac.currentTime + when;
  const osc = ac.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(freq, start);
  osc.frequency.exponentialRampToValueAtTime(Math.max(80, freq * 0.94), start + 0.16);
  const filter = lowpass(ac, 1100);
  const amp = envGain(ac, start, level(gain), 0.006, 0.03, 0.18);
  osc.connect(filter);
  filter.connect(amp);
  connectBus(session, amp, 0.34);
  osc.start(start);
  osc.stop(start + 0.24);
  track(session, filter);
  track(session, amp);
  trackSource(session, osc);
  recordVoice({ kind: 'oscillator', wave: 'triangle', filtered: true, peakHz: freq });
}

function scheduleScore(session: FanfareSession, ac: AudioContext): void {
  const C3 = 130.81;
  const G3 = 196;
  const C4 = 261.63;
  const D4 = 293.66;
  const E4 = 329.63;
  const F4 = 349.23;
  const G4 = 392;
  const A4 = 440;
  const B4 = 493.88;
  const C5 = 523.25;
  const D5 = 587.33;
  const E5 = 659.25;
  const G5 = 783.99;
  const C6 = 1046.5;

  for (let i = 0; i < 10; i++) {
    drum(session, ac, i * 0.07, 42 + i * 1.4, 0.16, 0.1 + i * 0.012);
  }
  drum(session, ac, 0.78, 36, 0.55, 0.28);
  chord(session, ac, [C4, E4, G4, C5], 0.82, 1.15, 0.052);

  const call = [G4, C5, E5, G5, E5, C5];
  call.forEach((freq, index) => {
    trumpet(session, ac, freq, 2.15 + index * 0.28, 0.34, 0.05);
    if (index % 2 === 0) drum(session, ac, 2.15 + index * 0.28, 48, 0.18, 0.12);
  });

  const answer = [E5, D5, C5, B4, C5, G4];
  answer.forEach((freq, index) => {
    trumpet(session, ac, freq, 4.05 + index * 0.26, 0.3, 0.046);
  });
  chord(session, ac, [G3, D4, G4, B4], 5.55, 0.9, 0.044);
  drum(session, ac, 5.55, 38, 0.42, 0.22);

  const rise = [C4, D4, E4, F4, G4, A4, B4, C5, D5, E5];
  rise.forEach((freq, index) => {
    trumpet(session, ac, freq, 6.7 + index * 0.16, 0.22, 0.04);
    sparkle(session, ac, freq * 2, 6.72 + index * 0.16, 0.018);
  });
  drum(session, ac, 8.35, 40, 0.5, 0.24);
  chord(session, ac, [C4, E4, G4, C5, E5], 8.4, 1.05, 0.05);

  const march = [C5, C5, G4, C5, E5, D5, C5, G4];
  march.forEach((freq, index) => {
    trumpet(session, ac, freq, 9.7 + index * 0.24, 0.28, 0.048);
    drum(session, ac, 9.7 + index * 0.24, index % 2 === 0 ? 46 : 40, 0.16, 0.11);
  });

  const triumph = [G4, C5, E5, G5, C6, G5, E5, C5];
  triumph.forEach((freq, index) => {
    trumpet(session, ac, Math.min(freq, 784), 11.85 + index * 0.22, 0.26, 0.05);
    if (index % 2 === 1) sparkle(session, ac, Math.min(freq * 1.5, 980), 11.88 + index * 0.22, 0.02);
  });
  chord(session, ac, [F4, A4, C5, F4 * 2], 13.7, 0.85, 0.046);
  drum(session, ac, 13.7, 37, 0.46, 0.22);

  const cascade = [G5, E5, C5, G4, E5, G5, C5, E5, G5];
  cascade.forEach((freq, index) => {
    trumpet(session, ac, freq, 14.7 + index * 0.18, 0.22, 0.044);
    drum(session, ac, 14.7 + index * 0.18, 44, 0.14, 0.09);
  });

  for (let i = 0; i < 12; i++) {
    drum(session, ac, 16.45 + i * 0.08, 40 + i, 0.14, 0.1 + i * 0.01);
  }
  chord(session, ac, [G3, B4, D5, G5], 17.35, 0.7, 0.05);

  drum(session, ac, 18.15, 34, 0.85, 0.32);
  drum(session, ac, 18.28, 48, 0.55, 0.18);
  chord(session, ac, [C3, G3, C4, E4, G4, C5], 18.2, 1.7, 0.058);
  sparkle(session, ac, C6, 18.35, 0.024);
  sparkle(session, ac, G5, 18.55, 0.02);
  sparkle(session, ac, E5, 18.75, 0.018);
}

function releaseSession(session: FanfareSession, fadeSec: number): void {
  if (session.stopped) return;
  session.stopped = true;
  const g = graph();
  const now = g?.ctx.currentTime ?? 0;
  try {
    session.bus.gain.cancelScheduledValues(now);
    session.bus.gain.setValueAtTime(Math.max(0.0001, session.bus.gain.value), now);
    session.bus.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.02, fadeSec));
  } catch {
    try {
      session.bus.gain.value = 0;
    } catch {
      // Bus may already be disconnected.
    }
  }
  for (const source of session.sources) {
    try {
      source.stop(now + Math.max(0.02, fadeSec) + 0.02);
    } catch {
      // Source may already have stopped.
    }
  }
  const disconnect = () => {
    for (const source of session.sources) {
      try {
        source.disconnect();
      } catch {
        // Ignore disconnect races.
      }
    }
    for (const node of session.nodes) {
      try {
        node.disconnect();
      } catch {
        // Ignore disconnect races.
      }
    }
    try {
      session.bus.disconnect();
    } catch {
      // Ignore disconnect races.
    }
    try {
      session.wet.disconnect();
    } catch {
      // Ignore disconnect races.
    }
  };
  if (typeof window !== 'undefined') {
    window.setTimeout(disconnect, Math.ceil((fadeSec + 0.05) * 1000));
  } else {
    disconnect();
  }
}

export function stopVictoryFanfare(): void {
  if (!active) return;
  const session = active;
  active = null;
  releaseSession(session, 0.08);
}

export function playVictoryFanfare(): VictoryFanfareHandle {
  stopVictoryFanfare();
  if (!canPlay()) return NOOP_HANDLE;
  const g = graph();
  if (!g) return NOOP_HANDLE;

  const { ctx } = g;
  const bus = ctx.createGain();
  bus.gain.value = 1;
  bus.connect(g.input);
  const wet = ctx.createGain();
  wet.gain.value = 0.42;
  bus.connect(wet);
  wet.connect(g.reverbSend);

  generation += 1;
  const session: FanfareSession = {
    gen: generation,
    bus,
    wet,
    sources: [],
    nodes: [],
    stopped: false,
  };
  active = session;
  scheduleScore(session, ctx);

  const handle: VictoryFanfareHandle = {
    stop() {
      if (active?.gen === session.gen) stopVictoryFanfare();
      else releaseSession(session, 0.08);
    },
    playing: () => active?.gen === session.gen && !session.stopped,
  };

  if (typeof window !== 'undefined') {
    window.setTimeout(() => {
      if (active?.gen === session.gen) stopVictoryFanfare();
    }, Math.ceil((VICTORY_FANFARE_SEC + 0.35) * 1000));
  }

  return handle;
}

export function victoryFanfarePlaying(): boolean {
  return Boolean(active && !active.stopped);
}
