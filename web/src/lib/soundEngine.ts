export type AudioRole = 'host' | 'phone';

const MUTE_KEYS: Record<AudioRole, string> = {
  host: 'hexfall.host.muted',
  phone: 'hexfall.phone.muted',
};

const MUTE_FADE_SEC = 0.18;
const HOST_LEVEL = 0.9;
const PHONE_LEVEL = 0.74;

type AudioCtor = typeof AudioContext;

export interface SoundGraph {
  ctx: AudioContext;
  input: GainNode;
  reverbSend: GainNode;
}

function audioContextCtor(): AudioCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as Window & { webkitAudioContext?: AudioCtor };
  return window.AudioContext ?? w.webkitAudioContext ?? null;
}

function readMuted(role: AudioRole): boolean {
  try {
    return localStorage.getItem(MUTE_KEYS[role]) === '1';
  } catch {
    return false;
  }
}

function writeMuted(role: AudioRole, muted: boolean): void {
  try {
    localStorage.setItem(MUTE_KEYS[role], muted ? '1' : '0');
  } catch {
    // Ignore storage failures in private or headless contexts.
  }
}

function makeImpulse(ac: AudioContext, seconds: number, decay: number): AudioBuffer {
  const length = Math.max(1, Math.floor(ac.sampleRate * seconds));
  const impulse = ac.createBuffer(2, length, ac.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = impulse.getChannelData(channel);
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const envelope = (1 - t) ** decay;
      data[i] = (Math.random() * 2 - 1) * envelope;
    }
    const taps = channel === 0 ? [0.013, 0.027, 0.046, 0.071] : [0.017, 0.033, 0.052, 0.079];
    taps.forEach((tap, index) => {
      const at = Math.min(length - 1, Math.floor(tap * ac.sampleRate));
      data[at] += (channel === 0 ? 0.42 : -0.36) * (1 - index * 0.16);
    });
  }
  return impulse;
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private input: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private master: GainNode | null = null;
  private role: AudioRole = 'host';
  private muted = false;
  private unlocked = false;

  configure(role: AudioRole): void {
    if (this.role === role && this.ctx) {
      this.applyMute(false);
      return;
    }
    this.role = role;
    this.muted = readMuted(role);
    this.applyMute(false);
  }

  roleName(): AudioRole {
    return this.role;
  }

  intensity(): number {
    return this.role === 'host' ? 1 : 0.72;
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    writeMuted(this.role, muted);
    this.applyMute(true);
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  unlock(): void {
    const graph = this.ensureGraph();
    if (!graph) return;
    const { ctx } = graph;
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
    if (this.unlocked) return;
    try {
      const buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(ctx.destination);
      src.start(0);
      this.unlocked = true;
    } catch {
      // Autoplay policies can still block until a later gesture.
    }
  }

  ensureGraph(role?: AudioRole): SoundGraph | null {
    if (role) this.configure(role);
    if (this.ctx && this.input && this.reverbSend) {
      return { ctx: this.ctx, input: this.input, reverbSend: this.reverbSend };
    }
    const Ctor = audioContextCtor();
    if (!Ctor) return null;
    try {
      const ctx = new Ctor();
      const input = ctx.createGain();
      input.gain.value = 1;

      const dry = ctx.createGain();
      dry.gain.value = 0.86;
      input.connect(dry);

      const reverbSend = ctx.createGain();
      reverbSend.gain.value = this.role === 'host' ? 0.34 : 0.2;
      input.connect(reverbSend);

      const convolver = ctx.createConvolver();
      convolver.normalize = true;
      try {
        convolver.buffer = makeImpulse(ctx, this.role === 'host' ? 1.85 : 1.15, 2.4);
      } catch {
        convolver.buffer = makeImpulse(ctx, 0.6, 2.1);
      }
      const reverbFilter = ctx.createBiquadFilter();
      reverbFilter.type = 'lowpass';
      reverbFilter.frequency.value = this.role === 'host' ? 2800 : 2200;
      const reverbReturn = ctx.createGain();
      reverbReturn.gain.value = 0.55;
      reverbSend.connect(convolver);
      convolver.connect(reverbFilter);
      reverbFilter.connect(reverbReturn);

      const delay = ctx.createDelay(0.8);
      delay.delayTime.value = 0.19;
      const delayFeedback = ctx.createGain();
      delayFeedback.gain.value = 0.22;
      const delayFilter = ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.value = 1400;
      const delayReturn = ctx.createGain();
      delayReturn.gain.value = 0.16;
      reverbSend.connect(delay);
      delay.connect(delayFeedback);
      delayFeedback.connect(delay);
      delay.connect(delayFilter);
      delayFilter.connect(delayReturn);

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -18;
      compressor.knee.value = 14;
      compressor.ratio.value = 6;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.16;

      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -3.5;
      limiter.knee.value = 0.4;
      limiter.ratio.value = 18;
      limiter.attack.value = 0.001;
      limiter.release.value = 0.08;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : this.outputLevel();

      dry.connect(compressor);
      reverbReturn.connect(compressor);
      delayReturn.connect(compressor);
      compressor.connect(limiter);
      limiter.connect(master);
      master.connect(ctx.destination);

      this.ctx = ctx;
      this.input = input;
      this.reverbSend = reverbSend;
      this.master = master;
      return { ctx, input, reverbSend };
    } catch {
      return null;
    }
  }

  now(): number {
    return this.ctx?.currentTime ?? 0;
  }

  connect(node: AudioNode, wet = 0.4): void {
    const graph = this.ensureGraph();
    if (!graph) return;
    node.connect(graph.input);
    if (wet > 0) {
      const send = graph.ctx.createGain();
      send.gain.value = wet;
      node.connect(send);
      send.connect(graph.reverbSend);
    }
  }

  private outputLevel(): number {
    return this.role === 'host' ? HOST_LEVEL : PHONE_LEVEL;
  }

  private applyMute(fade: boolean): void {
    if (!this.master || !this.ctx) return;
    const now = this.ctx.currentTime;
    const target = this.muted ? 0 : this.outputLevel();
    this.master.gain.cancelScheduledValues(now);
    if (fade) this.master.gain.setTargetAtTime(target, now, MUTE_FADE_SEC / 3);
    else this.master.gain.setValueAtTime(target, now);
    if (this.reverbSend) {
      this.reverbSend.gain.setTargetAtTime(this.role === 'host' ? 0.34 : 0.2, now, 0.05);
    }
  }

  resetForTests(): void {
    try {
      void this.ctx?.close();
    } catch {
      // Context may already be closed in tests.
    }
    this.ctx = null;
    this.input = null;
    this.reverbSend = null;
    this.master = null;
    this.unlocked = false;
    this.muted = false;
    this.role = 'host';
  }
}

export const soundEngine = new SoundEngine();

export function noiseBuffer(ac: AudioContext, seconds: number): AudioBuffer {
  const length = Math.max(1, Math.floor(ac.sampleRate * seconds));
  const buffer = ac.createBuffer(1, length, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

export function cents(freq: number, offset: number): number {
  return freq * 2 ** (offset / 1200);
}

export function envGain(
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
