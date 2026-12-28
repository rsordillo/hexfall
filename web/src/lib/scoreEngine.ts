import { MUSIC_TRACKS, musicVolumeForCue, trackForCue, type MusicTrackId } from './audioCatalog.js';
import type { ScoreCue, ScoreState } from './scoreCue.js';
import { createMedia, playMedia, setMediaVolume, soundEngine } from './soundEngine.js';

export const SCORE_GAIN_CEILING = 0.58;
export const SCORE_BUS_CEILING = 0.72;
export const SCORE_CROSSFADE_SEC = 0.85;

export interface ScoreSnapshot {
  cue: ScoreCue;
  playing: boolean;
  intensity: number;
  tension: number;
  muted: boolean;
  track: MusicTrackId | null;
  fading: boolean;
  voiceCount: number;
}

interface Deck {
  audio: HTMLAudioElement;
  track: MusicTrackId;
}

const musicLog: MusicTrackId[] = [];

export function recordedMusic(): readonly MusicTrackId[] {
  return musicLog;
}

export function resetMusicLog(): void {
  musicLog.length = 0;
}

function clampVolume(value: number): number {
  return Math.max(0, Math.min(SCORE_GAIN_CEILING, value));
}

class ScoreEngine {
  private decks: Deck[] = [];
  private fadingDecks: Deck[] = [];
  private cue: ScoreCue = 'silence';
  private track: MusicTrackId | null = null;
  private intensity = 0;
  private tension = 0;
  private fadeTimer: number | null = null;
  private fading = false;
  private fadeTarget = 0;
  private fadeStartTarget = 0;
  private pendingResume = false;
  private lastState: ScoreState | null = null;
  private preloaded = new Map<string, HTMLAudioElement>();

  constructor() {
    soundEngine.onMuteChange((muted) => {
      if (muted) this.stop(0.08);
      else if (this.lastState) this.sync(this.lastState);
    });
    soundEngine.onDuckChange(() => this.applyLiveVolume());
    soundEngine.onVolumeChange(() => this.applyLiveVolume());
  }

  snapshot(): ScoreSnapshot {
    return {
      cue: this.cue,
      playing: this.decks.some((deck) => !deck.audio.paused),
      intensity: this.intensity,
      tension: this.tension,
      muted: soundEngine.isMuted(),
      track: this.track,
      fading: this.fading,
      voiceCount: this.decks.length,
    };
  }

  preload(): void {
    for (const src of Object.values(MUSIC_TRACKS)) {
      if (this.preloaded.has(src)) continue;
      const audio = createMedia(src);
      if (!audio) continue;
      this.preloaded.set(src, audio);
      try {
        audio.load();
      } catch {
        // Ignore preload failures.
      }
    }
  }

  sync(state: ScoreState): void {
    this.lastState = state;
    this.intensity = state.intensity;
    this.tension = state.tension;
    if (state.cue === 'silence' || soundEngine.isMuted()) {
      this.stop();
      this.cue = 'silence';
      this.track = null;
      return;
    }
    const nextTrack = trackForCue(state.cue);
    if (!nextTrack) {
      this.stop();
      return;
    }
    this.cue = state.cue;
    if (this.track === nextTrack && this.decks.length) {
      this.applyLiveVolume();
      this.resumeDecks();
      return;
    }
    this.crossfadeTo(nextTrack, state);
  }

  resumeIfNeeded(): void {
    if (!this.pendingResume || soundEngine.isMuted() || this.cue === 'silence') return;
    this.resumeDecks();
  }

  stop(_fadeSec = SCORE_CROSSFADE_SEC): void {
    this.clearFade();
    const decks = [...this.decks.splice(0, this.decks.length), ...this.fadingDecks.splice(0, this.fadingDecks.length)];
    this.track = null;
    this.cue = 'silence';
    this.fading = false;
    this.pendingResume = false;
    for (const deck of decks) this.haltDeck(deck);
  }

