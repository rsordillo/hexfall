let paused = false;
let pauseStartedAt = 0;
let pausedAccumMs = 0;
const listeners = new Set<(paused: boolean) => void>();

function clockNow(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

export function setClientPaused(next: boolean): void {
  if (paused === next) return;
  const now = clockNow();
  if (next) pauseStartedAt = now;
  else pausedAccumMs += Math.max(0, now - pauseStartedAt);
  paused = next;
  for (const listener of listeners) listener(paused);
}

export function isClientPaused(): boolean {
  return paused;
}

/** Monotonic clock that excludes time spent paused. */
export function playNow(): number {
  const now = clockNow();
  const extra = paused ? Math.max(0, now - pauseStartedAt) : 0;
  return now - pausedAccumMs - extra;
}

export function onClientPaused(listener: (paused: boolean) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
