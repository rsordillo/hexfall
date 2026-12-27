import { recordVoice } from './adventureSynth.js';
import type { ScoreCue, ScoreState } from './scoreCue.js';
import { cents, noiseBuffer, soundEngine } from './soundEngine.js';

export const SCORE_GAIN_CEILING = 0.16;
export const SCORE_BUS_CEILING = 0.72;
export const SCORE_CROSSFADE_SEC = 0.85;

type SourceNode = OscillatorNode | AudioBufferSourceNode;

interface ScoreSession {
  gen: number;
  cue: ScoreCue;
  bus: GainNode;
  wet: GainNode;
  sources: SourceNode[];
  nodes: AudioNode[];
  stopped: boolean;
  haltTimer: number | null;
}

export interface ScoreSnapshot {
  cue: ScoreCue;
  playing: boolean;
  intensity: number;
  tension: number;
  muted: boolean;
  voiceCount: number;
}

const gainLog: number[] = [];

export function recordedScoreGains(): readonly number[] {
  return gainLog;
}

export function resetScoreGainLog(): void {
  gainLog.length = 0;
}

function clampGain(value: number): number {
  const next = Math.max(0.0001, Math.min(SCORE_GAIN_CEILING, value));
  gainLog.push(next);
  return next;
}

function lowpass(ac: AudioContext, freq: number, q = 0.7): BiquadFilterNode {
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = freq;
  filter.Q.value = q;
  return filter;
}

class ScoreEngine {
  private session: ScoreSession | null = null;
  private fading: ScoreSession[] = [];
  private generation = 0;
  private pumpTimer: number | null = null;
  private nextNoteTime = 0;
  private step = 0;
  private intensity = 0;
  private tension = 0;
  private cue: ScoreCue = 'silence';
  private showdownStartedAt = 0;
  private startedAt = 0;

  snapshot(): ScoreSnapshot {
    return {
      cue: this.cue,
      playing: Boolean(this.session && !this.session.stopped),
      intensity: this.liveIntensity(),
      tension: this.tension,
      muted: soundEngine.isMuted(),
      voiceCount: this.session?.sources.length ?? 0,
    };
  }

  sync(state: ScoreState): void {
    this.intensity = state.intensity;
    this.tension = state.tension;
    if (state.cue === 'silence' || soundEngine.isMuted()) {
      this.stop();
      this.cue = 'silence';
      return;
    }
    if (this.session && !this.session.stopped && this.session.cue === state.cue) {
      this.cue = state.cue;
      this.rampBus(this.session, this.busLevel());
      return;
    }
    this.startCue(state.cue);
  }

  stop(fadeSec = SCORE_CROSSFADE_SEC): void {
    this.clearPump();
    if (this.session) {
      this.releaseSession(this.session, fadeSec);
      this.session = null;
    }
    this.cue = 'silence';
  }

  resetForTests(): void {
    this.clearPump();
    const sessions = [...this.fading];
    if (this.session) sessions.push(this.session);
    for (const session of sessions) this.haltSession(session);
    this.session = null;
    this.fading = [];
    this.cue = 'silence';
    this.intensity = 0;
    this.tension = 0;
    this.step = 0;
    this.nextNoteTime = 0;
    this.showdownStartedAt = 0;
    this.startedAt = 0;
    resetScoreGainLog();
  }

  private liveIntensity(): number {
    if (this.cue !== 'showdown') return this.intensity;
    const graph = soundEngine.ensureGraph();
    const now = graph?.ctx.currentTime ?? 0;
    const elapsed = Math.max(0, now - this.showdownStartedAt);
    return Math.max(this.intensity, Math.min(1, 0.52 + elapsed / 72 * 0.48));
  }

  private busLevel(): number {
    const role = soundEngine.intensity();
    return Math.min(SCORE_BUS_CEILING, (0.38 + this.liveIntensity() * 0.32) * role);
  }