  resetForTests(): void {
    this.clearFade();
    for (const deck of [...this.decks, ...this.fadingDecks]) this.haltDeck(deck);
    this.decks = [];
    this.fadingDecks = [];
    this.cue = 'silence';
    this.track = null;
    this.intensity = 0;
    this.tension = 0;
    this.fading = false;
    this.pendingResume = false;
    this.lastState = null;
    this.preloaded.clear();
    resetMusicLog();
  }

  private targetVolume(): number {
    const level = musicVolumeForCue(this.cue, this.intensity) * soundEngine.intensity() * soundEngine.duckFactor() * soundEngine.musicLevel();
    return clampVolume(Math.min(SCORE_BUS_CEILING, level));
  }

  private applyLiveVolume(): void {
    if (!this.decks.length) return;
    const volume = this.targetVolume();
    if (this.fading) {
      this.fadeTarget = volume;
      return;
    }
    for (const deck of this.decks) setMediaVolume(deck.audio, volume);
  }

  private resumeDecks(): void {
    for (const deck of this.decks) {
      playMedia(deck.audio);
    }
    this.pendingResume = this.decks.some((deck) => deck.audio.paused);
  }

  private crossfadeTo(track: MusicTrackId, state: ScoreState): void {
    soundEngine.unlock();
    const audio = createMedia(MUSIC_TRACKS[track]);
    if (!audio) {
      this.pendingResume = true;
      return;
    }
    audio.loop = true;
    setMediaVolume(audio, 0);
    musicLog.push(track);
    void playMedia(audio);
    this.pendingResume = audio.paused;
    const incoming: Deck = { audio, track };
    const outgoing = [...this.decks.splice(0, this.decks.length), ...this.fadingDecks.splice(0, this.fadingDecks.length)];
    this.decks = [incoming];
    this.fadingDecks = outgoing;
    this.track = track;
    this.cue = state.cue;
    this.fade(outgoing, incoming, SCORE_CROSSFADE_SEC);
  }

  private fade(outgoing: Deck[], incoming: Deck, seconds: number): void {
    this.clearFade();
    const target = this.targetVolume();
    if (seconds <= 0.02 || typeof window === 'undefined') {
      setMediaVolume(incoming.audio, target);
      for (const deck of outgoing) this.haltDeck(deck);
      this.fadingDecks = [];
      this.fading = false;
      return;
    }
    this.fading = true;
    this.fadeTarget = target;
    this.fadeStartTarget = target;
    const started = Date.now();
    const duration = Math.max(40, seconds * 1000);
    const startOut = outgoing.map((deck) => deck.audio.volume);
    const step = () => {
      const t = Math.min(1, (Date.now() - started) / duration);
      const liveTarget = this.fadeTarget;
      const outScale = this.fadeStartTarget > 0 ? liveTarget / this.fadeStartTarget : liveTarget > 0 ? 1 : 0;
      setMediaVolume(incoming.audio, clampVolume(liveTarget * t));
      outgoing.forEach((deck, index) => {
        setMediaVolume(deck.audio, clampVolume((startOut[index] ?? 0) * outScale * (1 - t)));
      });
      if (t < 1) {
        this.fadeTimer = window.setTimeout(step, 40);
        return;
      }
      setMediaVolume(incoming.audio, clampVolume(this.fadeTarget));
      for (const deck of outgoing) this.haltDeck(deck);
      this.fadingDecks = this.fadingDecks.filter((deck) => !outgoing.includes(deck));
      this.fadeTimer = null;
      this.fading = false;
    };
    step();
  }

  private haltDeck(deck: Deck): void {
    try {
      deck.audio.pause();
      deck.audio.currentTime = 0;
      deck.audio.removeAttribute('src');
      deck.audio.load();
    } catch {
      // Element may already be stopped.
    }
  }

  private clearFade(): void {
    if (this.fadeTimer != null && typeof window !== 'undefined') {
      window.clearTimeout(this.fadeTimer);
    }
    this.fadeTimer = null;
    this.fading = false;
  }
}

export const scoreEngine = new ScoreEngine();

export function stopScore(): void {
  scoreEngine.stop();
}
