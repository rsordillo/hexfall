import { describe, expect, it } from 'vitest';
import { DUEL_MINI_GAME_KINDS, BRAWL_MINI_GAME_KINDS, SOLO_MINI_GAME_KINDS } from '../server/src/game/miniGameRotation.ts';
import { hexSnipeHits, resolveHexSnipeWinner } from '../server/src/game/hexSnipe.ts';
import { makeRoom, readyAll, skipSolos, stayAll } from './helpers.ts';

function startDuel(seedStart = 1600) {
  for (let seed = seedStart; seed < seedStart + 260; seed++) {
    const room = makeRoom(2, seed);
    readyAll(room);
    room.placePlayer(room.players[0]!.id, 0, 0);
    room.placePlayer(room.players[1]!.id, 0, 0);
    stayAll(room);
    skipSolos(room);
    room.recentMiniGameKinds = DUEL_MINI_GAME_KINDS.filter((kind) => kind !== 'hex_snipe');
    room.submitEncounter(room.players[0]!.id, 'fight');
    room.submitEncounter(room.players[1]!.id, 'fight');
    const murderer = room.players.find((p) => p.role === 'MURDERER' && p.isAlive);
    if (murderer && room.phase === 'ENCOUNTER_DECISION') {
      try { room.skipPoison(murderer.id); } catch { /* optional */ }
    }
    if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase();
    if (room.miniGames[0]?.kind === 'hex_snipe') return room;
  }
  throw new Error('Could not roll a hex_snipe duel');
}

describe('hex snipe', () => {
  it('is Duel-only and counts hits', () => {
    expect(DUEL_MINI_GAME_KINDS).toContain('hex_snipe');
    expect(BRAWL_MINI_GAME_KINDS).not.toContain('hex_snipe');
    expect(SOLO_MINI_GAME_KINDS).not.toContain('hex_snipe');
    expect(hexSnipeHits([0, 1, 2], [1, 4])).toBe(1);
    expect(resolveHexSnipeWinner([2, 1], [100, 50])).toEqual({ winnerIndex: 0, draw: false });
    expect(resolveHexSnipeWinner([1, 1], [80, 120])).toEqual({ winnerIndex: 0, draw: false });
    expect(resolveHexSnipeWinner([1, 1], [90, 90])).toEqual({ winnerIndex: null, draw: true });
  });

  it('keeps hidden tokens private until reveal, then scores hits', () => {
    const room = startDuel();
    const game = room.miniGames[0]!;
    const [a, b] = game.playerIds;
    room.submitMinigame(a!, { gameId: game.id, hexSnipeHide: [0, 1] }, game.playStartsAt + 20);
    expect(room.toPublicState(game.playStartsAt + 20).miniGames[0]?.hexSnipe?.boards).toBeUndefined();
    expect(JSON.stringify(room.toPublicState(game.playStartsAt + 20).miniGames[0])).not.toContain('"tokens"');
    room.submitMinigame(b!, { gameId: game.id, hexSnipeHide: [2, 3] }, game.playStartsAt + 40);
    expect(game.hexSnipe!.phase).toBe('fire');
    room.submitMinigame(a!, { gameId: game.id, hexSnipeFire: [2, 3, 4] }, game.playStartsAt + 60);
    room.submitMinigame(b!, { gameId: game.id, hexSnipeFire: [5, 6, 0] }, game.playStartsAt + 80);
    expect(game.hexSnipe!.phase).toBe('reveal');
    expect(game.hexSnipe!.hits[a!]).toBe(2);
    expect(game.hexSnipe!.hits[b!]).toBe(1);
    expect(game.hexSnipe!.winnerId).toBe(a);
    expect(room.toPublicState().miniGames[0]?.hexSnipe?.boards?.[a!]?.tokens).toEqual([0, 1]);
  });

  it('auto-places tokens and shots on timeout', () => {
    const room = startDuel(1900);
    const game = room.miniGames[0]!;
    room.tick((game.hexSnipe!.phaseEndsAt ?? 0) + 1);
    expect(game.hexSnipe!.phase).toBe('fire');
    expect(game.hexSnipe!.hides[game.playerIds[0]!]!).toHaveLength(2);
    expect(game.hexSnipe!.hides[game.playerIds[1]!]!).toHaveLength(2);
    room.tick((game.hexSnipe!.phaseEndsAt ?? 0) + 1);
    expect(game.hexSnipe!.phase).toBe('reveal');
    expect(game.hexSnipe!.shots[game.playerIds[0]!]!).toHaveLength(3);
    expect(game.hexSnipe!.shots[game.playerIds[1]!]!).toHaveLength(3);
  });
});
