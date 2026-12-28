import { GameRoom } from '../server/src/game/stateMachine.ts';
import type { Avatar } from '../shared/types.ts';

const emoji = (value: string): Avatar => ({ type: 'emoji', value });

export function makeRoom(playerCount = 4, seed = 42): GameRoom {
  const room = new GameRoom({ roomCode: 'TEST', seed, timerScale: 1, presentationPacing: false });
  const names = ['Alex', 'Blair', 'Casey', 'Drew', 'Eden', 'Fran', 'Gus', 'Hope', 'Ivan', 'Jade', 'Kira', 'Luke', 'Mira', 'Nate', 'Omar', 'Pia', 'Quin', 'Rae', 'Seth', 'Tess'];
  const faces = ['🦊', '🐻', '🐼', '🦁', '🐸', '🐵', '🦄', '🐲', '🐺', '🐯', '🐨', '🐰', '🦉', '🐙', '🦋', '🐢', '🦈', '🐧', '🐝', '🦖'];
  for (let i = 0; i < playerCount; i++) {
    const player = room.addPlayer(names[i]!, emoji(faces[i]!), '19-35');
    room.completeOnboarding(player.id);
  }
  room.setIncludeTrivia(false);
  room.startGame(1_000);
  for (const hex of room.map) {
    hex.tile = 'wood';
    hex.revealed = true;
  }
  return room;
}

export function readyAll(room: GameRoom, now = 2_000): void {
  for (const p of room.living()) room.markReady(p.id, now);
  if (room.phase === 'ROLE_REVEAL' || room.phase === 'NEXT_ROUND_READY') {
    room.expirePhase(now + 6_000);
  }
}

export function stayAll(room: GameRoom, now = 3_000): void {
  if (room.phase !== 'MOVEMENT') return;
  for (const p of room.living()) {
    if (room.phase !== 'MOVEMENT') return;
    room.submitMove(p.id, { q: p.q, r: p.r }, now);
  }
}

export function skipSolos(room: GameRoom, now = 4_000): void {
  if (room.phase === 'REVEAL_AND_BOX') room.expirePhase(now + 20_000);
}

export function resolveEncountersPeacefully(room: GameRoom, now = 5_000): void {
  if (room.phase === 'REVEAL_AND_BOX') room.expirePhase(now);
  if (room.phase !== 'ENCOUNTER_DECISION') return;
  for (const murderer of room.players.filter((p) => p.role === 'MURDERER' && p.isAlive)) {
    if (room.phase === 'ENCOUNTER_DECISION' && !murderer.poisonDecided) {
      try {
        room.skipPoison(murderer.id, now);
      } catch {
        // Poison may not be available.
      }
    }
  }
  if (room.phase === 'ENCOUNTER_DECISION') {
    for (const p of room.living()) {
      const alone = room.living().filter((o) => o.q === p.q && o.r === p.r).length === 1;
      if (!alone) continue;
      try {
        if (!p.duelSkipped && !p.duelTargetId) room.skipDuelRequest(p.id, now);
      } catch {
        // Challenge prompts resolve on timeout.
      }
    }
  }
  if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase(Math.max(now + 20_000, Date.now()));
}

