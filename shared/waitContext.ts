import { GAME_TITLES } from './gameRules.ts';
import type { MiniGameMode, PlayerPrompt, PublicMiniGame, PublicPlayer, PublicRoomState } from './types.ts';

export interface WaitFightView {
  id: string;
  kind: 'duel' | 'brawl' | 'showdown' | 'mystery';
  title: string;
  status: string;
  versus: string;
  players: PublicPlayer[];
}

export interface WaitContext {
  status: string;
  fights: WaitFightView[];
  waitingPlayers: PublicPlayer[];
}

export interface WaitContextInput {
  pub: PublicRoomState;
  youId: string;
  promptType: PlayerPrompt['type'];
  promptMessage?: string;
  submittedMove?: boolean;
  alive?: boolean;
}

const GENERIC_WAIT = /^(waiting|watch the board|match over|revealing|eliminated)$/i;

export function buildWaitContext(input: WaitContextInput): WaitContext {
  const { pub, youId } = input;
  const fights = liveFights(pub, youId, input.promptType);
  const waitingPlayers = pendingMovers(pub);

  if (pub.phase === 'GAME_OVER') {
    const winner = pub.players.find((player) => player.id === pub.winnerId);
    return {
      status: winner ? `${winner.name} wins the match` : 'Match over',
      fights: [],
      waitingPlayers: [],
    };
  }

  if (pub.showdown) {
    return {
      status: showdownStatus(pub, fights),
      fights,
      waitingPlayers: [],
    };
  }

  if (pub.phase === 'MOVEMENT') {
    return movementContext(pub, waitingPlayers, Boolean(input.submittedMove));
  }

  if (pub.phase === 'REVEAL_AND_BOX') {
    return { status: pub.roundUpBanner ?? 'Revealing the board', fights: [], waitingPlayers: [] };
  }

  if (pub.phase === 'ENCOUNTER_DECISION') {
    return encounterContext(pub, youId, fights, input.promptMessage);
  }

  if (pub.phase === 'MINIGAMES_AND_BOXES') {
    return minigameWaitContext(pub, fights);
  }

  if (pub.phase === 'ROUND_SUMMARY_AND_COLLAPSE') {
    return { status: collapseStatus(pub), fights: [], waitingPlayers: [] };
  }

  if (pub.phase === 'NEXT_ROUND_READY') {
    return {
      status: `${pub.readyCount}/${pub.readyNeeded} ready for the next round`,
      fights: [],
      waitingPlayers: [],
    };
  }

  if (pub.phase === 'ROLE_REVEAL') {
    return { status: 'Roles are being revealed', fights: [], waitingPlayers: [] };
  }

  if (pub.phase === 'LOBBY') {
    return {
      status: pub.lobbyWaitingForPlayers
        ? 'Waiting for more players to join'
        : `${pub.readyCount}/${pub.readyNeeded} ready`,
      fights: [],
      waitingPlayers: [],
    };
  }

  const fallback = usefulPrompt(input.promptMessage) ?? 'Watch the host screen';
  return { status: fallback, fights, waitingPlayers: [] };
}

export function fightStatusLabel(game: PublicMiniGame, now: number): string {
  if (game.status === 'done') return 'Revealing results';
  const started = game.playStarted ?? (game.playStartsAt != null ? now >= game.playStartsAt : game.status === 'running');
  if (!started) {
    if (game.lineupUntil != null && now < game.lineupUntil) return 'Lining up';
    if (game.readyEndsAt != null && now < game.readyEndsAt) return 'Tapping ready';
    return 'Starting';
  }
  if (game.rps?.revealed || game.splitOrSteal?.revealed) return 'Revealing results';
  return 'Playing';
}

function movementContext(pub: PublicRoomState, waitingPlayers: PublicPlayer[], submittedMove: boolean): WaitContext {
  if (pub.suddenDeath || pub.showdown) {
    return {
      status: 'Mass Brawl! Pulling players to the centre',
      fights: [],
      waitingPlayers: [],
    };
  }
  if (pub.roundUpBanner) {
    return {
      status: pub.roundUpBanner,
      fights: [],
      waitingPlayers,
    };
  }
  if (waitingPlayers.length === 0) {
    return { status: 'Moves resolving', fights: [], waitingPlayers: [] };
  }
  const count = waitingPlayers.length;
  const choosing = count === 1 ? '1 player still choosing a move' : `${count} players still choosing a move`;
  return {
    status: submittedMove ? `Move locked in. ${choosing}` : choosing,
    fights: [],
    waitingPlayers,
  };
}

