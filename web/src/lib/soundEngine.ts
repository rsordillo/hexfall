export type AudioRole = 'host' | 'phone';

const MUTE_KEYS: Record<AudioRole, string> = {
  host: 'hexpulsion.host.muted',
  phone: 'hexpulsion.phone.muted',
};

const MUSIC_KEYS: Record<AudioRole, string> = {
  host: 'hexpulsion.host.music',
  phone: 'hexpulsion.phone.music',
};

const SFX_KEYS: Record<AudioRole, string> = {
  host: 'hexpulsion.host.sfx',
  phone: 'hexpulsion.phone.sfx',
};

const HOST_LEVEL = 0.92;
const PHONE_LEVEL = 0.78;
const DUCK_MS = 220;
const DUCK_FACTOR = 0.58;
export const DEFAULT_MUSIC_VOLUME = 1;
export const DEFAULT_SFX_VOLUME = 0.5;
export const BUZZ_SFX_TRIM = 0.5;

type MuteListener = (muted: boolean) => void;
type DuckListener = () => void;
type VolumeListener = () => void;

function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

function readVolume(key: string, fallback: number): number {
  try {
    const raw = localStorage.getItem(key);
    if (raw == null || raw === '') return fallback;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) return fallback;
    return clampVolume(parsed / 100);
  } catch {
    return fallback;
  }
}

function writeVolume(key: string, volume: number): void {
  try {
    localStorage.setItem(key, String(Math.round(clampVolume(volume) * 100)));
  } catch {
    // Ignore storage failures in private or headless contexts.
  }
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

export function clampMediaVolume(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/** iOS Safari treats HTMLMediaElement.volume as read-only and may throw. */
export function setMediaVolume(audio: HTMLAudioElement | null | undefined, value: number): void {
  if (!audio) return;
  try {
    audio.volume = clampMediaVolume(value);
  } catch {
    // Ignore read-only or detached media elements.
  }
}

export function playMedia(audio: HTMLAudioElement | null): Promise<void> {
  if (!audio) return Promise.resolve();
  try {
    const result = audio.play();
    if (result && typeof result.then === 'function') {
      return result.then(() => undefined).catch(() => {
        // Autoplay policies can block until the next gesture.
      });
    }
  } catch {
    // Some environments throw instead of rejecting.
  }
  return Promise.resolve();
}

class SoundEngine {
  private role: AudioRole = 'host';
  private muted = false;
  private musicVolume = DEFAULT_MUSIC_VOLUME;
  private sfxVolume = DEFAULT_SFX_VOLUME;
  private unlocked = false;
  private duckedUntil = 0;
  private muteListeners = new Set<MuteListener>();
  private duckListeners = new Set<DuckListener>();
  private volumeListeners = new Set<VolumeListener>();
  private duckTimer: number | null = null;

  configure(role: AudioRole): void {
    this.role = role;
    this.muted = readMuted(role);
    this.musicVolume = readVolume(MUSIC_KEYS[role], DEFAULT_MUSIC_VOLUME);
    this.sfxVolume = readVolume(SFX_KEYS[role], DEFAULT_SFX_VOLUME);
    this.emitVolume();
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

  musicLevel(): number {
    return this.musicVolume;
  }

  sfxLevel(): number {
    return this.sfxVolume;
  }

  musicOutputLevel(): number {
    return this.outputLevel() * this.musicVolume;
  }

  sfxOutputLevel(): number {
    return this.outputLevel() * this.sfxVolume;
  }

  setMusicVolume(volume: number): void {
    this.musicVolume = clampVolume(volume);
    writeVolume(MUSIC_KEYS[this.role], this.musicVolume);
    this.emitVolume();
  }

  setSfxVolume(volume: number): void {
    this.sfxVolume = clampVolume(volume);
    writeVolume(SFX_KEYS[this.role], this.sfxVolume);
    this.emitVolume();
  }

  onVolumeChange(listener: VolumeListener): () => void {
    this.volumeListeners.add(listener);
    return () => this.volumeListeners.delete(listener);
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
    primer.muted = true;
    setMediaVolume(primer, 0);
    void playMedia(primer);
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
    this.musicVolume = DEFAULT_MUSIC_VOLUME;
    this.sfxVolume = DEFAULT_SFX_VOLUME;
    this.role = 'host';
  }

  private emitVolume(): void {
    for (const listener of this.volumeListeners) listener();
  }
}

export const soundEngine = new SoundEngine();