  private startCue(cue: ScoreCue): void {
    soundEngine.unlock();
    const graph = soundEngine.ensureGraph();
    if (!graph || soundEngine.isMuted()) {
      this.stop(0.08);
      return;
    }
    const { ctx } = graph;
    this.clearPump();
    if (this.session) this.releaseSession(this.session, SCORE_CROSSFADE_SEC);
    this.generation += 1;
    const bus = ctx.createGain();
    bus.gain.value = 0.0001;
    bus.connect(graph.input);
    const wet = ctx.createGain();
    wet.gain.value = cue === 'showdown' ? 0.78 : cue === 'lobby' ? 0.42 : 0.58;
    bus.connect(wet);
    wet.connect(graph.reverbSend);
    const session: ScoreSession = {
      gen: this.generation,
      cue,
      bus,
      wet,
      sources: [],
      nodes: [bus, wet],
      stopped: false,
      haltTimer: null,
    };
    this.session = session;
    this.cue = cue;
    this.step = 0;
    this.startedAt = ctx.currentTime;
    this.showdownStartedAt = cue === 'showdown' ? ctx.currentTime : 0;
    this.nextNoteTime = ctx.currentTime + 0.04;
    this.fadeIn(session, this.busLevel());
    this.startBeds(session, ctx, cue);
    this.pump();
  }

  private startBeds(session: ScoreSession, ac: AudioContext, cue: ScoreCue): void {
    if (cue === 'lobby') {
      this.drone(session, ac, 36.7, 0.07, 90);
      this.organVoice(session, ac, 73.4, 0.028, 0.9, 420);
      return;
    }
    if (cue === 'showdown') {
      this.drone(session, ac, 32.7, 0.11, 80);
      this.organPedal(session, ac, 32.7, 0.09);
      for (const freq of [65.4, 98, 130.8, 155.6]) {
        this.organVoice(session, ac, freq, 0.03, 1.4, 760);
      }
      return;
    }
    if (cue === 'collapse') {
      this.drone(session, ac, 29.1, 0.12, 86);
      this.stringBed(session, ac, [58.3, 87.3, 116.5, 146.8], 0.03);
      this.brassBed(session, ac, [58.3, 73.4, 87.3], 0.028);
      return;
    }
    if (cue === 'combat' || cue === 'lineup') {
      this.drone(session, ac, 36.7, 0.1, 92);
      this.stringBed(session, ac, [73.4, 110, 146.8, 174.6], 0.028);
      this.brassBed(session, ac, [73.4, 92.5, 110], 0.03);
      return;
    }
    const dark = cue === 'board-tension';
    this.drone(session, ac, dark ? 32.7 : 36.7, dark ? 0.1 : 0.08, 88);
    this.stringBed(session, ac, dark ? [65.4, 98, 130.8, 155.6] : [73.4, 110, 130.8, 164.8], dark ? 0.032 : 0.026);
    this.brassBed(session, ac, dark ? [65.4, 82.4, 98] : [73.4, 98, 110], dark ? 0.026 : 0.02);
  }

  private pump = (): void => {
    const session = this.session;
    const graph = soundEngine.ensureGraph();
    if (!session || session.stopped || !graph || soundEngine.isMuted()) {
      this.clearPump();
      return;
    }
    const { ctx } = graph;
    const stepDur = this.stepDuration();
    while (this.nextNoteTime < ctx.currentTime + 0.14) {
      this.playStep(session, ctx, this.nextNoteTime, this.step);
      this.nextNoteTime += stepDur;
      this.step += 1;
    }
    this.rampBus(session, this.busLevel());
    if (typeof window !== 'undefined') {
      this.pumpTimer = window.setTimeout(this.pump, 28);
    }
  };

  private stepDuration(): number {
    switch (this.cue) {
      case 'showdown':
        return 0.125;
      case 'combat':
        return 0.119;
      case 'lineup':
        return 0.139;
      case 'collapse':
        return 0.227;
      case 'board-tension':
        return 0.179;
      case 'lobby':
        return 0.5;
      default:
        return 0.208;
    }
  }

