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
  endsAt: number | null;
  action: string | null;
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

function waitResult(
  status: string,
  fights: WaitFightView[] = [],
  waitingPlayers: PublicPlayer[] = [],
  endsAt: number | null = null,
  action: string | null = null,
): WaitContext {
  return { status, fights, waitingPlayers, endsAt, action };
}

export function readyWaitNames(pub: PublicRoomState): string[] {
  const required = pub.players.filter((player) => {
    if (pub.phase === 'NEXT_ROUND_READY' && !player.isAlive) return false;
    if (pub.phase === 'LOBBY' || pub.phase === 'ROLE_REVEAL' || pub.phase === 'NEXT_ROUND_READY') {
      return player.isBot || player.connected;
    }
    return false;
  });
  return required.filter((player) => !player.ready).map((player) => player.name);
}

export function formatNameList(names: string[]): string {
  if (names.length === 0) return '';
  if (names.length === 1) return names[0]!;
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

export function buildWaitContext(input: WaitContextInput): WaitContext {
  const { pub, youId } = input;
  const fights = liveFights(pub, youId, input.promptType);
  const waitingPlayers = pendingMovers(pub);
  const you = pub.players.find((player) => player.id === youId);

  if (pub.paused) {
    return waitResult('The host paused the match. Timers are frozen until the host resumes.', [], [], null, 'Wait for the host to resume');
  }

  if (pub.phase === 'GAME_OVER') {
    const winner = pub.players.find((player) => player.id === pub.winnerId);
    return waitResult(winner ? `${winner.name} wins the match` : 'Match over');
  }

  if (pub.showdown) {
    return waitResult(showdownStatus(pub, fights), fights, [], pub.phaseEndsAt);
  }

  if (pub.phase === 'MOVEMENT') {
    return movementContext(pub, waitingPlayers, Boolean(input.submittedMove));
  }

  if (pub.phase === 'REVEAL_AND_BOX') {
    return waitResult(pub.roundUpBanner ?? 'Revealing the board. Fights start when the reveal ends.', [], [], pub.phaseEndsAt);
  }

  if (pub.phase === 'ENCOUNTER_DECISION') {
    return encounterContext(pub, youId, fights, input.promptMessage);
  }

  if (pub.phase === 'MINIGAMES_AND_BOXES') {
    return minigameWaitContext(pub, fights, youId);
  }

  if (pub.phase === 'ROUND_SUMMARY_AND_COLLAPSE') {
    return waitResult(`${collapseStatus(pub)}. Read the result. Ready-up starts when this ends.`, [], [], pub.phaseEndsAt, 'Read the result');
  }

  if (pub.phase === 'NEXT_ROUND_READY' || pub.phase === 'ROLE_REVEAL' || pub.phase === 'LOBBY') {
    return readyContext(pub, you);
  }

  const fallback = usefulPrompt(input.promptMessage) ?? 'Watch the host screen';
  return waitResult(fallback, fights, [], pub.phaseEndsAt);
}

function readyContext(pub: PublicRoomState, you: PublicPlayer | undefined): WaitContext {
  const missing = readyWaitNames(pub);
  const youNeedReady = Boolean(you && !you.ready && (you.isAlive || pub.phase !== 'NEXT_ROUND_READY') && (you.isBot || you.connected));
  if (pub.phase === 'LOBBY' && pub.lobbyWaitingForPlayers) {
    return waitResult('Waiting for more players to join. The host can start when at least 2 players are here.', [], [], pub.phaseEndsAt, youNeedReady ? 'Tap Ready' : null);
  }
  if (pub.allReadyCountdown) {
    return waitResult('Everyone required is ready. Next game starts when the countdown ends.', [], [], pub.phaseEndsAt, 'Watch the host screen');
  }
  const who = missing.length ? `Waiting for ${formatNameList(missing)} to tap Ready.` : 'Waiting for the remaining players to tap Ready.';
  const when = pub.phase === 'LOBBY' ? 'The match starts when everyone is ready, or when the lobby timer ends.' : 'The next game starts when everyone required is ready, or when the timer ends.';
  return waitResult(`${who} ${when}`, [], [], pub.phaseEndsAt, youNeedReady ? 'Tap Ready' : 'Wait for the named players');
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
    return waitResult('Mass Brawl! Pulling players to the centre. The fight starts when this ends.', [], [], pub.phaseEndsAt);
  }
  if (pub.roundUpBanner) {
    return waitResult(pub.roundUpBanner, [], waitingPlayers, pub.phaseEndsAt);
  }
  if (waitingPlayers.length === 0) {
    return waitResult('Moves resolving. The board reveals when this ends.', [], [], pub.phaseEndsAt);
  }
  const names = formatNameList(waitingPlayers.map((player) => player.name));
  const choosing = `Waiting for ${names} to lock a move.`;
  return waitResult(
    submittedMove ? `Move locked in. ${choosing} The board reveals when everyone has moved or the timer ends.` : `${choosing} Tap a hex or Stay.`,
    [],
    waitingPlayers,
    pub.phaseEndsAt,
    submittedMove ? null : 'Tap a hex or Stay',
  );
}

