import { describe, expect, it } from 'vitest';
import { BRAWL_MINI_GAME_KINDS, DUEL_MINI_GAME_KINDS, SOLO_MINI_GAME_KINDS } from '../server/src/game/miniGameRotation.ts';
import { cutTheWireCount } from '../shared/cutTheWire.ts';
import { makeRoom, readyAll, resolveEncountersPeacefully, skipSolos, stayAll } from './helpers.ts';

function forceBrawl() {
  for (let seed = 10; seed < 220; seed++) {
    const room = makeRoom(3, seed);
    readyAll(room);
    for (const player of room.players) room.placePlayer(player.id, 0, 0);
    stayAll(room);
    room.recentMiniGameKinds = BRAWL_MINI_GAME_KINDS.filter((item) => item !== 'cut_the_wire');
    skipSolos(room);
    resolveEncountersPeacefully(room);
    const game = room.miniGames.find((item) => item.kind === 'cut_the_wire');
    if (game) return { room, game };
  }
  throw new Error('Could not roll cut_the_wire');
}

describe('cut the wire', () => {
  it('is Brawl-only and uses 5 wires for 3 players', () => {
    expect(BRAWL_MINI_GAME_KINDS).toContain('cut_the_wire');
    expect(DUEL_MINI_GAME_KINDS).not.toContain('cut_the_wire');
    expect(SOLO_MINI_GAME_KINDS).not.toContain('cut_the_wire');
    expect(cutTheWireCount(3)).toBe(5);
    expect(cutTheWireCount(4)).toBe(5);
    expect(cutTheWireCount(7)).toBe(8);
    const { game } = forceBrawl();
    expect(game.mode).toBe('brawl');
    expect(game.cutTheWire!.wires).toHaveLength(5);
    expect(game.cutTheWire!.turnOrder).toHaveLength(3);
    expect(new Set(game.cutTheWire!.turnOrder).size).toBe(3);
  });

  it('advances after a safe cut and booms on the live wire', () => {
    const { room, game } = forceBrawl();
    const state = game.cutTheWire!;
    const first = state.turnOrder[0]!;
    const second = state.turnOrder[1]!;
    const safe = state.wires.find((wire) => wire.index !== state.liveIndex)!.index;
    room.submitMinigame(first, { gameId: game.id, cutWireIndex: safe }, game.playStartsAt + 20);
    expect(state.wires[safe]!.cut).toBe(true);
    expect(state.exploding).toBe(false);
    expect(state.turnOrder[state.turnIndex % state.turnOrder.length]).toBe(second);

    const live = state.liveIndex;
    if (state.wires[live]!.cut) throw new Error('live wire should still be intact');
    room.submitMinigame(second, { gameId: game.id, cutWireIndex: live }, game.playStartsAt + 40);
    expect(state.exploding).toBe(true);
    expect(state.loserId).toBe(second);
    expect(game.results[second]).toBe(0);
    expect(game.results[first]).toBe(1);
  });

  it('auto-cuts a remaining wire when the turn timer expires', () => {
    const { room, game } = forceBrawl();
    const state = game.cutTheWire!;
    const before = state.wires.filter((wire) => wire.cut).length;
    room.tick(state.turnEndsAt! + 1);
    expect(state.wires.filter((wire) => wire.cut).length).toBe(before + 1);
  });

  it('uses the same Brawl life-loss contract as Hot Potato', () => {
    const { room, game } = forceBrawl();
    const state = game.cutTheWire!;
    const cutter = state.turnOrder[0]!;
    const lives = Object.fromEntries(room.players.map((player) => [player.id, player.lives]));
    room.submitMinigame(cutter, { gameId: game.id, cutWireIndex: state.liveIndex }, game.playStartsAt + 15);
    room.tick((state.revealUntil ?? game.playStartsAt) + 5);
    if (room.phase === 'MINIGAMES_AND_BOXES') room.expirePhase((state.revealUntil ?? 0) + 20_000);
    expect(room.playerById(cutter)!.lives).toBe(lives[cutter]! - 1);
    for (const player of room.players) {
      if (player.id === cutter) continue;
      expect(player.lives).toBe(lives[player.id]);
    }
  });
});