  private playStep(session: ScoreSession, ac: AudioContext, when: number, step: number): void {
    const intensity = this.liveIntensity();
    switch (session.cue) {
      case 'lobby':
        if (step % 8 === 0) this.swellChord(session, ac, when, [73.4, 110, 146.8], 3.4, 0.03);
        break;
      case 'explore':
        this.playExplore(session, ac, when, step, intensity);
        break;
      case 'board-tension':
        this.playBoardTension(session, ac, when, step, intensity);
        break;
      case 'lineup':
        this.playLineup(session, ac, when, step, intensity);
        break;
      case 'combat':
        this.playCombat(session, ac, when, step, intensity);
        break;
      case 'collapse':
        this.playCollapse(session, ac, when, step, intensity);
        break;
      case 'showdown':
        this.playShowdown(session, ac, when, step, intensity);
        break;
      default:
        break;
    }
  }

  private playExplore(session: ScoreSession, ac: AudioContext, when: number, step: number, intensity: number): void {
    const motif = [146.8, 174.6, 164.8, 130.8, 146.8, 196, 174.6, 130.8];
    if (step % 4 === 0) this.timpani(session, ac, when, 42, 0.42, 0.07 + intensity * 0.03);
    if (step % 8 === 2) this.hornStab(session, ac, when, motif[Math.floor(step / 8) % motif.length]!, 0.7, 0.034);
    if (step % 16 === 0) this.swellChord(session, ac, when, [73.4, 87.3, 110, 146.8], 3.1, 0.032 + this.tension * 0.012);
    if (this.tension > 0.28 && step % 8 === 6) this.timpani(session, ac, when, 36, 0.5, 0.08);
  }

  private playBoardTension(session: ScoreSession, ac: AudioContext, when: number, step: number, intensity: number): void {
    const ostinato = [73.4, 87.3, 98, 87.3, 73.4, 110, 98, 82.4];
    this.pluck(session, ac, when, ostinato[step % ostinato.length]!, 0.028 + intensity * 0.01);
    if (step % 4 === 0) this.timpani(session, ac, when, step % 8 === 0 ? 36 : 44, 0.4, 0.09 + intensity * 0.03);
    if (step % 8 === 0) this.swellChord(session, ac, when, [65.4, 77.8, 98, 130.8], 2.4, 0.036);
    if (step % 16 === 12) this.braam(session, ac, when, 0.07 + this.tension * 0.03);
  }

  private playLineup(session: ScoreSession, ac: AudioContext, when: number, step: number, intensity: number): void {
    const ostinato = [110, 130.8, 146.8, 130.8, 164.8, 146.8, 130.8, 123.5];
    this.pluck(session, ac, when, ostinato[step % ostinato.length]!, 0.03);
    if (step % 2 === 0) this.timpani(session, ac, when, step % 4 === 0 ? 40 : 50, 0.28, 0.08 + intensity * 0.03);
    if (step % 8 === 0) this.hornStab(session, ac, when, 146.8, 0.55, 0.05);
    if (step % 8 === 4) this.hornStab(session, ac, when, 174.6, 0.42, 0.044);
    if (step % 16 === 0) this.swellChord(session, ac, when, [73.4, 110, 146.8, 185], 1.8, 0.04);
  }

  private playCombat(session: ScoreSession, ac: AudioContext, when: number, step: number, intensity: number): void {
    const ostinato = [146.8, 146.8, 174.6, 130.8, 196, 174.6, 146.8, 110];
    this.pluck(session, ac, when, ostinato[step % ostinato.length]!, 0.032 + intensity * 0.008);
    this.timpani(session, ac, when, step % 4 === 0 ? 38 : 52, 0.22, step % 4 === 0 ? 0.1 : 0.055);
    if (step % 8 === 0) this.hornStab(session, ac, when, 164.8, 0.38, 0.052);
    if (step % 8 === 3) this.hornStab(session, ac, when, 196, 0.28, 0.04);
    if (step % 16 === 0) this.braam(session, ac, when, 0.08);
    if (step % 16 === 8) this.swellChord(session, ac, when, [73.4, 92.5, 110, 146.8], 1.5, 0.038);
  }

