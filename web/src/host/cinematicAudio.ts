const MUTE_KEY = 'hexfall.host.muted';

type AudioCtor = typeof AudioContext;

function audioContextCtor(): AudioCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as Window & { webkitAudioContext?: AudioCtor };
  return window.AudioContext ?? w.webkitAudioContext ?? null;
}

function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeMuted(muted: boolean): void {
  try {
    localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    // Ignore storage failures in private or headless contexts.
  }
}

function noiseBuffer(ac: AudioContext, seconds: number): AudioBuffer {
  const length = Math.max(1, Math.floor(ac.sampleRate * seconds));
  const buffer = ac.createBuffer(1, length, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

class CinematicAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private spaceIn: GainNode | null = null;
  private muted = readMuted();
  private nodes: AudioNode[] = [];
  private timers: number[] = [];
  private pulseTimer: number | null = null;
  private motifTimer: number | null = null;
  private playing: 'cast' | 'fallen' | null = null;

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    writeMuted(muted);
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.9, this.ctx.currentTime, 0.03);
    }
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  unlock(): void {
    const ac = this.ensure();
    if (!ac) return;
    if (ac.state === 'suspended') void ac.resume().catch(() => {});
  }

  startCastScore(): void {
    this.stop();
    const ac = this.ensure();
    if (!ac || !this.master) return;
    this.playing = 'cast';
    this.startPad(ac, 55, 82.4, 0.045);
    this.startHornBed(ac, [110, 164.8, 220], 0.035);
    this.schedulePulse(ac, 0);
    this.scheduleMotif(ac, 0);
  }

  playRevealHit(): void {
    const ac = this.ensure();
    if (!ac || !this.master || this.muted) return;
    const now = ac.currentTime;
    this.whoosh(ac, now);
    this.drum(ac, now, 78, 0.22, 0.18);
  }

  startFallenScore(): void {
    this.stop();
    const ac = this.ensure();
    if (!ac || !this.master) return;
    this.playing = 'fallen';
    this.startPad(ac, 49, 73.4, 0.05);
    this.startHornBed(ac, [98, 146.8, 196], 0.04);
  }

  playCannon(): void {
    const ac = this.ensure();
    if (!ac || !this.master || this.muted) return;
    const now = ac.currentTime;
    this.cannonBoom(ac, now);
    this.solemnChord(ac, now + 0.18);
  }

  stop(): void {
    this.playing = null;
    if (this.pulseTimer != null) {
      window.clearTimeout(this.pulseTimer);
      this.pulseTimer = null;
    }
    if (this.motifTimer != null) {
      window.clearTimeout(this.motifTimer);
      this.motifTimer = null;
    }
    for (const id of this.timers) window.clearTimeout(id);
    this.timers = [];
    for (const node of this.nodes) {
      try {
        if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') {
          (node as OscillatorNode).stop();
        }
        node.disconnect();
      } catch {
        // Node may already be stopped.
      }
    }
    this.nodes = [];
  }

  private ensure(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const Ctor = audioContextCtor();
    if (!Ctor) return null;
    try {
      const ac = new Ctor();
      const master = ac.createGain();
      master.gain.value = this.muted ? 0 : 0.9;
      master.connect(ac.destination);

      const spaceIn = ac.createGain();
      const delay = ac.createDelay(1.2);
      delay.delayTime.value = 0.19;
      const feedback = ac.createGain();
      feedback.gain.value = 0.32;
      const wet = ac.createGain();
      wet.gain.value = 0.38;
      const filter = ac.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1800;
      spaceIn.connect(delay);
      delay.connect(feedback);
      feedback.connect(delay);
      delay.connect(filter);
      filter.connect(wet);
      wet.connect(master);

      this.ctx = ac;
      this.master = master;
      this.spaceIn = spaceIn;
      return ac;
    } catch {
      return null;
    }
  }

  private track<T extends AudioNode>(node: T): T {
    this.nodes.push(node);
    return node;
  }

  private out(ac: AudioContext, node: AudioNode, wet = 0.55): void {
    if (!this.master) return;
    node.connect(this.master);
    if (this.spaceIn && wet > 0) {
      const send = ac.createGain();
      send.gain.value = wet;
      node.connect(send);
      send.connect(this.spaceIn);
      this.track(send);
    }
  }

  private startPad(ac: AudioContext, low: number, high: number, gain: number): void {
    for (const freq of [low, high]) {
      const osc = this.track(ac.createOscillator());
      const g = this.track(ac.createGain());
      const filter = this.track(ac.createBiquadFilter());
      osc.type = 'triangle';
      osc.frequency.value = freq;
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      g.gain.value = 0;
      g.gain.linearRampToValueAtTime(gain, ac.currentTime + 1.6);
      osc.connect(filter);
      filter.connect(g);
      this.out(ac, g, 0.7);
      osc.start();
    }
  }

  private startHornBed(ac: AudioContext, freqs: number[], gain: number): void {
    for (const freq of freqs) {
      const osc = this.track(ac.createOscillator());
      const g = this.track(ac.createGain());
      const filter = this.track(ac.createBiquadFilter());
      osc.type = 'sawtooth';
      osc.frequency.value = freq;
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(280, ac.currentTime);
      filter.frequency.linearRampToValueAtTime(720, ac.currentTime + 3.2);
      g.gain.value = 0;
      g.gain.linearRampToValueAtTime(gain, ac.currentTime + 1.1);
      osc.connect(filter);
      filter.connect(g);
      this.out(ac, g, 0.65);
      osc.start();
    }
  }

  private schedulePulse(ac: AudioContext, step: number): void {
    if (this.playing !== 'cast') return;
    const now = ac.currentTime;
    this.drum(ac, now, step % 4 === 0 ? 62 : 74, 0.28, step % 4 === 0 ? 0.2 : 0.12);
    this.pulseTimer = window.setTimeout(() => this.schedulePulse(ac, step + 1), 680);
  }

  private scheduleMotif(ac: AudioContext, step: number): void {
    if (this.playing !== 'cast') return;
    const notes = [220, 261.6, 196, 174.6, 220, 246.9];
    this.hornNote(ac, notes[step % notes.length]!, 1.15, 0.05);
    this.motifTimer = window.setTimeout(() => this.scheduleMotif(ac, step + 1), 1400);
  }

  private drum(ac: AudioContext, when: number, freq: number, duration: number, gain: number): void {
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, when);
    osc.frequency.exponentialRampToValueAtTime(Math.max(28, freq * 0.55), when + duration);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(gain, when + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, when + duration);
    osc.connect(g);
    this.out(ac, g, 0.25);
    osc.start(when);
    osc.stop(when + duration + 0.02);
  }

  private hornNote(ac: AudioContext, freq: number, duration: number, gain: number): void {
    const osc = ac.createOscillator();
    const g = ac.createGain();
    const filter = ac.createBiquadFilter();
    osc.type = 'sawtooth';
    osc.frequency.value = freq;
    filter.type = 'lowpass';
    filter.frequency.value = 640;
    g.gain.setValueAtTime(0.0001, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(gain, ac.currentTime + 0.18);
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + duration);
    osc.connect(filter);
    filter.connect(g);
    this.out(ac, g, 0.7);
    osc.start();
    osc.stop(ac.currentTime + duration + 0.05);
  }

  private whoosh(ac: AudioContext, when: number): void {
    const src = ac.createBufferSource();
    src.buffer = noiseBuffer(ac, 0.45);
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(280, when);
    filter.frequency.exponentialRampToValueAtTime(1800, when + 0.28);
    filter.Q.value = 0.8;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(0.09, when + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 0.42);
    src.connect(filter);
    filter.connect(g);
    this.out(ac, g, 0.4);
    src.start(when);
    src.stop(when + 0.45);
  }

  private cannonBoom(ac: AudioContext, when: number): void {
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(92, when);
    osc.frequency.exponentialRampToValueAtTime(28, when + 0.85);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(0.55, when + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 1.05);
    osc.connect(g);
    this.out(ac, g, 0.35);
    osc.start(when);
    osc.stop(when + 1.1);

    const src = ac.createBufferSource();
    src.buffer = noiseBuffer(ac, 0.7);
    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, when);
    filter.frequency.exponentialRampToValueAtTime(120, when + 0.55);
    const ng = ac.createGain();
    ng.gain.setValueAtTime(0.0001, when);
    ng.gain.exponentialRampToValueAtTime(0.28, when + 0.015);
    ng.gain.exponentialRampToValueAtTime(0.0001, when + 0.65);
    src.connect(filter);
    filter.connect(ng);
    this.out(ac, ng, 0.3);
    src.start(when);
    src.stop(when + 0.7);
  }

  private solemnChord(ac: AudioContext, when: number): void {
    for (const freq of [98, 146.8, 196, 233.1]) {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      const filter = ac.createBiquadFilter();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(0.07, when + 0.22);
      g.gain.exponentialRampToValueAtTime(0.0001, when + 2.1);
      osc.connect(filter);
      filter.connect(g);
      this.out(ac, g, 0.75);
      osc.start(when);
      osc.stop(when + 2.15);
    }
  }
}

export const cinematicAudio = new CinematicAudio();

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
