import type { PlayerMatchStats } from '../../../shared/types.ts';
import { winRatePercent } from '../../../shared/playerStats.ts';

export const PLAYER_STATS_KEY = 'hexpulsion.playerStats';
const MAX_RECORDED_MATCH_IDS = 80;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface AllTimePlayerStats {
  gamesPlayed: number;
  wins: number;
  encountersPlayed: number;
  encountersWon: number;
  roundsSurvived: number;
  bestSurvival: number;
  highestFinish: number | null;
  recordedMatchIds: string[];
}

export interface CompletedMatchRecord {
  matchId: string;
  won: boolean;
  encountersPlayed: number;
  encountersWon: number;
  roundsSurvived: number;
  finishPlace: number | null;
}

export function emptyAllTimeStats(): AllTimePlayerStats {
  return {
    gamesPlayed: 0,
    wins: 0,
    encountersPlayed: 0,
    encountersWon: 0,
    roundsSurvived: 0,
    bestSurvival: 0,
    highestFinish: null,
    recordedMatchIds: [],
  };
}

export function allTimeWinRate(stats: AllTimePlayerStats): number {
  return winRatePercent(stats.wins, stats.gamesPlayed);
}

export function allTimeEncounterWinRate(stats: AllTimePlayerStats): number {
  return winRatePercent(stats.encountersWon, stats.encountersPlayed);
}

function defaultStorage(): StorageLike | null {
  try {
    const storage = (globalThis as { localStorage?: StorageLike }).localStorage;
    if (!storage) return null;
    const probe = '__hexpulsion_stats_probe__';
    storage.setItem(probe, '1');
    storage.removeItem(probe);
    return storage;
  } catch {
    return null;
  }
}

function asNumber(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

export function parseAllTimeStats(raw: string | null): AllTimePlayerStats {
  if (!raw) return emptyAllTimeStats();
  try {
    const parsed = JSON.parse(raw) as Partial<AllTimePlayerStats>;
    const recorded = Array.isArray(parsed.recordedMatchIds)
      ? parsed.recordedMatchIds.filter((id): id is string => typeof id === 'string' && id.length > 0)
      : [];
    const highest = parsed.highestFinish;
    return {
      gamesPlayed: Math.max(0, asNumber(parsed.gamesPlayed)),
      wins: Math.max(0, asNumber(parsed.wins)),
      encountersPlayed: Math.max(0, asNumber(parsed.encountersPlayed)),
      encountersWon: Math.max(0, asNumber(parsed.encountersWon)),
      roundsSurvived: Math.max(0, asNumber(parsed.roundsSurvived)),
      bestSurvival: Math.max(0, asNumber(parsed.bestSurvival)),
      highestFinish: typeof highest === 'number' && highest > 0 ? highest : null,
      recordedMatchIds: recorded.slice(-MAX_RECORDED_MATCH_IDS),
    };
  } catch {
    return emptyAllTimeStats();
  }
}

export function loadAllTimeStats(storage: StorageLike | null = defaultStorage()): AllTimePlayerStats {
  if (!storage) return emptyAllTimeStats();
  try {
    return parseAllTimeStats(storage.getItem(PLAYER_STATS_KEY));
  } catch {
    return emptyAllTimeStats();
  }
}

export function saveAllTimeStats(stats: AllTimePlayerStats, storage: StorageLike | null = defaultStorage()): boolean {
  if (!storage) return false;
  try {
    storage.setItem(PLAYER_STATS_KEY, JSON.stringify({
      ...stats,
      recordedMatchIds: stats.recordedMatchIds.slice(-MAX_RECORDED_MATCH_IDS),
    }));
    return true;
  } catch {
    return false;
  }
}

export function resetAllTimeStats(storage: StorageLike | null = defaultStorage()): AllTimePlayerStats {
  const empty = emptyAllTimeStats();
  if (!storage) return empty;
  try {
    storage.removeItem(PLAYER_STATS_KEY);
  } catch {
    // Private browsing can throw; still return a clean in-memory slate.
  }
  return empty;
}

export function matchRecordFromStats(matchId: string, stats: PlayerMatchStats): CompletedMatchRecord {
  return {
    matchId,
    won: stats.won,
    encountersPlayed: stats.encountersPlayed,
    encountersWon: stats.encountersWon,
    roundsSurvived: stats.roundsSurvived,
    finishPlace: stats.finishPlace,
  };
}

export function applyCompletedMatch(current: AllTimePlayerStats, record: CompletedMatchRecord): AllTimePlayerStats {
  if (!record.matchId || current.recordedMatchIds.includes(record.matchId)) return current;
  const highestFinish =
    record.finishPlace == null
      ? current.highestFinish
      : current.highestFinish == null
        ? record.finishPlace
        : Math.min(current.highestFinish, record.finishPlace);
  return {
    gamesPlayed: current.gamesPlayed + 1,
    wins: current.wins + (record.won ? 1 : 0),
    encountersPlayed: current.encountersPlayed + Math.max(0, record.encountersPlayed),
    encountersWon: current.encountersWon + Math.max(0, record.encountersWon),
    roundsSurvived: current.roundsSurvived + Math.max(0, record.roundsSurvived),
    bestSurvival: Math.max(current.bestSurvival, Math.max(0, record.roundsSurvived)),
    highestFinish,
    recordedMatchIds: [...current.recordedMatchIds, record.matchId].slice(-MAX_RECORDED_MATCH_IDS),
  };
}

export function recordCompletedMatch(
  record: CompletedMatchRecord,
  storage: StorageLike | null = defaultStorage(),
): AllTimePlayerStats {
  const current = loadAllTimeStats(storage);
  const next = applyCompletedMatch(current, record);
  if (next !== current) saveAllTimeStats(next, storage);
  return next;
}
