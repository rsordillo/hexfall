let paused = false;
const listeners = new Set<(paused: boolean) => void>();

export function setClientPaused(next: boolean): void {
  if (paused === next) return;
  paused = next;
  for (const listener of listeners) listener(paused);
}

export function isClientPaused(): boolean {
  return paused;
}

export function onClientPaused(listener: (paused: boolean) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
