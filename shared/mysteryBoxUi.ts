export function shouldShowMysteryBox(input: {
  alive: boolean;
  promptType: string | undefined;
  submittedMystery: boolean;
  settled: boolean;
}): boolean {
  if (!input.alive) return false;
  if (input.promptType !== 'mystery') return false;
  if (input.submittedMystery && input.settled) return false;
  return true;
}

export function shouldResetMysteryBoxUi(input: {
  alive: boolean;
  promptType: string | undefined;
  submittedMystery: boolean;
  mysteryOutcome: string | null;
}): boolean {
  if (!input.alive) return true;
  if (input.promptType !== 'mystery') return true;
  return !input.submittedMystery && !input.mysteryOutcome;
}
