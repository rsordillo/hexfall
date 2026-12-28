import { MUSIC_TRACKS } from '../lib/audioCatalog.js';
import { playSfx } from '../lib/sfxEngine.js';
import { createMedia, playMedia, setMediaVolume, soundEngine } from '../lib/soundEngine.js';

const FADE_OUT_SEC = 3.1;

class CinematicAudio {
  private bed: HTMLAudioElement | null = null;
  private fadeTimer: number | null = null;
  private fadeOutTimer: number | null = null;
  private fadeOutAudio: HTMLAudioElement | null = null;
  private fadeOutBase = 0.4;
  private fadeOutStarted = 0;
  private fadeOutDuration = 0;
  private playing: 'cast' | 'fallen' | null = null;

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
  }

  startCastScore(): void {
    this.startBed('cast', MUSIC_TRACKS.explore, 0.4);
  }

  playRevealHit(index = 0, playerId = ''): void {
    if (soundEngine.isMuted()) return;
    const rate = 0.94 + ((index + playerId.length) % 5) * 0.03;
    playSfx('cloth-whoosh', { gain: 0.7, rate });
    playSfx('punch-medium', { gain: 0.9, rate });
  }

  startFallenScore(): void {
    this.startBed('fallen', MUSIC_TRACKS.finale, 0.36);
  }

  playCannon(index = 0, playerId = ''): void {
    if (soundEngine.isMuted()) return;
    const rate = 0.9 + ((index + playerId.length) % 4) * 0.04;
    playSfx('elim-crash', { gain: 1, rate, duckMs: 640 });
    playSfx('rock-break', { gain: 0.78, rate });
  }

  applyMusicVolume(): void {
    this.applyFadeOutVolume();
    if (!this.bed || !this.playing) return;
    const target = this.bedTarget(this.playing);
    if (this.fadeTimer != null) {
      this.fadeTo(this.bed, target, 0.12);
      return;
    }
    setMediaVolume(this.bed, target);
  }

  stop(): void {
    const base = this.playing === 'fallen' ? 0.36 : 0.4;
    this.playing = null;
    this.fadeOut(FADE_OUT_SEC, base);
  }

  private startBed(kind: 'cast' | 'fallen', src: string, volume: number): void {
    this.unlock();
    this.fadeOut(0.12, this.playing === 'fallen' ? 0.36 : 0.4);
    if (soundEngine.isMuted()) return;
    const audio = createMedia(src);
    if (!audio) return;
    audio.loop = true;
    setMediaVolume(audio, 0);
    this.bed = audio;
    this.playing = kind;
    void playMedia(audio);
    this.fadeTo(audio, volume * soundEngine.intensity() * soundEngine.musicLevel(), 0.7);
  }

  private bedTarget(kind: 'cast' | 'fallen'): number {
    const base = kind === 'cast' ? 0.4 : 0.36;
    return Math.max(0, Math.min(1, base * soundEngine.intensity() * soundEngine.musicLevel()));
  }

  private fadeTo(audio: HTMLAudioElement, target: number, seconds: number): void {
    this.clearFade();
    if (typeof window === 'undefined') {
      setMediaVolume(audio, target);
      return;
    }
    const start = audio.volume;
    const started = Date.now();
    const duration = Math.max(40, seconds * 1000);
    const step = () => {
      if (this.bed !== audio) return;
      const t = Math.min(1, (Date.now() - started) / duration);
      setMediaVolume(audio, start + (target - start) * t);
      if (t < 1) this.fadeTimer = window.setTimeout(step, 40);
      else this.fadeTimer = null;
    };
    step();
  }

  private fadeOut(seconds: number, base: number): void {
    const audio = this.bed;
    this.bed = null;
    if (!audio) return;
    this.clearFade();
    this.clearFadeOut();
    this.fadeOutAudio = audio;
    this.fadeOutBase = base;
    if (typeof window === 'undefined' || seconds <= 0.02) {
      this.haltFadeOut();
      return;
    }
    this.fadeOutStarted = Date.now();
    this.fadeOutDuration = Math.max(40, seconds * 1000);
    const step = () => {
      if (this.fadeOutAudio !== audio) return;
      const t = Math.min(1, (Date.now() - this.fadeOutStarted) / this.fadeOutDuration);
      this.applyFadeOutVolume();
      if (t < 1) {
        this.fadeOutTimer = window.setTimeout(step, 40);
        return;
      }
      this.haltFadeOut();
    };
    step();
  }

  private applyFadeOutVolume(): void {
    const audio = this.fadeOutAudio;
    if (!audio || this.fadeOutDuration <= 0) return;
    const t = Math.min(1, (Date.now() - this.fadeOutStarted) / this.fadeOutDuration);
    const live = Math.max(0, Math.min(1, this.fadeOutBase * soundEngine.intensity() * soundEngine.musicLevel()));
    setMediaVolume(audio, live * (1 - t));
  }

  private haltFadeOut(): void {
    const audio = this.fadeOutAudio;
    this.fadeOutAudio = null;
    this.clearFadeOut();
    if (!audio) return;
    try {
      audio.pause();
    } catch {
      // Ignore.
    }
  }

  private clearFade(): void {
    if (this.fadeTimer != null && typeof window !== 'undefined') {
      window.clearTimeout(this.fadeTimer);
    }
    this.fadeTimer = null;
  }

  private clearFadeOut(): void {
    if (this.fadeOutTimer != null && typeof window !== 'undefined') {
      window.clearTimeout(this.fadeOutTimer);
    }
    this.fadeOutTimer = null;
  }
}

export const cinematicAudio = new CinematicAudio();

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export const CINEMATIC_FADE_OUT_MS = Math.round(FADE_OUT_SEC * 1000);

soundEngine.onMuteChange((muted) => {
  if (muted) cinematicAudio.stop();
});

soundEngine.onVolumeChange(() => {
  cinematicAudio.applyMusicVolume();
});