export function finishMinigamesWithScores(room: GameRoom, scores: Record<string, number>, now = 6_000): void {
  if (room.phase === 'ENCOUNTER_DECISION') resolveEncountersPeacefully(room, now);
  if (room.phase !== 'MINIGAMES_AND_BOXES') return;
  for (const game of room.miniGames) {
    for (const id of game.playerIds) {
      if (game.submitted[id]) continue;
      game.results[id] = scores[id] ?? (game.mode === 'solo' ? 1000 : 800);
      if (game.kind === 'hex_tap' && game.hexTap) game.hexTap.scores[id] = game.results[id]!;
      if (game.kind === 'card_higher_lower' && game.cardHigherLower) {
        game.cardHigherLower.scores[id] = scores[id] ?? 3;
        game.cardHigherLower.phase = 'done';
        game.results[id] = (scores[id] ?? 3) * 1_000_000;
      }
      if (game.kind === 'cut_the_wire' && game.cutTheWire) {
        game.cutTheWire.exploding = true;
        game.cutTheWire.loserId = null;
        game.cutTheWire.revealUntil = now;
        game.results[id] = 1;
      }
      if (game.kind === 'hex_snipe' && game.hexSnipe) {
        game.hexSnipe.phase = 'reveal';
        game.hexSnipe.draw = true;
        game.hexSnipe.winnerId = null;
        game.hexSnipe.revealUntil = now;
        game.results[id] = 0;
      }
      if (game.kind === 'wordle' && game.wordle) {
        game.wordle.revealed = true;
        game.wordle.draw = game.mode === '1v1';
        game.wordle.winnerId = null;
        game.wordle.loserId = null;
        game.wordle.revealUntil = now;
        game.results[id] = game.mode === '1v1' ? 0 : 1;
      }
      if (game.kind === 'memory') {
        const sequence = game.memorySequences[id] ?? game.memorySequence;
        game.memoryCorrect[id] = sequence.length;
        game.memoryTaps[id] = [...sequence];
        game.results[id] = sequence.length * 1_000_000 - (1000 - (scores[id] ?? 800));
      }
      if (game.kind === 'pointless' && game.pointless) {
        const ranked = [...game.pointless.category.answers].sort((a, b) => a.score - b.score);
        const pick = (scores[id] ?? 800) >= 850 ? ranked[0]! : (scores[id] ?? 800) <= 20 ? ranked[ranked.length - 1]! : ranked[Math.floor(ranked.length / 2)]!;
        game.pointless.answers[id] = {
          typed: pick.canonical,
          display: pick.canonical,
          canonical: pick.canonical,
          score: pick.score,
          valid: true,
          correctedFrom: null,
        };
        game.results[id] = 100 - pick.score;
      }
      if (game.mode === 'solo') {
        if (game.kind === 'memory') {
          const sequence = game.memorySequences[id] ?? game.memorySequence;
          game.memoryCorrect[id] = sequence.length;
          game.memoryTaps[id] = [...sequence];
        }
        if (game.kind === 'hex_tap' && game.hexTap) game.hexTap.scores[id] = 20;
        if (game.kind === 'precision') game.results[id] = 1000;
        if (game.kind === 'blind') game.results[id] = 10000;
        if (game.kind === 'reaction') game.results[id] = 9000;
        if (game.kind === 'tic_tac_toe' && game.ticTacToe) {
          game.ticTacToe.winnerId = id;
          game.results[id] = 1;
        }
        if (game.kind === 'connect_four' && game.connectFour) {
          game.connectFour.winnerId = id;
          game.results[id] = 1;
        }
        if (game.kind === 'quick_draw' && game.quickDraw) {
          game.quickDraw.taps[id] = 40;
          game.quickDraw.finished = true;
          game.quickDraw.winnerId = id;
          game.results[id] = 40;
        }
      }
      game.submitted[id] = true;
      game.submittedAt[id] = now;
      const player = room.playerById(id);
      if (player) {
        player.miniGameSubmitted = true;
        player.miniGameScore = game.results[id]!;
      }
    }
  }
  if (room.phase === 'MINIGAMES_AND_BOXES') room.expirePhase(now + 20_000);
}

export function finishSummary(room: GameRoom, now = 7_000): void {
  if (room.phase === 'ROUND_SUMMARY_AND_COLLAPSE') {
    if (room.phaseEndsAt == null) room.continueRound(room.round, now);
    else room.expirePhase(now + 20_000);
  }
  if (room.phase === 'NEXT_ROUND_READY') {
    for (const p of room.living()) room.markReady(p.id, now);
    if (room.phase === 'NEXT_ROUND_READY') room.expirePhase(now + 40_000);
  }
}

export function playPeacefulRound(room: GameRoom): void {
  if (room.phase === 'ROLE_REVEAL' || room.phase === 'NEXT_ROUND_READY') readyAll(room);
  if (room.phase === 'MOVEMENT') stayAll(room);
  skipSolos(room);
  resolveEncountersPeacefully(room);
  finishMinigamesWithScores(room, {});
  finishSummary(room);
}