function encounterContext(
  pub: PublicRoomState,
  youId: string,
  fights: WaitFightView[],
  promptMessage?: string,
): WaitContext {
  const yours = fights.find((fight) => fight.players.some((player) => player.id === youId));
  if (yours) {
    return {
      status: yours.kind === 'brawl' ? 'Brawl starting' : 'Duel starting',
      fights,
      waitingPlayers: [],
    };
  }
  if (fights.length > 0) {
    return {
      status: fights.length === 1 ? 'A fight is lining up' : `${fights.length} fights lining up`,
      fights,
      waitingPlayers: [],
    };
  }
  if (pub.suddenDeath) {
    return { status: 'Mass Brawl! Pulling players to the centre', fights: [], waitingPlayers: [] };
  }
  return {
    status: usefulPrompt(promptMessage) ?? 'Encounter decisions in progress',
    fights: [],
    waitingPlayers: [],
  };
}

function minigameWaitContext(pub: PublicRoomState, fights: WaitFightView[]): WaitContext {
  if (pub.suddenDeath && fights.length > 0) {
    return {
      status: 'Centre brawl underway',
      fights,
      waitingPlayers: [],
    };
  }
  if (fights.length === 0) {
    return { status: 'No fight this round. Watch the host screen', fights: [], waitingPlayers: [] };
  }
  if (fights.every((fight) => fight.status === 'Revealing results')) {
    return { status: 'Revealing results', fights, waitingPlayers: [] };
  }
  if (fights.some((fight) => fight.status === 'Lining up' || fight.status === 'Tapping ready' || fight.status === 'Starting')) {
    return {
      status: fights.length === 1 ? 'Fight lining up' : `${fights.length} fights lining up`,
      fights,
      waitingPlayers: [],
    };
  }
  return {
    status: fights.length === 1 ? 'Fight underway' : `${fights.length} fights underway`,
    fights,
    waitingPlayers: [],
  };
}

function showdownStatus(pub: PublicRoomState, fights: WaitFightView[]): string {
  const game = fights[0];
  if (pub.phase === 'ROUND_SUMMARY_AND_COLLAPSE') return 'Showdown results';
  if (!game) return 'Showdown starting';
  return `Showdown · ${game.title} · ${game.status}`;
}

function collapseStatus(pub: PublicRoomState): string {
  const falling = pub.map.filter((hex) => hex.cracking || hex.collapsed);
  if (pub.collapseCountdown || falling.some((hex) => hex.cracking)) return 'Collapsing outer hexes';
  if (pub.roundWashup?.collapsed.length) return 'Collapsing outer hexes';
  return 'Round results';
}

function liveFights(pub: PublicRoomState, youId: string, promptType: PlayerPrompt['type']): WaitFightView[] {
  const watching = promptType === 'wait' || promptType === 'spectate' || promptType === 'summary';
  if (pub.miniGames.length > 0) {
    return pub.miniGames
      .filter((game) => watching || !game.playerIds.includes(youId))
      .filter((game) => game.mode !== 'solo' || promptType === 'spectate' || promptType === 'wait')
      .map((game) => fightFromGame(pub, game));
  }
  return pub.encounters
    .filter((encounter) => encounter.playerIds.length >= 2)
    .map((encounter, index) => {
      const players = playersByIds(pub, encounter.playerIds);
      const kind = pub.showdown ? 'showdown' : encounter.kind === 'pair' ? 'duel' : 'brawl';
      return {
        id: `encounter-${index}-${encounter.hex.q}-${encounter.hex.r}`,
        kind,
        title: kind === 'showdown' ? 'Showdown' : kind === 'duel' ? 'Duel' : 'Brawl',
        status: 'Lining up',
        versus: versusLabel(players, kind),
        players,
      };
    });
}

function fightFromGame(pub: PublicRoomState, game: PublicMiniGame): WaitFightView {
  const players = playersByIds(pub, game.playerIds);
  const kind = fightKind(pub, game.mode, players.length);
  return {
    id: game.id,
    kind,
    title: GAME_TITLES[game.kind],
    status: fightStatusLabel(game, pub.serverNow),
    versus: versusLabel(players, kind),
    players,
  };
}

function fightKind(pub: PublicRoomState, mode: MiniGameMode, count: number): WaitFightView['kind'] {
  if (pub.showdown) return 'showdown';
  if (mode === 'solo') return 'mystery';
  if (mode === '1v1' || count === 2) return 'duel';
  return 'brawl';
}

function versusLabel(players: PublicPlayer[], kind: WaitFightView['kind']): string {
  if (players.length === 0) return kind === 'brawl' ? 'Brawl' : 'Duel';
  if (players.length === 2) return `${players[0]!.name} vs ${players[1]!.name}`;
  if (players.length <= 4) return players.map((player) => player.name).join(', ');
  return `${players.length} players`;
}

function pendingMovers(pub: PublicRoomState): PublicPlayer[] {
  if (pub.phase !== 'MOVEMENT') return [];
  return pub.players.filter((player) => player.isAlive && !player.moveLocked);
}

function playersByIds(pub: PublicRoomState, ids: string[]): PublicPlayer[] {
  return ids
    .map((id) => pub.players.find((player) => player.id === id))
    .filter((player): player is PublicPlayer => Boolean(player));
}

function usefulPrompt(message?: string): string | null {
  const text = message?.trim();
  if (!text || GENERIC_WAIT.test(text)) return null;
  return text;
}