  private playCollapse(session: ScoreSession, ac: AudioContext, when: number, step: number, intensity: number): void {
    if (step % 4 === 0) this.timpani(session, ac, when, 32, 0.7, 0.12 + intensity * 0.03);
    if (step % 8 === 0) this.braam(session, ac, when, 0.1);
    if (step % 8 === 4) this.swellChord(session, ac, when, [58.3, 69.3, 87.3, 116.5], 2.2, 0.04);
    if (step % 2 === 1) this.tick(session, ac, when, 0.018, 980);
    if (step % 16 === 10) this.hornStab(session, ac, when, 82.4, 1.1, 0.046);
  }

  private playShowdown(session: ScoreSession, ac: AudioContext, when: number, step: number, intensity: number): void {
    this.tick(session, ac, when, 0.016 + intensity * 0.014, 1400 + intensity * 400);
    if (step % 2 === 0) this.organPulse(session, ac, when, this.showdownArp(step), 0.11, 0.02 + intensity * 0.012);
    if (step % 16 === 0) {
      const chords = [
        [65.4, 98, 130.8, 155.6],
        [58.3, 87.3, 116.5, 146.8],
        [73.4, 110, 146.8, 174.6],
        [61.7, 92.5, 123.5, 155.6],
      ];
      this.organCluster(session, ac, chords[Math.floor(step / 16) % chords.length]!, 0.03 + intensity * 0.016, when, 2.05);
    }
    if (intensity > 0.62 && step % 8 === 0) this.timpani(session, ac, when, 34, 0.62, 0.08 + intensity * 0.04);
    if (intensity > 0.74 && step % 16 === 8) this.taiko(session, ac, when, 40, 0.5, 0.09 + intensity * 0.03);
    if (intensity > 0.84 && step % 16 === 0) this.braam(session, ac, when, 0.07 + intensity * 0.03);
    if (intensity > 0.9 && step % 4 === 0) this.hornStab(session, ac, when, 98, 0.7, 0.036);
  }

  private showdownArp(step: number): number {
    const notes = [130.8, 155.6, 196, 233.1, 196, 155.6, 146.8, 174.6];
    return notes[Math.floor(step / 2) % notes.length]!;
  }

  private drone(session: ScoreSession, ac: AudioContext, freq: number, gain: number, filterHz: number): void {
    const osc = this.trackSource(session, ac.createOscillator());
    const osc2 = this.trackSource(session, ac.createOscillator());
    const filter = this.track(session, lowpass(ac, filterHz, 0.8));
    const amp = this.track(session, ac.createGain());
    osc.type = 'sine';
    osc2.type = 'triangle';
    osc.frequency.value = freq;
    osc2.frequency.value = cents(freq * 1.5, -7);
    amp.gain.value = clampGain(gain);
    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(amp);
    amp.connect(session.bus);
    osc.start();
    osc2.start();
    recordVoice({ kind: 'oscillator', wave: 'sine', filtered: true, peakHz: freq });
    recordVoice({ kind: 'oscillator', wave: 'triangle', filtered: true, peakHz: freq * 1.5 });
  }

  private stringBed(session: ScoreSession, ac: AudioContext, freqs: number[], gain: number): void {
    freqs.forEach((freq, index) => {
      const osc = this.trackSource(session, ac.createOscillator());
      const filter = this.track(session, lowpass(ac, 520, 0.75));
      const amp = this.track(session, ac.createGain());
      osc.type = 'triangle';
      osc.frequency.value = cents(freq, index % 2 === 0 ? -8 : 7);
      amp.gain.setValueAtTime(0.0001, ac.currentTime);
      amp.gain.exponentialRampToValueAtTime(clampGain(gain), ac.currentTime + 1.4);
      osc.connect(filter);
      filter.connect(amp);
      amp.connect(session.bus);
      osc.start();
      recordVoice({ kind: 'oscillator', wave: 'triangle', filtered: true, peakHz: freq });
    });
  }

