export const MEMORY_TILE_COUNT = 9;
export const MEMORY_SEQUENCE_LENGTH = 7;
export const MEMORY_INTRO_MS = 2500;
export const MEMORY_STEP_ON_MS = 420;
export const MEMORY_STEP_OFF_MS = 100;
export const MEMORY_STEP_MS = MEMORY_STEP_ON_MS + MEMORY_STEP_OFF_MS;
export const MEMORY_INPUT_MS = 20_000;
export const MEMORY_PLAYBACK_MS = MEMORY_SEQUENCE_LENGTH * MEMORY_STEP_MS;
export const MEMORY_FLASH_MS = MEMORY_INTRO_MS + MEMORY_PLAYBACK_MS;
export const MEMORY_DURATION_MS = MEMORY_FLASH_MS + MEMORY_INPUT_MS;

export function memoryPlaybackMs(length = MEMORY_SEQUENCE_LENGTH): number {
  return Math.max(0, length) * MEMORY_STEP_MS;
}

export function memoryWatchMs(length = MEMORY_SEQUENCE_LENGTH): number {
  return MEMORY_INTRO_MS + memoryPlaybackMs(length);
}

export function memorySequenceLength(_opts?: { edgeActive: boolean; round: number; suddenDeath: boolean }): number {
  return MEMORY_SEQUENCE_LENGTH;
}

export function generateMemorySequence(
  rng: { int(n: number): number },
  length: number,
): number[] {
  const sequence: number[] = [];
  for (let i = 0; i < length; i++) {
    let tile = rng.int(MEMORY_TILE_COUNT);
    if (sequence.length > 0 && tile === sequence[sequence.length - 1]) {
      tile = (tile + 1 + rng.int(MEMORY_TILE_COUNT - 1)) % MEMORY_TILE_COUNT;
    }
    sequence.push(tile);
  }
  return sequence;
}

export function memoryPrefixScore(taps: number[], sequence: number[]): number {
  let correct = 0;
  for (let i = 0; i < sequence.length; i++) {
    if (taps[i] !== sequence[i]) break;
    correct += 1;
  }
  return correct;
}
