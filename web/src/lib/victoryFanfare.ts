import { VICTORY_DANCE_MS } from '../../../shared/presentation.ts';
import { MUSIC_TRACKS } from './audioCatalog.js';
import { createMedia, playMedia, setMediaVolume, soundEngine } from './soundEngine.js';
import { stopScore } from './scoreEngine.js';

export interface VictoryFanfareHandle {
  stop: () => void;
  playing: () => boolean;
}

const NOOP_HANDLE: VictoryFanfareHandle = {
  stop() {},
  playing: () => false,
};

let active: HTMLAudioElement | null = null;
let fadeTimer: number | null = null;
let stopTimer: number | null = null;

function clearTimers(): void {
  if (typeof window === 'undefined') return;
  if (fadeTimer != null) window.clearTimeout(fadeTimer);
  if (stopTimer != null) window.clearTimeout(stopTimer);
  fadeTimer = null;
  stopTimer = null;
}

function halt(audio: HTMLAudioElement | null): void {
  if (!audio) return;
  try {
    audio.pause();
    audio.currentTime = 0;
  } catch {
    // Ignore stop races.
  }
}

export function victoryFanfarePlaying(): boolean {
  return Boolean(active && !active.paused);
}

export function stopVictoryFanfare(): void {
  clearTimers();
  const audio = active;
  active = null;
  if (!audio) return;
  if (typeof window === 'undefined') {
    halt(audio);
    return;
  }
  const start = audio.volume;
  const started = Date.now();
  const step = () => {
    const t = Math.min(1, (Date.now() - started) / 180);
    setMediaVolume(audio, start * (1 - t));
    if (t < 1) {
      fadeTimer = window.setTimeout(step, 30);
      return;
    }
    halt(audio);
    fadeTimer = null;
  };
  step();
}

export function playVictoryFanfare(): VictoryFanfareHandle {
  stopVictoryFanfare();
  stopScore();
  if (soundEngine.isMuted() || typeof window === 'undefined') return NOOP_HANDLE;
  soundEngine.unlock();
  const audio = createMedia(MUSIC_TRACKS.victory);
  if (!audio) return NOOP_HANDLE;
  audio.loop = false;
  setMediaVolume(audio, victoryVolume());
  active = audio;
  void playMedia(audio);
  const handle: VictoryFanfareHandle = {
    stop() {
      if (active === audio) stopVictoryFanfare();
      else halt(audio);
    },
    playing: () => active === audio && !audio.paused,
  };
  stopTimer = window.setTimeout(() => {
    if (active === audio) stopVictoryFanfare();
  }, VICTORY_DANCE_MS);
  audio.addEventListener('ended', () => {
    if (active === audio) {
      active = null;
      clearTimers();
    }
  });
  return handle;
}

function victoryVolume(): number {
  return Math.min(0.7, 0.62 * soundEngine.intensity() * soundEngine.musicLevel());
}

soundEngine.onMuteChange((muted) => {
  if (muted) stopVictoryFanfare();
});

soundEngine.onVolumeChange(() => {
  if (!active || fadeTimer != null) return;
  setMediaVolume(active, victoryVolume());
});
