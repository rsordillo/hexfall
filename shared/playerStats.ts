import type {
  AccusationStat,
  EncounterCount,
  MatchStatCounters,
  MatchStatus,
  PlayerMatchStats,
  Resources,
} from './types.ts';

export function emptyEncounterCount(): EncounterCount {
  return { played: 0, won: 0 };
}

export function emptyResources(): Resources {
  return { wood: 0, food: 0, iron: 0 };
}

export function emptyMatchStatCounters(): MatchStatCounters {
  return {
    duels: emptyEncounterCount(),
    brawls: emptyEncounterCount(),
    mystery: emptyEncounterCount(),
    resourcesGathered: emptyResources(),
    itemsCrafted: 0,
    accusation: 'unused',
    poisonsPlaced: 0,
    poisonsLanded: 0,
    eliminatedRound: null,
  };
}

export function cloneEncounterCount(value: EncounterCount | undefined): EncounterCount {
  return {
    played: Number(value?.played) || 0,
    won: Number(value?.won) || 0,
  };
}

export function cloneResources(value: Resources | undefined): Resources {
  return {
    wood: Number(value?.wood) || 0,
    food: Number(value?.food) || 0,
    iron: Number(value?.iron) || 0,
  };
}

export function normalizeMatchStatCounters(value: Partial<MatchStatCounters> | undefined): MatchStatCounters {
  const accusation: AccusationStat =
    value?.accusation === 'pending' || value?.accusation === 'correct' || value?.accusation === 'wrong'
      ? value.accusation
      : 'unused';
  return {
    duels: cloneEncounterCount(value?.duels),
    brawls: cloneEncounterCount(value?.brawls),
    mystery: cloneEncounterCount(value?.mystery),
    resourcesGathered: cloneResources(value?.resourcesGathered),
    itemsCrafted: Number(value?.itemsCrafted) || 0,
    accusation,
    poisonsPlaced: Number(value?.poisonsPlaced) || 0,
    poisonsLanded: Number(value?.poisonsLanded) || 0,
    eliminatedRound: typeof value?.eliminatedRound === 'number' ? value.eliminatedRound : null,
  };
}

export function encounterTotals(stats: Pick<MatchStatCounters, 'duels' | 'brawls' | 'mystery'>): EncounterCount {
  return {
    played: stats.duels.played + stats.brawls.played + stats.mystery.played,
    won: stats.duels.won + stats.brawls.won + stats.mystery.won,
  };
}

export function roundsSurvivedFor(opts: {
  phase: string;
  round: number;
  isAlive: boolean;
  eliminatedRound: number | null;
}): number {
  if (opts.phase === 'LOBBY' || opts.round <= 0) return 0;
  if (!opts.isAlive && opts.eliminatedRound != null) return opts.eliminatedRound;
  return opts.round;
}

export function matchStatusFor(opts: {
  phase: string;
  isAlive: boolean;
  won: boolean;
}): MatchStatus {
  if (opts.phase === 'LOBBY' || opts.phase === 'ROLE_REVEAL') return opts.phase === 'LOBBY' ? 'lobby' : 'alive';
  if (opts.won) return 'won';
  if (!opts.isAlive) return 'out';
  return 'alive';
}

export function emptyPlayerMatchStats(maxLives = 4): PlayerMatchStats {
  return {
    roundsSurvived: 0,
    lives: 0,
    maxLives,
    isAlive: true,
    status: 'lobby',
    encountersPlayed: 0,
    encountersWon: 0,
    duels: emptyEncounterCount(),
    brawls: emptyEncounterCount(),
    mystery: emptyEncounterCount(),
    resourcesGathered: emptyResources(),
    itemsCrafted: 0,
    accusation: 'unused',
    finishPlace: null,
    won: false,
  };
}

export function winRatePercent(won: number, played: number): number {
  if (played <= 0) return 0;
  return Math.round((won / played) * 100);
}

export function formatFinishPlace(place: number | null | undefined): string {
  if (place == null || place <= 0) return '—';
  const mod100 = place % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${place}th`;
  switch (place % 10) {
    case 1: return `${place}st`;
    case 2: return `${place}nd`;
    case 3: return `${place}rd`;
    default: return `${place}th`;
  }
}

export function accusationLabel(value: AccusationStat): string {
  if (value === 'correct') return 'Correct';
  if (value === 'wrong') return 'Wrong';
  if (value === 'pending') return 'Pending';
  return 'Not used';
}

export function statusLabel(status: MatchStatus): string {
  if (status === 'won') return 'Won';
  if (status === 'out') return 'Out';
  if (status === 'lobby') return 'Lobby';
  return 'Alive';
}
