import { soundEngine } from '../lib/soundEngine';

const FADE_OUT_SEC = 3.1;
const RESTART_FADE_SEC = 0.1;

type SourceNode = OscillatorNode | AudioBufferSourceNode;

interface VoiceGroup {
  gen: number;
  bus: GainNode;
  fxBus: GainNode;
  nodes: AudioNode[];
  sources: SourceNode[];
  haltTimer: number | null;
}

interface RevealMotif {
  bass: number;
  root: number;
  third: number;
  fifth: number;
  sting: [number, number, number];
  drum: number;
  pan: number;
}

const CAST_MOTIFS: RevealMotif[] = [
  { bass: 55, root: 110, third: 130.8, fifth: 164.8, sting: [220, 329.6, 440], drum: 48, pan: -0.32 },
  { bass: 49, root: 98, third: 123.5, fifth: 146.8, sting: [196, 246.9, 392], drum: 56, pan: 0.28 },
  { bass: 61.7, root: 123.5, third: 146.8, fifth: 185, sting: [246.9, 311.1, 370], drum: 44, pan: -0.16 },
  { bass: 46.2, root: 92.5, third: 110, fifth: 138.6, sting: [185, 277.2, 370], drum: 60, pan: 0.34 },
  { bass: 51.9, root: 103.8, third: 130.8, fifth: 155.6, sting: [207.7, 261.6, 415.3], drum: 52, pan: -0.24 },
  { bass: 58.3, root: 116.5, third: 138.6, fifth: 174.6, sting: [233.1, 293.7, 349.2], drum: 50, pan: 0.2 },
  { bass: 41.2, root: 82.4, third: 103.8, fifth: 123.5, sting: [164.8, 246.9, 329.6], drum: 42, pan: 0.12 },
  { bass: 65.4, root: 130.8, third: 155.6, fifth: 196, sting: [261.6, 329.6, 392], drum: 58, pan: -0.3 },
];

const FALLEN_MOTIFS: RevealMotif[] = [
  { bass: 49, root: 98, third: 116.5, fifth: 146.8, sting: [196, 233.1, 293.7], drum: 40, pan: -0.22 },
  { bass: 43.7, root: 87.3, third: 103.8, fifth: 130.8, sting: [174.6, 220, 261.6], drum: 46, pan: 0.26 },
  { bass: 55, root: 110, third: 130.8, fifth: 164.8, sting: [220, 261.6, 329.6], drum: 38, pan: -0.14 },
  { bass: 41.2, root: 82.4, third: 98, fifth: 123.5, sting: [164.8, 196, 246.9], drum: 50, pan: 0.3 },
  { bass: 46.2, root: 92.5, third: 110, fifth: 138.6, sting: [185, 233.1, 277.2], drum: 42, pan: -0.28 },
  { bass: 51.9, root: 103.8, third: 123.5, fifth: 155.6, sting: [207.7, 246.9, 311.1], drum: 48, pan: 0.18 },
];

function hashId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function motifFor(kind: 'cast' | 'fallen', index: number, playerId: string): RevealMotif {
  const table = kind === 'cast' ? CAST_MOTIFS : FALLEN_MOTIFS;
  const hashed = hashId(playerId || String(index));
  const base = table[index % table.length]!;
  if (hashed % 2 === 0) return base;
  return { ...base, sting: [base.sting[0], base.fifth * 2, base.sting[2] * 1.059], pan: -base.pan };
}

