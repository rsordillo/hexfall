import { PRELOAD_SFX, SFX_FILES, sfxGainForId, type SfxId } from './audioCatalog.js';
import { createMedia, playMedia, soundEngine } from './soundEngine.js';

export interface PlaySfxOptions {
  gain?: number;
  rate?: number;
  duckMs?: number;
}

const playLog: SfxId[] = [];
const templates = new Map<SfxId, HTMLAudioElement>();
const active: HTMLAudioElement[] = [];
const activeGain = new Map<HTMLAudioElement, number>();

export function recordedSfx(): readonly SfxId[] {
  return playLog;
}

export function resetSfxLog(): void {
  playLog.length = 0;
}

function templateFor(id: SfxId): HTMLAudioElement | null {
  const existing = templates.get(id);
  if (existing) return existing;
  const created = createMedia(SFX_FILES[id]);
  if (!created) return null;
  templates.set(id, created);
  return created;
}

export function preloadSfx(ids: readonly SfxId[] = PRELOAD_SFX): void {
  for (const id of ids) {
    const audio = templateFor(id);
    try {
      audio?.load();
    } catch {
      // Preload is best-effort.
    }
  }
}

function halt(audio: HTMLAudioElement): void {
  try {
    audio.pause();
    audio.currentTime = 0;
  } catch {
    // Element may already be detached.
  }
}

export function stopAllSfx(): void {
  for (const audio of active.splice(0, active.length)) halt(audio);
  activeGain.clear();
}

export function playSfx(id: SfxId, options: PlaySfxOptions = {}): void {
  if (soundEngine.isMuted() || typeof window === 'undefined') return;
  playLog.push(id);
  const template = templateFor(id);
  if (!template) return;
  let node: HTMLAudioElement;
  try {
    node = template.cloneNode(true) as HTMLAudioElement;
  } catch {
    node = createMedia(SFX_FILES[id]) ?? template;
  }
  const gain = Math.max(0, Math.min(1, (options.gain ?? 1) * sfxGainForId(id)));
  node.volume = Math.max(0, Math.min(1, soundEngine.sfxOutputLevel() * gain));
  node.playbackRate = options.rate ?? 1;
  active.push(node);
  activeGain.set(node, gain);
  const cleanup = () => {
    const index = active.indexOf(node);
    if (index >= 0) active.splice(index, 1);
    activeGain.delete(node);
  };
  node.addEventListener('ended', cleanup);
  playMedia(node);
  soundEngine.duckMusic(options.duckMs ?? (id.startsWith('war-horn') || id === 'hex-collapse' ? 520 : 220));
  if (typeof window !== 'undefined') {
    window.setTimeout(cleanup, 8000);
  }
}

soundEngine.onMuteChange((muted) => {
  if (muted) stopAllSfx();
});

soundEngine.onVolumeChange(() => {
  for (const audio of active) {
    const gain = activeGain.get(audio) ?? 1;
    audio.volume = Math.max(0, Math.min(1, soundEngine.sfxOutputLevel() * gain));
  }
});

export function resetSfxEngineForTests(): void {
  stopAllSfx();
  templates.clear();
  resetSfxLog();
}
