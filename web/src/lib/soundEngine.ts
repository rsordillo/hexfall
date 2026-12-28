export type AudioRole = 'host' | 'phone';

const MUTE_KEYS: Record<AudioRole, string> = {
  host: 'hexfall.host.muted',
  phone: 'hexfall.phone.muted',
};

const HOST_LEVEL = 0.92;
const PHONE_LEVEL = 0.78;
const DUCK_MS = 220;
const DUCK_FACTOR = 0.58;

type MuteListener = (muted: boolean) => void;
type DuckListener = () => void;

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

export function mediaAvailable(): boolean {
  return typeof Audio !== 'undefined';
}

export function createMedia(src: string): HTMLAudioElement | null {
  if (!mediaAvailable()) return null;
  try {
    const audio = new Audio(src);
    audio.preload = 'auto';
    return audio;
  } catch {
    return null;
  }
}

export function playMedia(audio: HTMLAudioElement | null): void {
  if (!audio) return;
  try {
    const result = audio.play();
    if (result && typeof result.catch === 'function') {
      void result.catch(() => {
        // Autoplay policies can block until the next gesture.
      });
    }
  } catch {
    // Some environments throw instead of rejecting.
  }
}

class SoundEngine {
  private role: AudioRole = 'host';
  private muted = false;
  private unlocked = false;
  private duckedUntil = 0;
  private muteListeners = new Set<MuteListener>();
  private duckListeners = new Set<DuckListener>();
  private duckTimer: number | null = null;

  configure(role: AudioRole): void {
    this.role = role;
    this.muted = readMuted(role);
  }

  roleName(): AudioRole {
    return this.role;
  }

  intensity(): number {
    return this.role === 'host' ? 1 : 0.78;
  }

  outputLevel(): number {
    return this.role === 'host' ? HOST_LEVEL : PHONE_LEVEL;
  }

  isMuted(): boolean {
    return this.muted;
  }

  isUnlocked(): boolean {
    return this.unlocked;
  }

  isDucked(): boolean {
    return Date.now() < this.duckedUntil;
  }

  duckFactor(): number {
    return this.isDucked() ? DUCK_FACTOR : 1;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    writeMuted(this.role, muted);
    for (const listener of this.muteListeners) listener(muted);
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  onMuteChange(listener: MuteListener): () => void {
    this.muteListeners.add(listener);
    return () => this.muteListeners.delete(listener);
  }

  onDuckChange(listener: DuckListener): () => void {
    this.duckListeners.add(listener);
    return () => this.duckListeners.delete(listener);
  }

  duckMusic(durationMs = DUCK_MS): void {
    this.duckedUntil = Date.now() + durationMs;
    for (const listener of this.duckListeners) listener();
    if (typeof window === 'undefined') return;
    if (this.duckTimer != null) window.clearTimeout(this.duckTimer);
    this.duckTimer = window.setTimeout(() => {
      this.duckTimer = null;
      this.duckedUntil = 0;
      for (const listener of this.duckListeners) listener();
    }, durationMs + 16);
  }

  unlock(): void {
    this.unlocked = true;
    const primer = createMedia('/audio/sfx/tap-light.mp3');
    if (!primer) return;
    primer.volume = 0;
    playMedia(primer);
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        try {
          primer.pause();
        } catch {
          // Ignore pause races during unlock.
        }
      }, 40);
    }
  }

  resetForTests(): void {
    if (this.duckTimer != null && typeof window !== 'undefined') {
      window.clearTimeout(this.duckTimer);
    }
    this.duckTimer = null;
    this.duckedUntil = 0;
    this.unlocked = false;
    this.muted = false;
    this.role = 'host';
  }
}

export const soundEngine = new SoundEngine();