  private brassBed(session: ScoreSession, ac: AudioContext, freqs: number[], gain: number): void {
    freqs.forEach((freq, index) => {
      const brass = this.trackSource(session, ac.createOscillator());
      const body = this.trackSource(session, ac.createOscillator());
      const filter = this.track(session, lowpass(ac, 280, 0.85));
      filter.frequency.setValueAtTime(220, ac.currentTime);
      filter.frequency.linearRampToValueAtTime(640, ac.currentTime + 2.4);
      const amp = this.track(session, ac.createGain());
      brass.type = 'sawtooth';
      body.type = 'triangle';
      brass.frequency.value = cents(freq, index % 2 === 0 ? -6 : 5);
      body.frequency.value = freq;
      const brassGain = this.track(session, ac.createGain());
      brassGain.gain.value = 0.18;
      const bodyGain = this.track(session, ac.createGain());
      bodyGain.gain.value = 0.7;
      amp.gain.setValueAtTime(0.0001, ac.currentTime);
      amp.gain.exponentialRampToValueAtTime(clampGain(gain), ac.currentTime + 1.6);
      brass.connect(brassGain);
      body.connect(bodyGain);
      brassGain.connect(filter);
      bodyGain.connect(filter);
      filter.connect(amp);
      amp.connect(session.bus);
      brass.start();
      body.start();
      recordVoice({ kind: 'oscillator', wave: 'sawtooth', filtered: true, peakHz: freq });
      recordVoice({ kind: 'oscillator', wave: 'triangle', filtered: true, peakHz: freq });
    });
  }

  private organPedal(session: ScoreSession, ac: AudioContext, freq: number, gain: number): void {
    this.organVoice(session, ac, freq, gain, 1.8, 140);
    this.organVoice(session, ac, freq * 0.5, gain * 0.7, 2.1, 90);
  }

  private organCluster(
    session: ScoreSession,
    ac: AudioContext,
    freqs: number[],
    gain: number,
    when?: number,
    duration?: number,
  ): void {
    freqs.forEach((freq, index) => {
      this.organVoice(session, ac, freq, gain * (1 - index * 0.08), 1.15, 780, when, duration);
      this.organVoice(session, ac, freq * 2, gain * 0.28, 0.9, 1200, when, duration);
    });
  }

  private organVoice(
    session: ScoreSession,
    ac: AudioContext,
    freq: number,
    gain: number,
    attack: number,
    filterHz: number,
    when?: number,
    duration?: number,
  ): void {
    const start = when ?? ac.currentTime;
    const ranks: Array<[OscillatorType, number, number]> = [
      ['sine', freq, 0.55],
      ['triangle', cents(freq, -9), 0.28],
      ['sine', freq * 2, 0.22],
      ['triangle', cents(freq * 3, 6), 0.1],
      ['sine', freq * 4, 0.06],
    ];
    const filter = this.track(session, lowpass(ac, filterHz, 0.7));
    const amp = this.track(session, ac.createGain());
    const peak = clampGain(gain);
    amp.gain.setValueAtTime(0.0001, start);
    amp.gain.exponentialRampToValueAtTime(peak, start + Math.max(0.08, attack));
    if (duration) {
      amp.gain.setValueAtTime(peak, start + attack + duration * 0.45);
      amp.gain.exponentialRampToValueAtTime(0.0001, start + attack + duration);
    }
    for (const [wave, rankFreq, mix] of ranks) {
      const osc = this.trackSource(session, ac.createOscillator());
      const g = this.track(session, ac.createGain());
      osc.type = wave;
      osc.frequency.value = rankFreq;
      g.gain.value = mix;
      osc.connect(g);
      g.connect(filter);
      osc.start(start);
      if (duration) osc.stop(start + attack + duration + 0.08);
      recordVoice({ kind: 'oscillator', wave, filtered: true, peakHz: rankFreq });
    }
    filter.connect(amp);
    amp.connect(session.bus);
  }

  private organPulse(session: ScoreSession, ac: AudioContext, when: number, freq: number, duration: number, gain: number): void {
    this.organVoice(session, ac, freq, gain, 0.03, 980, when, duration);
  }

