export const BLIND_TARGET_MS = 7000;
export const BLIND_EXPLAIN_MS = 4000;
export const BLIND_COUNTDOWN_MS = 3000;
export const BLIND_PLAY_MS = 15000;
export const BLIND_DURATION_MS = BLIND_EXPLAIN_MS + BLIND_COUNTDOWN_MS + BLIND_PLAY_MS;
export const BLIND_GO_FLASH_MS = 800;
export const BLIND_EARLY_GRACE_MS = 80;

export type BlindClockPhase = 'explain' | 'countdown' | 'go' | 'running' | 'done';

export interface BlindClockTiming {
  targetMs: number;
  startedAt: number;
  explainUntil: number;
  goAt: number;
  countdownStepMs: number;
  endsAt: number;
}

export function blindCountdownValue(now: number, explainUntil: number, goAt: number): 3 | 2 | 1 | null {
  if (now < explainUntil || now >= goAt) return null;
  const span = Math.max(1, goAt - explainUntil);
  const step = span / 3;
  const index = Math.min(2, Math.floor((now - explainUntil) / step));
  return (3 - index) as 3 | 2 | 1;
}

export function blindClockPhase(
  now: number,
  clock: Pick<BlindClockTiming, 'explainUntil' | 'goAt' | 'endsAt'>,
  done = false,
): BlindClockPhase {
  if (done || now >= clock.endsAt) return 'done';
  if (now < clock.explainUntil) return 'explain';
  if (now < clock.goAt) return 'countdown';
  if (now < clock.goAt + BLIND_GO_FLASH_MS) return 'go';
  return 'running';
}

export function formatBlindTarget(targetMs = BLIND_TARGET_MS): string {
  return `${(targetMs / 1000).toFixed(1)}`;
}

export function blindClockRules(targetMs = BLIND_TARGET_MS): string {
  const target = formatBlindTarget(targetMs);
  return `Target: ${target} seconds. Count in your head once GO appears. The timer stays hidden. Tap STOP as close to ${target}s as you can.`;
}