function encounterContext(
  pub: PublicRoomState,
  youId: string,
  fights: WaitFightView[],
  promptMessage?: string,
): WaitContext {
  const yours = fights.find((fight) => fight.players.some((player) => player.id === youId));
  if (yours) {
    return waitResult(
      yours.kind === 'brawl' ? 'Brawl starting. The game begins when the lineup ends.' : 'Duel starting. The game begins when the lineup ends.',
      fights,
      [],
      pub.phaseEndsAt,
    );
  }
  if (fights.length > 0) {
    const names = formatNameList(fights.flatMap((fight) => fight.players.map((player) => player.name)));
    return waitResult(
      `Waiting for ${names} to finish lining up. Your next screen starts when their fight begins.`,
      fights,
      [],
      pub.phaseEndsAt,
      'Watch the host screen',
    );
  }
  if (pub.suddenDeath) {
    return waitResult('Mass Brawl! Pulling players to the centre.', [], [], pub.phaseEndsAt);
  }
  return waitResult(
    usefulPrompt(promptMessage) ?? 'Encounter decisions in progress. Fights start when everyone has chosen or the timer ends.',
    [],
    [],
    pub.phaseEndsAt,
  );
}

function minigameWaitContext(pub: PublicRoomState, fights: WaitFightView[], youId: string): WaitContext {
  const yours = pub.miniGames.find((game) => game.playerIds.includes(youId));
  if (yours && (yours.status === 'done' || fightStatusLabel(yours, pub.serverNow) === 'Revealing results')) {
    return waitResult('Your game is finished. Read the answer. The round ends when every fight finishes.', fights, [], pub.phaseEndsAt, 'Read the answer');
  }
  if (pub.suddenDeath && fights.length > 0) {
    return waitResult('Centre brawl underway. Watch the host screen until the fight ends.', fights, [], pub.phaseEndsAt, 'Watch the host screen');
  }
  if (fights.length === 0) {
    return waitResult('No fight this round. Watch the host screen until the round ends.', [], [], pub.phaseEndsAt, 'Watch the host screen');
  }
  const names = formatNameList([...new Set(fights.flatMap((fight) => fight.players.map((player) => player.name)))]);
  if (fights.every((fight) => fight.status === 'Revealing results')) {
    return waitResult(`Revealing results for ${names}. The round ends when the reveal finishes.`, fights, [], pub.phaseEndsAt, 'Watch the host screen');
  }
  if (fights.some((fight) => fight.status === 'Lining up' || fight.status === 'Tapping ready' || fight.status === 'Starting')) {
    return waitResult(`Waiting for ${names} to start. The fight begins when everyone taps Start or the timer ends.`, fights, [], pub.phaseEndsAt, 'Watch the host screen');
  }
  return waitResult(`Waiting for ${names} to finish. The round ends when their fight ends.`, fights, [], pub.phaseEndsAt, 'Watch the host screen');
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