  private swellChord(session: ScoreSession, ac: AudioContext, when: number, freqs: number[], duration: number, gain: number): void {
    freqs.forEach((freq, index) => {
      this.tone(session, ac, when + index * 0.03, freq, duration, gain * (1 - index * 0.08), 'triangle', 720, 0.28);
    });
  }

  private hornStab(session: ScoreSession, ac: AudioContext, when: number, freq: number, duration: number, gain: number): void {
    const brass = this.trackSource(session, ac.createOscillator());
    const body = this.trackSource(session, ac.createOscillator());
    const filter = this.track(session, lowpass(ac, 260, 0.85));
    filter.frequency.setValueAtTime(240, when);
    filter.frequency.linearRampToValueAtTime(760, when + Math.min(0.22, duration * 0.4));
    const amp = this.track(session, ac.createGain());
    const peak = clampGain(gain);
    brass.type = 'sawtooth';
    body.type = 'triangle';
    brass.frequency.value = cents(freq, -5);
    body.frequency.value = freq;
    const brassGain = this.track(session, ac.createGain());
    brassGain.gain.value = 0.2;
    amp.gain.setValueAtTime(0.0001, when);
    amp.gain.exponentialRampToValueAtTime(peak, when + 0.03);
    amp.gain.exponentialRampToValueAtTime(0.0001, when + duration);
    brass.connect(brassGain);
    brassGain.connect(filter);
    body.connect(filter);
    filter.connect(amp);
    amp.connect(session.bus);
    brass.start(when);
    body.start(when);
    brass.stop(when + duration + 0.05);
    body.stop(when + duration + 0.05);
    recordVoice({ kind: 'oscillator', wave: 'sawtooth', filtered: true, peakHz: freq });
    recordVoice({ kind: 'oscillator', wave: 'triangle', filtered: true, peakHz: freq });
  }

  private braam(session: ScoreSession, ac: AudioContext, when: number, gain: number): void {
    this.tone(session, ac, when, 36.7, 1.35, gain, 'sine', 120, 0.02);
    this.tone(session, ac, when, 55, 1.2, gain * 0.55, 'triangle', 180, 0.04);
    this.hornStab(session, ac, when + 0.02, 73.4, 1.15, gain * 0.45);
    this.noiseHit(session, ac, when, 0.55, gain * 0.4, 280);
  }

  private timpani(session: ScoreSession, ac: AudioContext, when: number, freq: number, duration: number, gain: number): void {
    this.tone(session, ac, when, freq, duration, gain, 'sine', 200, 0.012, freq * 0.36);
    this.noiseHit(session, ac, when, Math.min(0.1, duration * 0.3), gain * 0.35, 260);
  }

  private taiko(session: ScoreSession, ac: AudioContext, when: number, freq: number, duration: number, gain: number): void {
    this.tone(session, ac, when, freq, duration, gain, 'sine', 180, 0.01, freq * 0.32);
    this.noiseHit(session, ac, when, 0.09, gain * 0.4, 220);
  }

  private pluck(session: ScoreSession, ac: AudioContext, when: number, freq: number, gain: number): void {
    this.tone(session, ac, when, freq, 0.16, gain, 'triangle', 880, 0.008, freq * 0.94);
  }

  private tick(session: ScoreSession, ac: AudioContext, when: number, gain: number, freq: number): void {
    this.tone(session, ac, when, freq, 0.035, gain, 'triangle', 2200, 0.002);
    this.noiseHit(session, ac, when, 0.028, gain * 0.7, 2400);
  }

