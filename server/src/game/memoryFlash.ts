export const MEMORY_TILE_COUNT = 9;
export const MEMORY_FLASH_MS = 2500;

export function memorySequenceLength(opts: { edgeActive: boolean; round: number; suddenDeath: boolean }): number {
  if (opts.edgeActive) return 3;
  if (opts.suddenDeath || opts.round >= 5) return 5;
  return 4;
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
