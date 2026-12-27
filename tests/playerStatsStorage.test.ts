import { describe, expect, it } from 'vitest';
import { emptyPlayerMatchStats } from '../shared/playerStats.ts';
import {
  applyCompletedMatch,
  emptyAllTimeStats,
  loadAllTimeStats,
  matchRecordFromStats,
  parseAllTimeStats,
  PLAYER_STATS_KEY,
  recordCompletedMatch,
  resetAllTimeStats,
  saveAllTimeStats,
  type StorageLike,
} from '../web/src/utils/playerStatsStorage.ts';

function memoryStorage(initial: Record<string, string> = {}): StorageLike {
  const data = { ...initial };
  return {
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(data, key) ? data[key]! : null;
    },
    setItem(key, value) {
      data[key] = value;
    },
    removeItem(key) {
      delete data[key];
    },
  };
}

function throwingStorage(): StorageLike {
  return {
    getItem() {
      throw new Error('blocked');
    },
    setItem() {
      throw new Error('blocked');
    },
    removeItem() {
      throw new Error('blocked');
    },
  };
}

describe('player stats localStorage', () => {
  it('records a completed match and ignores a refresh of the same match id', () => {
    const storage = memoryStorage();
    const stats = {
      ...emptyPlayerMatchStats(),
      won: true,
      encountersPlayed: 4,
      encountersWon: 3,
      roundsSurvived: 6,
      finishPlace: 1,
    };
    const first = recordCompletedMatch(matchRecordFromStats('match-1', stats), storage);
    const second = recordCompletedMatch(matchRecordFromStats('match-1', stats), storage);
    expect(first.gamesPlayed).toBe(1);
    expect(first.wins).toBe(1);
    expect(first.encountersWon).toBe(3);
    expect(first.bestSurvival).toBe(6);
    expect(first.highestFinish).toBe(1);
    expect(second).toEqual(first);
    expect(loadAllTimeStats(storage).gamesPlayed).toBe(1);
  });

  it('keeps the better finish and survival across matches, then resets', () => {
    const storage = memoryStorage();
    recordCompletedMatch({
      matchId: 'a',
      won: false,
      encountersPlayed: 2,
      encountersWon: 1,
      roundsSurvived: 3,
      finishPlace: 3,
    }, storage);
    const next = recordCompletedMatch({
      matchId: 'b',
      won: true,
      encountersPlayed: 5,
      encountersWon: 2,
      roundsSurvived: 7,
      finishPlace: 1,
    }, storage);
    expect(next.gamesPlayed).toBe(2);
    expect(next.wins).toBe(1);
    expect(next.roundsSurvived).toBe(10);
    expect(next.bestSurvival).toBe(7);
    expect(next.highestFinish).toBe(1);
    expect(resetAllTimeStats(storage)).toEqual(emptyAllTimeStats());
    expect(loadAllTimeStats(storage)).toEqual(emptyAllTimeStats());
  });

  it('survives private-mode storage failures and corrupt payloads', () => {
    expect(loadAllTimeStats(throwingStorage())).toEqual(emptyAllTimeStats());
    expect(saveAllTimeStats(emptyAllTimeStats(), throwingStorage())).toBe(false);
    expect(resetAllTimeStats(throwingStorage())).toEqual(emptyAllTimeStats());
    expect(parseAllTimeStats('{nope')).toEqual(emptyAllTimeStats());
    expect(parseAllTimeStats(null)).toEqual(emptyAllTimeStats());
    const current = applyCompletedMatch(emptyAllTimeStats(), {
      matchId: '',
      won: true,
      encountersPlayed: 1,
      encountersWon: 1,
      roundsSurvived: 1,
      finishPlace: 1,
    });
    expect(current.gamesPlayed).toBe(0);
    const storage = memoryStorage({ [PLAYER_STATS_KEY]: '{"gamesPlayed":2,"wins":1}' });
    expect(loadAllTimeStats(storage).gamesPlayed).toBe(2);
  });
});