  private tone(
    session: ScoreSession,
    ac: AudioContext,
    when: number,
    freq: number,
    duration: number,
    gain: number,
    wave: 'sine' | 'triangle',
    filterHz: number,
    attack: number,
    endFreq?: number,
  ): void {
    const osc = this.trackSource(session, ac.createOscillator());
    const filter = this.track(session, lowpass(ac, filterHz, 0.7));
    const amp = this.track(session, ac.createGain());
    const peak = clampGain(gain);
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, when);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), when + duration);
    amp.gain.setValueAtTime(0.0001, when);
    amp.gain.exponentialRampToValueAtTime(peak, when + Math.max(0.006, attack));
    amp.gain.exponentialRampToValueAtTime(0.0001, when + duration);
    osc.connect(filter);
    filter.connect(amp);
    amp.connect(session.bus);
    osc.start(when);
    osc.stop(when + duration + 0.04);
    recordVoice({ kind: 'oscillator', wave, filtered: true, peakHz: freq });
  }

  private noiseHit(session: ScoreSession, ac: AudioContext, when: number, duration: number, gain: number, freq: number): void {
    const src = this.trackSource(session, ac.createBufferSource());
    src.buffer = noiseBuffer(ac, duration);
    const filter = this.track(session, lowpass(ac, freq, 0.65));
    const amp = this.track(session, ac.createGain());
    const peak = clampGain(gain);
    amp.gain.setValueAtTime(0.0001, when);
    amp.gain.exponentialRampToValueAtTime(peak, when + 0.004);
    amp.gain.exponentialRampToValueAtTime(0.0001, when + duration);
    src.connect(filter);
    filter.connect(amp);
    amp.connect(session.bus);
    src.start(when);
    src.stop(when + duration + 0.02);
    recordVoice({ kind: 'noise', filtered: true, peakHz: freq });
  }

  private fadeIn(session: ScoreSession, target: number): void {
    const graph = soundEngine.ensureGraph();
    const now = graph?.ctx.currentTime ?? 0;
    session.bus.gain.cancelScheduledValues(now);
    session.bus.gain.setValueAtTime(0.0001, now);
    session.bus.gain.exponentialRampToValueAtTime(Math.max(0.0002, target), now + 0.55);
  }

  private rampBus(session: ScoreSession, target: number): void {
    const graph = soundEngine.ensureGraph();
    if (!graph || session.stopped) return;
    const now = graph.ctx.currentTime;
    try {
      session.bus.gain.setTargetAtTime(Math.max(0.0002, target), now, 0.18);
    } catch {
      session.bus.gain.value = target;
    }
  }

  private releaseSession(session: ScoreSession, fadeSec: number): void {
    if (session.stopped) return;
    session.stopped = true;
    const graph = soundEngine.ensureGraph();
    const now = graph?.ctx.currentTime ?? 0;
    try {
      session.bus.gain.cancelScheduledValues(now);
      session.bus.gain.setValueAtTime(Math.max(0.0001, session.bus.gain.value || 0.0001), now);
      session.bus.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.03, fadeSec));
    } catch {
      try {
        session.bus.gain.value = 0;
      } catch {
        // Bus may already be disconnected.
      }
    }
    this.fading.push(session);
    const waitMs = Math.ceil((Math.max(0.03, fadeSec) + 0.06) * 1000);
    if (typeof window !== 'undefined') {
      session.haltTimer = window.setTimeout(() => this.haltSession(session), waitMs);
    } else {
      this.haltSession(session);
    }
  }

  private haltSession(session: ScoreSession): void {
    if (session.haltTimer != null && typeof window !== 'undefined') {
      window.clearTimeout(session.haltTimer);
      session.haltTimer = null;
    }
    for (const source of session.sources) {
      try {
        source.stop();
      } catch {
        // Source may already have stopped.
      }
    }
    for (const node of session.nodes) {
      try {
        node.disconnect();
      } catch {
        // Node may already be disconnected.
      }
    }
    this.fading = this.fading.filter((entry) => entry !== session);
  }

  private track<T extends AudioNode>(session: ScoreSession, node: T): T {
    session.nodes.push(node);
    return node;
  }

  private trackSource<T extends SourceNode>(session: ScoreSession, source: T): T {
    session.sources.push(source);
    session.nodes.push(source);
    return source;
  }

  private clearPump(): void {
    if (this.pumpTimer != null && typeof window !== 'undefined') {
      window.clearTimeout(this.pumpTimer);
      this.pumpTimer = null;
    }
  }
}

export const scoreEngine = new ScoreEngine();

export function stopScore(): void {
  scoreEngine.stop();
}