function noiseBuffer(ac: AudioContext, seconds: number): AudioBuffer {
  const length = Math.max(1, Math.floor(ac.sampleRate * seconds));
  const buffer = ac.createBuffer(1, length, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

function cents(freq: number, offset: number): number {
  return freq * 2 ** (offset / 1200);
}

class CinematicAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private fxBus: GainNode | null = null;
  private spaceIn: GainNode | null = null;
  private groups: VoiceGroup[] = [];
  private current: VoiceGroup | null = null;
  private pulseTimer: number | null = null;
  private motifTimer: number | null = null;
  private tensionTimer: number | null = null;
  private playing: 'cast' | 'fallen' | null = null;
  private generation = 0;
  private pulseStep = 0;
  private stopping = false;

  isMuted(): boolean {
    soundEngine.configure('host');
    return soundEngine.isMuted();
  }

  setMuted(muted: boolean): void {
    soundEngine.configure('host');
    soundEngine.setMuted(muted);
  }

  toggleMute(): boolean {
    soundEngine.configure('host');
    return soundEngine.toggleMute();
  }

  unlock(): void {
    soundEngine.configure('host');
    soundEngine.unlock();
    this.ensure();
  }

  startCastScore(): void {
    this.beginScore('cast');
    const ac = this.ensure();
    if (!ac || !this.current) return;
    this.startSubBass(ac, 27.5, 0.11);
    this.startPad(ac, 55, 82.4, 0.05);
    this.startStringSwell(ac, [110, 164.8, 220, 261.6], 0.03);
    this.startHornBed(ac, [110, 138.6, 164.8, 220, 277.2], 0.04);
    this.pulseStep = 0;
    this.schedulePulse(ac, this.generation);
    this.scheduleMotif(ac, this.generation, 0);
    this.scheduleTension(ac, this.generation, 0);
  }

  playRevealHit(index = 0, playerId = ''): void {
    const ac = this.ensure();
    if (!ac || !this.master || soundEngine.isMuted()) return;
    const motif = motifFor('cast', index, playerId);
    const now = ac.currentTime;
    this.whoosh(ac, now, motif.pan);
    this.warDrum(ac, now, motif.drum, 0.34, 0.28);
    this.warDrum(ac, now + 0.09, motif.drum * 0.72, 0.42, 0.18);
    this.revealSting(ac, now + 0.04, motif);
  }

  startFallenScore(): void {
    this.beginScore('fallen');
    const ac = this.ensure();
    if (!ac || !this.current) return;
    this.startSubBass(ac, 24.5, 0.12);
    this.startPad(ac, 49, 73.4, 0.055);
    this.startStringSwell(ac, [98, 146.8, 196, 246.9], 0.034);
    this.startHornBed(ac, [98, 123.5, 146.8, 196, 246.9], 0.044);
    this.scheduleTension(ac, this.generation, 0);
  }

  playCannon(index = 0, playerId = ''): void {
    const ac = this.ensure();
    if (!ac || !this.master || soundEngine.isMuted()) return;
    const motif = motifFor('fallen', index, playerId);
    const now = ac.currentTime;
    this.cannonBoom(ac, now, motif);
    this.solemnChord(ac, now + 0.2, motif);
  }

  stop(): void {
    if (this.stopping && !this.current) return;
    this.stopping = true;
    this.playing = null;
    this.clearScoreTimers();
    for (const group of this.groups) this.releaseGroup(group, FADE_OUT_SEC);
    this.current = null;
    this.fadeFx(FADE_OUT_SEC);
  }

  private beginScore(kind: 'cast' | 'fallen'): void {
    this.stopping = false;
    this.playing = null;
    this.clearScoreTimers();
    for (const group of this.groups) this.releaseGroup(group, RESTART_FADE_SEC);
    this.current = null;
    const ac = this.ensure();
    if (!ac || !this.master) return;
    this.generation += 1;
    const bus = ac.createGain();
    bus.gain.value = 1;
    bus.connect(this.master);
    const fxBus = ac.createGain();
    fxBus.gain.value = 1;
    fxBus.connect(this.master);
    if (this.spaceIn) {
      const scoreWet = ac.createGain();
      scoreWet.gain.value = 0.74;
      bus.connect(scoreWet);
      scoreWet.connect(this.spaceIn);
      const fxWet = ac.createGain();
      fxWet.gain.value = 0.62;
      fxBus.connect(fxWet);
      fxWet.connect(this.spaceIn);
      this.current = { gen: this.generation, bus, fxBus, nodes: [bus, fxBus, scoreWet, fxWet], sources: [], haltTimer: null };
    } else {
      this.current = { gen: this.generation, bus, fxBus, nodes: [bus, fxBus], sources: [], haltTimer: null };
    }
    this.groups.push(this.current);
    this.fxBus = fxBus;
    this.playing = kind;
  }

  private ensure(): AudioContext | null {
    if (this.ctx && this.master) return this.ctx;
    soundEngine.configure('host');
    const graph = soundEngine.ensureGraph('host');
    if (!graph) return null;
    const master = graph.ctx.createGain();
    master.gain.value = 1;
    master.connect(graph.input);
    const spaceIn = graph.ctx.createGain();
    spaceIn.gain.value = 0.7;
    spaceIn.connect(graph.reverbSend);
    this.ctx = graph.ctx;
    this.master = master;
    this.spaceIn = spaceIn;
    return graph.ctx;
  }

  private track<T extends AudioNode>(node: T, group = this.current): T {
    group?.nodes.push(node);
    return node;
  }

  private trackSource<T extends SourceNode>(node: T, group = this.current): T {
    group?.sources.push(node);
    group?.nodes.push(node);
    return node;
  }

  private out(ac: AudioContext, node: AudioNode, wet = 0.55, group = this.current): void {
    const dest = group?.bus ?? this.current?.bus ?? this.master;
    if (!dest) return;
    node.connect(dest);
  }

  private fxOut(_ac: AudioContext, node: AudioNode, _wet = 0.45): void {
    const dest = this.current?.fxBus ?? this.fxBus;
    if (!dest) return;
    node.connect(dest);
  }

  private startSubBass(ac: AudioContext, freq: number, gain: number): void {
    const osc = this.trackSource(ac.createOscillator());
    const g = this.track(ac.createGain());
    const filter = this.track(ac.createBiquadFilter());
    osc.type = 'sine';
    osc.frequency.value = freq;
    filter.type = 'lowpass';
    filter.frequency.value = 78;
    g.gain.value = 0;
    g.gain.linearRampToValueAtTime(gain, ac.currentTime + 1.8);
    osc.connect(filter);
    filter.connect(g);
    this.out(ac, g, 0.25);
    osc.start();

    const rumble = this.trackSource(ac.createOscillator());
    const rg = this.track(ac.createGain());
    rumble.type = 'triangle';
    rumble.frequency.value = freq * 0.5;
    rg.gain.value = 0;
    rg.gain.linearRampToValueAtTime(gain * 0.45, ac.currentTime + 2.2);
    rumble.connect(rg);
    this.out(ac, rg, 0.15);
    rumble.start();
  }

  private startPad(ac: AudioContext, low: number, high: number, gain: number): void {
    for (const [i, freq] of [low, high].entries()) {
      const osc = this.trackSource(ac.createOscillator());
      const g = this.track(ac.createGain());
      const filter = this.track(ac.createBiquadFilter());
      const pan = this.track(ac.createStereoPanner());
      osc.type = 'triangle';
      osc.frequency.value = cents(freq, i === 0 ? -6 : 7);
      filter.type = 'lowpass';
      filter.frequency.value = 380;
      pan.pan.value = i === 0 ? -0.22 : 0.22;
      g.gain.value = 0;
      g.gain.linearRampToValueAtTime(gain, ac.currentTime + 1.7);
      osc.connect(filter);
      filter.connect(g);
      g.connect(pan);
      this.out(ac, pan, 0.72);
      osc.start();
    }
  }

  private startStringSwell(ac: AudioContext, freqs: number[], gain: number): void {
    freqs.forEach((freq, index) => {
      const osc = this.trackSource(ac.createOscillator());
      const osc2 = this.trackSource(ac.createOscillator());
      const g = this.track(ac.createGain());
      const filter = this.track(ac.createBiquadFilter());
      const pan = this.track(ac.createStereoPanner());
      osc.type = 'sawtooth';
      osc2.type = 'triangle';
      osc.frequency.value = cents(freq, -9);
      osc2.frequency.value = cents(freq * 2, 7);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(280, ac.currentTime);
      filter.frequency.linearRampToValueAtTime(980, ac.currentTime + 3.6);
      pan.pan.value = index % 2 === 0 ? -0.28 : 0.28;
      g.gain.value = 0;
      g.gain.linearRampToValueAtTime(gain, ac.currentTime + 2.1);
      osc.connect(filter);
      osc2.connect(filter);
      filter.connect(g);
      g.connect(pan);
      this.out(ac, pan, 0.78);
      osc.start();
      osc2.start();
    });
  }

  private startHornBed(ac: AudioContext, freqs: number[], gain: number): void {
    freqs.forEach((freq, index) => {
      this.hornVoice(ac, freq, gain, index % 2 === 0 ? -0.18 : 0.18, true);
    });
  }

  private hornVoice(ac: AudioContext, freq: number, gain: number, panValue: number, swell: boolean): void {
    const mix = this.track(ac.createGain());
    const filter = this.track(ac.createBiquadFilter());
    const chorus = this.track(ac.createDelay(0.05));
    const chorusGain = this.track(ac.createGain());
    const pan = this.track(ac.createStereoPanner());
    const lfo = this.trackSource(ac.createOscillator());
    const lfoGain = this.track(ac.createGain());

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(220, ac.currentTime);
    filter.frequency.linearRampToValueAtTime(swell ? 1180 : 860, ac.currentTime + (swell ? 3.2 : 0.4));
    filter.Q.value = 0.7;
    chorus.delayTime.value = 0.018;
    chorusGain.gain.value = 0.28;
    pan.pan.value = panValue;
    mix.gain.value = 0;
    mix.gain.linearRampToValueAtTime(gain, ac.currentTime + (swell ? 1.25 : 0.16));

    for (const [type, detune] of [
      ['sawtooth', -8],
      ['sawtooth', 7],
      ['triangle', 0],
    ] as const) {
      const osc = this.trackSource(ac.createOscillator());
      osc.type = type;
      osc.frequency.value = cents(freq, detune);
      osc.connect(filter);
      osc.start();
    }

    lfo.type = 'sine';
    lfo.frequency.value = 0.18 + Math.abs(panValue) * 0.12;
    lfoGain.gain.value = 0.0045;
    lfo.connect(lfoGain);
    lfoGain.connect(chorus.delayTime);
    lfo.start();

    filter.connect(mix);
    mix.connect(chorus);
    chorus.connect(chorusGain);
    mix.connect(pan);
    chorusGain.connect(pan);
    this.out(ac, pan, 0.68);
  }

  private schedulePulse(ac: AudioContext, gen: number): void {
    if (this.playing !== 'cast' || this.generation !== gen) return;
    const now = ac.currentTime;
    const downbeat = this.pulseStep % 4 === 0;
    this.warDrum(ac, now, downbeat ? 36 : 48, downbeat ? 0.5 : 0.32, downbeat ? 0.34 : 0.18, this.current);
    if (downbeat) this.warDrum(ac, now + 0.12, 52, 0.28, 0.14, this.current);
    this.pulseStep += 1;
    this.pulseTimer = window.setTimeout(() => this.schedulePulse(ac, gen), 720);
  }

  private scheduleMotif(ac: AudioContext, gen: number, step: number): void {
    if (this.playing !== 'cast' || this.generation !== gen) return;
    const notes = [220, 261.6, 196, 174.6, 246.9, 196, 164.8, 220];
    this.hornNote(ac, notes[step % notes.length]!, 1.25, 0.045, this.current);
    this.motifTimer = window.setTimeout(() => this.scheduleMotif(ac, gen, step + 1), 1480);
  }

  private scheduleTension(ac: AudioContext, gen: number, step: number): void {
    if (!this.playing || this.generation !== gen) return;
    const now = ac.currentTime;
    const rise = this.trackSource(ac.createOscillator());
    const g = this.track(ac.createGain());
    const filter = this.track(ac.createBiquadFilter());
    rise.type = 'sawtooth';
    rise.frequency.setValueAtTime(70 + step * 4, now);
    rise.frequency.exponentialRampToValueAtTime(140 + step * 6, now + 2.4);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(180, now);
    filter.frequency.linearRampToValueAtTime(640, now + 2.2);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.03 + Math.min(0.02, step * 0.004), now + 1.6);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 2.6);
    rise.connect(filter);
    filter.connect(g);
    this.out(ac, g, 0.6);
    rise.start(now);
    rise.stop(now + 2.7);
    this.tensionTimer = window.setTimeout(() => this.scheduleTension(ac, gen, step + 1), 3200);
  }

  private warDrum(
    ac: AudioContext,
    when: number,
    freq: number,
    duration: number,
    gain: number,
    group: VoiceGroup | null = null,
  ): void {
    const osc = group ? this.trackSource(ac.createOscillator(), group) : ac.createOscillator();
    const g = group ? this.track(ac.createGain(), group) : ac.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, when);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq * 0.36), when + duration);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(gain, when + 0.016);
    g.gain.exponentialRampToValueAtTime(0.0001, when + duration);
    osc.connect(g);
    if (group) this.out(ac, g, 0.28, group);
    else this.fxOut(ac, g, 0.28);
    osc.start(when);
    osc.stop(when + duration + 0.03);

    const src = group ? this.trackSource(ac.createBufferSource(), group) : ac.createBufferSource();
    src.buffer = noiseBuffer(ac, 0.08);
    const nf = group ? this.track(ac.createBiquadFilter(), group) : ac.createBiquadFilter();
    nf.type = 'lowpass';
    nf.frequency.value = 420;
    const ng = group ? this.track(ac.createGain(), group) : ac.createGain();
    ng.gain.setValueAtTime(0.0001, when);
    ng.gain.exponentialRampToValueAtTime(gain * 0.55, when + 0.006);
    ng.gain.exponentialRampToValueAtTime(0.0001, when + 0.07);
    src.connect(nf);
    nf.connect(ng);
    if (group) this.out(ac, ng, 0.12, group);
    else this.fxOut(ac, ng, 0.12);
    src.start(when);
    src.stop(when + 0.08);
  }

  private hornNote(ac: AudioContext, freq: number, duration: number, gain: number, group: VoiceGroup | null): void {
    const osc = group ? this.trackSource(ac.createOscillator(), group) : ac.createOscillator();
    const osc2 = group ? this.trackSource(ac.createOscillator(), group) : ac.createOscillator();
    const g = group ? this.track(ac.createGain(), group) : ac.createGain();
    const filter = group ? this.track(ac.createBiquadFilter(), group) : ac.createBiquadFilter();
    osc.type = 'sawtooth';
    osc2.type = 'triangle';
    osc.frequency.value = cents(freq, -5);
    osc2.frequency.value = cents(freq, 6);
    filter.type = 'lowpass';
    filter.frequency.value = 700;
    const now = ac.currentTime;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(gain, now + 0.2);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(g);
    if (group) this.out(ac, g, 0.72, group);
    else this.fxOut(ac, g, 0.72);
    osc.start();
    osc2.start();
    osc.stop(now + duration + 0.05);
    osc2.stop(now + duration + 0.05);
  }

  private revealSting(ac: AudioContext, when: number, motif: RevealMotif): void {
    motif.sting.forEach((freq, i) => {
      const osc = ac.createOscillator();
      const osc2 = ac.createOscillator();
      const g = ac.createGain();
      const filter = ac.createBiquadFilter();
      const pan = ac.createStereoPanner();
      osc.type = 'sawtooth';
      osc2.type = 'triangle';
      osc.frequency.value = cents(freq, -6);
      osc2.frequency.value = cents(freq, 5);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(480, when);
      filter.frequency.linearRampToValueAtTime(1100, when + 0.28);
      pan.pan.value = motif.pan;
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(0.055 - i * 0.008, when + 0.08 + i * 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, when + 1.15 + i * 0.08);
      osc.connect(filter);
      osc2.connect(filter);
      filter.connect(g);
      g.connect(pan);
      this.fxOut(ac, pan, 0.7);
      osc.start(when);
      osc2.start(when);
      osc.stop(when + 1.3);
      osc2.stop(when + 1.3);
    });

    const bass = ac.createOscillator();
    const bg = ac.createGain();
    bass.type = 'sine';
    bass.frequency.setValueAtTime(motif.bass, when);
    bass.frequency.exponentialRampToValueAtTime(motif.bass * 0.7, when + 0.7);
    bg.gain.setValueAtTime(0.0001, when);
    bg.gain.exponentialRampToValueAtTime(0.16, when + 0.03);
    bg.gain.exponentialRampToValueAtTime(0.0001, when + 0.85);
    bass.connect(bg);
    this.fxOut(ac, bg, 0.2);
    bass.start(when);
    bass.stop(when + 0.9);
  }

  private whoosh(ac: AudioContext, when: number, panValue: number): void {
    const src = ac.createBufferSource();
    src.buffer = noiseBuffer(ac, 0.5);
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(240, when);
    filter.frequency.exponentialRampToValueAtTime(1900, when + 0.3);
    filter.Q.value = 0.85;
    const g = ac.createGain();
    const pan = ac.createStereoPanner();
    pan.pan.value = panValue;
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(0.1, when + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 0.46);
    src.connect(filter);
    filter.connect(g);
    g.connect(pan);
    this.fxOut(ac, pan, 0.42);
    src.start(when);
    src.stop(when + 0.5);
  }

  private cannonBoom(ac: AudioContext, when: number, motif: RevealMotif): void {
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(motif.drum + 52, when);
    osc.frequency.exponentialRampToValueAtTime(22, when + 1.25);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(0.62, when + 0.018);
    g.gain.exponentialRampToValueAtTime(0.0001, when + 1.45);
    osc.connect(g);
    this.fxOut(ac, g, 0.46);
    osc.start(when);
    osc.stop(when + 1.5);

    const sub = ac.createOscillator();
    const sg = ac.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(38, when);
    sub.frequency.exponentialRampToValueAtTime(18, when + 1.4);
    sg.gain.setValueAtTime(0.0001, when);
    sg.gain.exponentialRampToValueAtTime(0.34, when + 0.02);
    sg.gain.exponentialRampToValueAtTime(0.0001, when + 1.5);
    sub.connect(sg);
    this.fxOut(ac, sg, 0.28);
    sub.start(when);
    sub.stop(when + 1.55);

    const src = ac.createBufferSource();
    src.buffer = noiseBuffer(ac, 0.9);
    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, when);
    filter.frequency.exponentialRampToValueAtTime(90, when + 0.75);
    const ng = ac.createGain();
    ng.gain.setValueAtTime(0.0001, when);
    ng.gain.exponentialRampToValueAtTime(0.34, when + 0.012);
    ng.gain.exponentialRampToValueAtTime(0.0001, when + 0.85);
    src.connect(filter);
    filter.connect(ng);
    this.fxOut(ac, ng, 0.32);
    src.start(when);
    src.stop(when + 0.9);
  }

  private solemnChord(ac: AudioContext, when: number, motif: RevealMotif): void {
    for (const freq of [motif.bass, motif.root, motif.fifth, motif.third * 2]) {
      const osc = ac.createOscillator();
      const osc2 = ac.createOscillator();
      const g = ac.createGain();
      const filter = ac.createBiquadFilter();
      osc.type = 'triangle';
      osc2.type = 'sawtooth';
      osc.frequency.value = freq;
      osc2.frequency.value = cents(freq, 4);
      filter.type = 'lowpass';
      filter.frequency.value = 820;
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(0.06, when + 0.24);
      g.gain.exponentialRampToValueAtTime(0.0001, when + 2.3);
      osc.connect(filter);
      osc2.connect(filter);
      filter.connect(g);
      this.fxOut(ac, g, 0.78);
      osc.start(when);
      osc2.start(when);
      osc.stop(when + 2.35);
      osc2.stop(when + 2.35);
    }
  }

  private fadeFx(seconds: number): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const group of this.groups) {
      try {
        group.fxBus.gain.cancelScheduledValues(now);
        group.fxBus.gain.setValueAtTime(Math.max(0.0001, group.fxBus.gain.value), now);
        group.fxBus.gain.exponentialRampToValueAtTime(0.0001, now + seconds);
      } catch {
        // FX bus may already be disconnected.
      }
    }
  }

  private releaseGroup(group: VoiceGroup | null, seconds: number): void {
    if (!group || !this.ctx) return;
    const now = this.ctx.currentTime;
    try {
      group.bus.gain.cancelScheduledValues(now);
      group.bus.gain.setValueAtTime(Math.max(0.0001, group.bus.gain.value), now);
      group.bus.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.04, seconds));
      group.fxBus.gain.cancelScheduledValues(now);
      group.fxBus.gain.setValueAtTime(Math.max(0.0001, group.fxBus.gain.value), now);
      group.fxBus.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.04, seconds));
    } catch {
      // Gain may already be disconnected.
    }
    if (group.haltTimer != null) window.clearTimeout(group.haltTimer);
    const gen = group.gen;
    const waitMs = Math.max(40, seconds * 1000 + 90);
    group.haltTimer = window.setTimeout(() => this.haltGroup(gen), waitMs);
  }

  private haltGroup(gen: number): void {
    const index = this.groups.findIndex((group) => group.gen === gen);
    if (index < 0) return;
    const [group] = this.groups.splice(index, 1);
    if (!group) return;
    if (group.haltTimer != null) {
      window.clearTimeout(group.haltTimer);
      group.haltTimer = null;
    }
    for (const source of group.sources) {
      try {
        source.stop();
      } catch {
        // Source may already be stopped.
      }
    }
    for (const node of group.nodes) {
      try {
        node.disconnect();
      } catch {
        // Node may already be disconnected.
      }
    }
  }

  private clearScoreTimers(): void {
    if (this.pulseTimer != null) {
      window.clearTimeout(this.pulseTimer);
      this.pulseTimer = null;
    }
    if (this.motifTimer != null) {
      window.clearTimeout(this.motifTimer);
      this.motifTimer = null;
    }
    if (this.tensionTimer != null) {
      window.clearTimeout(this.tensionTimer);
      this.tensionTimer = null;
    }
  }
}

export const cinematicAudio = new CinematicAudio();

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export const CINEMATIC_FADE_OUT_MS = Math.round(FADE_OUT_SEC * 1000);
