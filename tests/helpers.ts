import { GameRoom } from '../server/src/game/stateMachine.ts';
import type { Avatar } from '../shared/types.ts';

const emoji = (value: string): Avatar => ({ type: 'emoji', value });

export function makeRoom(playerCount = 3, seed = 42): GameRoom {
  const room = new GameRoom({ roomCode: 'TEST', seed, timerScale: 1, minPlayers: 2 });
  const names = ['Alex', 'Blair', 'Casey', 'Drew', 'Eden'];
  const faces = ['🦊', '🐻', '🐼', '🦁', '🐸'];
  for (let i = 0; i < playerCount; i++) {
    const player = room.addPlayer(names[i] ?? `Player ${i + 1}`, emoji(faces[i % faces.length]!));
    room.completeOnboarding(player.id);
  }
  room.startGame();
  for (const hex of room.map) {
    hex.tile = 'safe';
    hex.revealed = true;
  }
  return room;
}

export function readyAll(room: GameRoom): void {
  if (room.phase === 'ROLE_REVEAL') room.tick(room.phaseEndsAt!);
  const now = room.phaseStartedAt! + 1;
  for (const p of room.living()) room.markReady(p.id, now);
}

export function stayAll(room: GameRoom): void {
  if (room.phase === 'MOVEMENT') room.tick(room.phaseEndsAt!);
}

export function skipSolos(room: GameRoom): void {
  if (room.phase === 'REVEAL_AND_BOX') room.tick(room.phaseEndsAt!);
}

export function resolveEncountersPeacefully(room: GameRoom): void {
  if (room.phase === 'ENCOUNTER_DECISION') room.tick(room.phaseEndsAt!);
}

export function finishMinigamesWithScores(room: GameRoom, scores: Record<string, number>): void {
  if (room.phase !== 'MINIGAMES_AND_BOXES') return;
  for (const game of room.miniGames) {
    for (const id of game.playerIds) {
      if (game.submitted[id]) continue;
      game.results[id] = scores[id] ?? 800;
      game.submitted[id] = true;
    }
  }
  room.tick(room.phaseEndsAt!);
}

export function finishSummary(room: GameRoom): void {
  if (room.phase === 'ROUND_SUMMARY_AND_COLLAPSE') room.tick(room.phaseEndsAt!);
  if (room.phase === 'NEXT_ROUND_READY') readyAll(room);
}

export function playPeacefulRound(room: GameRoom): void {
  if (room.phase === 'ROLE_REVEAL' || room.phase === 'NEXT_ROUND_READY') readyAll(room);
  if (room.phase === 'MOVEMENT') stayAll(room);
  skipSolos(room);
  resolveEncountersPeacefully(room);
  finishMinigamesWithScores(room, {});
  finishSummary(room);
}
