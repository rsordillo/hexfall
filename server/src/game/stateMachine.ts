import { randomUUID } from 'node:crypto';
import type {
  AgeBracket,
  Avatar,
  Axial,
  CraftItem,
  DamageEvent,
  EncounterChoice,
  MiniGameKind,
  MiniGameMode,
  MysteryChoice,
  Phase,
  PlayerPrompt,
  PowerItem,
  PrivatePlayerState,
  PublicRoomState,
  Resources,
  Role,
  StateSyncPayload,
  Inventory,
} from '../../../shared/types.ts';
import { PRESET_AVATARS } from '../../../shared/types.ts';
import {
  crackingDropCount,
  currentActiveRing,
  generateMap,
  hexDistance,
  hexKey,
  hexRing,
  inwardPushTarget,
  isHexActive,
  legalMovesFor,
  onlyCentreRemains,
  sameHex,
  selectCrackingTiles,
  spawnPositions,
  type MapHex,
} from './mapGen.ts';
import { classifyGroup, groupLivingByHex, pairFightTriggered } from './encounters.ts';
import { grantRandomResources, pickSoloChallenge, rollMysteryBox } from './mysteryBox.ts';
import { applyEdgeToTrivia, isAgeBracket, pickTrivia, type TriviaQuestion } from './triviaBank.ts';
import {
  estimateEffectiveError,
  estimateHint,
  estimateSoloTolerance,
  pickEstimate,
  type EstimateQuestion,
} from './estimateBank.ts';
import { createRng, type Rng } from './rng.ts';


export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 20;
export const START_LIVES = 3;
export const MAX_LIVES = 4;
export const AVATAR_MAX_BYTES = 100 * 1024;
export const DISCONNECT_GRACE_MS = 10_000;

const BASE_TIMERS: Record<Phase, number> = {
  LOBBY: 30000,
  ROLE_REVEAL: 7000,
  MOVEMENT: 20000,
  REVEAL_AND_BOX: 12000,
  ENCOUNTER_DECISION: 15000,
  MINIGAMES_AND_BOXES: 18000,
  ROUND_SUMMARY_AND_COLLAPSE: 8000,
  NEXT_ROUND_READY: 30000,
  GAME_OVER: 0,
};

export interface InternalPlayer {
  id: string;
  token: string;
  name: string;
  avatar: Avatar;
  lives: number;
  shields: number;
  inventory: Inventory;
  shieldArmed: boolean;
  doubleMoveArmed: boolean;
  resources: Resources;
  edge: number;
  role: Role;
  isAlive: boolean;
  connected: boolean;
  disconnectedAt: number | null;
  q: number;
  r: number;
  accusationUsed: boolean;
  pendingMove: Axial | null;
  mysteryChoice: MysteryChoice | null;
  mysteryOutcome: 'resources' | 'challenge' | 'skip' | null;
  encounterChoice: EncounterChoice | null;
  poisonTargetId: string | null;
  poisonDecided: boolean;
  ready: boolean;
  miniGameSubmitted: boolean;
  miniGameScore: number | null;
  usedEdgeThisGame: boolean;
  isBot: boolean;
  ageBracket: AgeBracket;
  onboarded: boolean;
}

export interface PendingPoison {
  murdererId: string;
  targetId: string;
  triggerRound: number;
}

export interface PendingAccusation {
  accuserId: string;
  targetId: string;
}

export interface MiniGameSession {
  id: string;
  kind: MiniGameKind;
  mode: MiniGameMode;
  playerIds: string[];
  hex: Axial | null;
  trivia: TriviaQuestion | null;
  triviaQuestions: TriviaQuestion[];
  triviaView: Record<string, { prompt: string; options: string[]; answer: number }>;
  triviaViews: Record<string, { prompt: string; options: string[]; answer: number }[]>;
  triviaProgress: Record<string, number>;
  triviaCorrect: Record<string, number>;
  triviaElapsed: Record<string, number>;
  estimate: EstimateQuestion | null;
  estimateGuesses: Record<string, number>;
  usedEstimateIds?: string[];
  reactionDelayMs: number;
  startedAt: number;
  durationMs: number;
  results: Record<string, number>;
  submitted: Record<string, boolean>;
  submittedAt: Record<string, number>;
}

export interface RoomSnapshot {
  roomCode: string;
  hostToken: string;
  joinUrlOverride: string | null;
  phase: Phase;
  round: number;
  phaseEndsAt: number | null;
  phaseStartedAt: number | null;
  players: InternalPlayer[];
  map: MapHex[];
  murdererId: string | null;
  pendingPoisons: PendingPoison[];
  poisonCooldownUntilRound: number;
  pendingAccusations: PendingAccusation[];
  pendingTraps: string[];
  miniGames: MiniGameSession[];
  damageFeed: DamageEvent[];
  lastSummary: DamageEvent[];
  winnerId: string | null;
  usedTriviaIds: string[];
  usedEstimateIds: string[];
  rngSeed: number;
  eventSeq: number;
  startingPlayerCount: number;
}

export interface GameRoomOptions {
  roomCode: string;
  hostToken?: string;
  seed?: number;
  timerScale?: number;
  now?: number;
}

function cloneResources(r: Resources): Resources {
  return { wood: r.wood, food: r.food, iron: r.iron };
}

function defaultAvatar(): Avatar {
  return { type: 'emoji', value: PRESET_AVATARS[0] };
}

export function avatarPayloadBytes(avatar: Avatar): number {
  if (avatar.type !== 'photo') return 0;
  const comma = avatar.dataUrl.indexOf(',');
  const b64 = comma >= 0 ? avatar.dataUrl.slice(comma + 1) : avatar.dataUrl;
  return Math.floor((b64.length * 3) / 4);
}

export function isValidAvatar(avatar: Avatar): boolean {
  if (!avatar || (avatar.type !== 'emoji' && avatar.type !== 'photo')) return false;
  if (avatar.type === 'emoji') {
    return typeof avatar.value === 'string' && avatar.value.length > 0 && avatar.value.length <= 8;
  }
  if (typeof avatar.dataUrl !== 'string' || !avatar.dataUrl.startsWith('data:image/')) return false;
  return avatarPayloadBytes(avatar) > 0 && avatarPayloadBytes(avatar) <= AVATAR_MAX_BYTES;
}

export class GameRoom {
  roomCode: string;
  hostToken: string;
  joinUrlOverride: string | null = null;
  phase: Phase = 'LOBBY';
  round = 0;
  phaseEndsAt: number | null = null;
  phaseStartedAt: number | null = null;
  players: InternalPlayer[] = [];
  map: MapHex[] = [];
  murdererId: string | null = null;
  pendingPoisons: PendingPoison[] = [];
  poisonCooldownUntilRound = 1;
  pendingAccusations: PendingAccusation[] = [];
  pendingTraps: string[] = [];
  miniGames: MiniGameSession[] = [];
  damageFeed: DamageEvent[] = [];
  lastSummary: DamageEvent[] = [];
  winnerId: string | null = null;
  usedTriviaIds = new Set<string>();
  usedEstimateIds = new Set<string>();
  rng: Rng;
  rngSeed: number;
  timerScale: number;
  eventSeq = 0;
  startingPlayerCount = 0;
  joinUrl = '';
  lanCandidates: string[] = [];

  constructor(opts: GameRoomOptions) {
    this.roomCode = opts.roomCode;
    this.hostToken = opts.hostToken ?? randomUUID();
    this.rngSeed = opts.seed ?? Math.floor(Math.random() * 1_000_000_000);
    this.rng = createRng(this.rngSeed);
    this.timerScale = opts.timerScale ?? Number(process.env.HEXFALL_TIMER_SCALE ?? '1');
  }

  static fromSnapshot(snap: RoomSnapshot, timerScale?: number): GameRoom {
    const room = new GameRoom({
      roomCode: snap.roomCode,
      hostToken: snap.hostToken,
      seed: snap.rngSeed,
      timerScale,
    });
    room.joinUrlOverride = snap.joinUrlOverride;
    room.phase = snap.phase;
    room.round = snap.round;
    room.phaseEndsAt = snap.phaseEndsAt;
    room.phaseStartedAt = snap.phaseStartedAt ?? null;
    room.players = snap.players.map((p) => ({
      ...p,
      onboarded: p.onboarded ?? snap.phase !== 'LOBBY',
      inventory: p.inventory ?? { shield: p.shields ?? 0, extraLife: 0, doubleMove: 0 },
      shieldArmed: p.shieldArmed ?? (p.shields ?? 0) > 0,
      doubleMoveArmed: Boolean(p.doubleMoveArmed),
    }));
    room.usedEstimateIds = new Set(snap.usedEstimateIds ?? []);
    room.map = (snap.map ?? []).map((h) => ({
      ...h,
      cracking: Boolean(h.cracking),
      danger: Boolean(h.danger) || h.tile === 'trap',
      tile: h.tile === 'trap' ? 'wood' : h.tile,
    }));
    room.startingPlayerCount = snap.startingPlayerCount ?? snap.players.length;
    room.murdererId = snap.murdererId;
    room.pendingPoisons = snap.pendingPoisons;
    room.poisonCooldownUntilRound = snap.poisonCooldownUntilRound;
    room.pendingAccusations = snap.pendingAccusations;
    room.pendingTraps = snap.pendingTraps ?? [];
    room.miniGames = snap.miniGames;
    room.damageFeed = snap.damageFeed;
    room.lastSummary = snap.lastSummary;
    room.winnerId = snap.winnerId;
    room.usedTriviaIds = new Set(snap.usedTriviaIds);
    room.eventSeq = snap.eventSeq;
    return room;
  }

  toSnapshot(): RoomSnapshot {
    return {
      roomCode: this.roomCode,
      hostToken: this.hostToken,
      joinUrlOverride: this.joinUrlOverride,
      phase: this.phase,
      round: this.round,
      phaseEndsAt: this.phaseEndsAt,
      phaseStartedAt: this.phaseStartedAt,
      players: this.players,
      map: this.map,
      murdererId: this.murdererId,
      pendingPoisons: this.pendingPoisons,
      poisonCooldownUntilRound: this.poisonCooldownUntilRound,
      pendingAccusations: this.pendingAccusations,
      pendingTraps: this.pendingTraps,
      miniGames: this.miniGames,
      damageFeed: this.damageFeed,
      lastSummary: this.lastSummary,
      winnerId: this.winnerId,
      usedTriviaIds: [...this.usedTriviaIds],
      usedEstimateIds: [...this.usedEstimateIds],
      rngSeed: this.rngSeed,
      eventSeq: this.eventSeq,
      startingPlayerCount: this.startingPlayerCount,
    };
  }

  nowMs(now?: number): number {
    return now ?? Date.now();
  }

  timerMs(phase: Phase): number {
    return Math.max(400, Math.round(BASE_TIMERS[phase] * this.timerScale));
  }

  living(): InternalPlayer[] {
    return this.players.filter((p) => p.isAlive);
  }

  playerById(id: string): InternalPlayer | undefined {
    return this.players.find((p) => p.id === id);
  }

  playerByToken(token: string): InternalPlayer | undefined {
    return this.players.find((p) => p.token === token);
  }

  addPlayer(name: string, avatar: Avatar, ageBracket: AgeBracket = '19-35', now = Date.now()): InternalPlayer {
    if (this.phase !== 'LOBBY') throw new Error('Match already started');
    if (this.players.length >= MAX_PLAYERS) throw new Error('Room is full');
    if (!isValidAvatar(avatar)) throw new Error('Invalid avatar');
    if (!isAgeBracket(ageBracket)) throw new Error('Pick an age bracket');
    const trimmed = name.trim().slice(0, 16);
    if (!trimmed) throw new Error('Name required');
    const player: InternalPlayer = {
      id: randomUUID(),
      token: randomUUID(),
      name: trimmed,
      avatar,
      lives: START_LIVES,
      shields: 0,
      inventory: { shield: 0, extraLife: 0, doubleMove: 0 },
      shieldArmed: false,
      doubleMoveArmed: false,
      resources: { wood: 1, food: 1, iron: 0 },
      edge: 0,
      role: 'SURVIVOR',
      isAlive: true,
      connected: true,
      disconnectedAt: null,
      q: 0,
      r: 0,
      accusationUsed: false,
      pendingMove: null,
      mysteryChoice: null,
      mysteryOutcome: null,
      encounterChoice: null,
      poisonTargetId: null,
      poisonDecided: false,
      ready: false,
      miniGameSubmitted: false,
      miniGameScore: null,
      usedEdgeThisGame: false,
      isBot: false,
      ageBracket,
      onboarded: false,
    };
    this.players.push(player);
    void now;
    return player;
  }

  addBot(): InternalPlayer {
    const names = ['Ash', 'Bee', 'Cal', 'Dot', 'Eli', 'Fay'];
    const faces = ['🐨', '🐰', '🦉', '🐙', '🦋', '🐢'];
    const idx = this.players.filter((p) => p.isBot).length;
    const bot = this.addPlayer(names[idx] ?? `Bot${idx + 1}`, { type: 'emoji', value: faces[idx] ?? '🎲' });
    bot.isBot = true;
    bot.connected = true;
    bot.onboarded = true;
    bot.ageBracket = this.rng.pick(['under18', '19-35', '36-60', '61+'] as AgeBracket[]);
    return bot;
  }

  fillBots(target = 6): void {
    if (this.phase !== 'LOBBY') throw new Error('Bots can only join the lobby');
    while (this.players.length < Math.min(target, MAX_PLAYERS) && this.players.filter((p) => p.isBot).length < 5) {
      this.addBot();
    }
  }

  completeOnboarding(playerId: string): void {
    const player = this.playerById(playerId);
    if (!player) throw new Error('Unknown player');
    player.onboarded = true;
  }

  kickPlayer(playerId: string): void {
    const player = this.playerById(playerId);
    if (!player) throw new Error('Unknown player');
    if (this.phase !== 'LOBBY' && this.phase !== 'NEXT_ROUND_READY') {
      throw new Error('Kick only in the lobby or between rounds');
    }
    if (this.phase === 'LOBBY') {
      this.players = this.players.filter((p) => p.id !== playerId);
      return;
    }
    player.isAlive = false;
    player.lives = 0;
    player.connected = false;
  }

  kickAfk(): void {
    const afk = this.players.filter((p) => !p.isBot && !p.connected);
    for (const p of afk) this.kickPlayer(p.id);
  }

  skipTimer(now = Date.now()): void {
    this.expirePhase(now);
  }

  playAgain(): void {
    const kept = this.players.map((p) => ({
      id: p.id,
      token: p.token,
      name: p.name,
      avatar: p.avatar,
      isBot: p.isBot,
      connected: p.isBot ? true : p.connected,
      ageBracket: p.ageBracket,
    }));
    this.phase = 'LOBBY';
    this.round = 0;
    this.phaseEndsAt = null;
    this.phaseStartedAt = null;
    this.map = [];
    this.murdererId = null;
    this.pendingPoisons = [];
    this.poisonCooldownUntilRound = 1;
    this.pendingAccusations = [];
    this.pendingTraps = [];
    this.miniGames = [];
    this.damageFeed = [];
    this.lastSummary = [];
    this.winnerId = null;
    this.usedTriviaIds = new Set();
    this.usedEstimateIds = new Set();
    this.startingPlayerCount = 0;
    this.rngSeed = Math.floor(Math.random() * 1_000_000_000);
    this.rng = createRng(this.rngSeed);
    this.players = kept.map((p) => ({
      ...p,
      lives: START_LIVES,
      shields: 0,
      inventory: { shield: 0, extraLife: 0, doubleMove: 0 },
      shieldArmed: false,
      doubleMoveArmed: false,
      resources: { wood: 1, food: 1, iron: 0 },
      edge: 0,
      role: 'SURVIVOR' as const,
      isAlive: true,
      disconnectedAt: null,
      q: 0,
      r: 0,
      accusationUsed: false,
      pendingMove: null,
      mysteryChoice: null,
      mysteryOutcome: null,
      encounterChoice: null,
      poisonTargetId: null,
      poisonDecided: false,
      ready: false,
      miniGameSubmitted: false,
      miniGameScore: null,
      usedEdgeThisGame: false,
      ageBracket: p.ageBracket,
      onboarded: true,
    }));
  }

  reconnect(token: string): InternalPlayer {
    const player = this.playerByToken(token);
    if (!player) throw new Error('Unknown player token');
    player.connected = true;
    player.disconnectedAt = null;
    return player;
  }

  markDisconnected(playerId: string, now = Date.now()): void {
    const player = this.playerById(playerId);
    if (!player) return;
    player.connected = false;
    player.disconnectedAt = now;
  }

  startGame(now = Date.now()): void {
    if (this.phase !== 'LOBBY') throw new Error('Already started');
    if (this.players.length < MIN_PLAYERS) throw new Error('Need at least 2 players');
    if (this.players.some((p) => !p.isBot && !p.onboarded)) throw new Error('Everyone must finish the how-to-play guide');
    if (this.players.some((p) => !p.isBot && !p.connected)) throw new Error('Every seat must be connected');
    this.startingPlayerCount = this.players.length;
    this.map = generateMap(this.rng, this.startingPlayerCount);
    const spawns = spawnPositions(this.players.length, this.rng);
    this.players.forEach((p, i) => {
      const spawn = spawns[i]!;
      p.q = spawn.q;
      p.r = spawn.r;
      p.lives = START_LIVES;
      p.shields = 0;
      p.inventory = { shield: 0, extraLife: 0, doubleMove: 0 };
      p.shieldArmed = false;
      p.doubleMoveArmed = false;
      p.resources = { wood: 1, food: 1, iron: 0 };
      p.edge = 0;
      p.isAlive = true;
      p.accusationUsed = false;
      p.role = 'SURVIVOR';
      p.ready = false;
    });
    const murderer = this.rng.pick(this.players);
    murderer.role = 'MURDERER';
    this.murdererId = murderer.id;
    this.round = 1;
    this.poisonCooldownUntilRound = 1;
    this.pendingPoisons = [];
    this.pendingAccusations = [];
    this.enterPhase('ROLE_REVEAL', now);
  }

  markReady(playerId: string, now = Date.now()): void {
    const player = this.playerById(playerId);
    if (!player) return;
    if (this.phase === 'LOBBY') {
      player.ready = true;
      this.maybeStartLobbyCountdown(now);
      return;
    }
    if (this.phase !== 'ROLE_REVEAL' && this.phase !== 'NEXT_ROUND_READY') return;
    if (!player.isAlive && this.phase === 'NEXT_ROUND_READY') return;
    player.ready = true;
    this.maybeAdvance(now);
  }

  maybeStartLobbyCountdown(now = Date.now()): void {
    if (this.phase !== 'LOBBY') return;
    const ready = this.players.filter((p) => p.ready).length;
    if (ready >= MIN_PLAYERS && this.players.length >= MIN_PLAYERS) {
      if (!this.phaseEndsAt) {
        this.phaseStartedAt = now;
        this.phaseEndsAt = now + this.timerMs('LOBBY');
      }
      if (this.players.every((p) => p.ready)) this.startGame(now);
    }
  }

  submitMove(playerId: string, target: Axial, now = Date.now()): void {
    if (this.phase !== 'MOVEMENT') throw new Error('Not in movement');
    const player = this.requireLiving(playerId);
    const legal = legalMovesFor({ q: player.q, r: player.r }, this.map, player.doubleMoveArmed ? 2 : 1);
    if (!legal.some((h) => sameHex(h, target))) throw new Error('Illegal move');
    player.pendingMove = { q: target.q, r: target.r };
    this.maybeAdvance(now);
  }

  craft(playerId: string, item: CraftItem): void {
    if (this.phase !== 'MOVEMENT') throw new Error('Crafting is only allowed during Movement');
    const player = this.requireLiving(playerId);
    if (item === 'shield') {
      if (player.shields > 0 || player.shieldArmed) throw new Error('Already shielded');
      if (player.resources.wood < 2 || player.resources.iron < 1) throw new Error('Need 2 Wood and 1 Iron');
      player.resources.wood -= 2;
      player.resources.iron -= 1;
      player.shields = 1;
      player.shieldArmed = true;
      player.inventory.shield = 1;
      return;
    }
    if (item === 'medkit') {
      if (player.lives >= MAX_LIVES) throw new Error('Already at max lives');
      if (player.resources.food < 2 || player.resources.wood < 1) throw new Error('Need 2 Food and 1 Wood');
      player.resources.food -= 2;
      player.resources.wood -= 1;
      player.lives = Math.min(MAX_LIVES, player.lives + 1);
      return;
    }
    if (item === 'doubleMove') {
      this.usePower(playerId, 'doubleMove');
      return;
    }
    throw new Error('Unknown item');
  }

  usePower(playerId: string, item: PowerItem): void {
    const player = this.requireLiving(playerId);
    if (item === 'doubleMove') {
      if (this.phase !== 'MOVEMENT') throw new Error('Double Move is used during Movement');
      if (player.doubleMoveArmed) {
        player.doubleMoveArmed = false;
        return;
      }
      if (player.resources.wood < 1 || player.resources.food < 1 || player.resources.iron < 1) {
        throw new Error('Need 1 Wood, 1 Food and 1 Iron');
      }
      player.doubleMoveArmed = true;
      return;
    }
    if (item === 'shield') {
      this.craft(playerId, 'shield');
      return;
    }
    if (item === 'extraLife') {
      this.craft(playerId, 'medkit');
      return;
    }
    throw new Error('Unknown power');
  }

  accuse(playerId: string, targetId: string, now = Date.now()): void {
    if (this.phase !== 'MOVEMENT') throw new Error('Accusations happen during Movement');
    const accuser = this.requireLiving(playerId);
    if (accuser.role !== 'SURVIVOR') throw new Error('Only Survivors can accuse');
    if (accuser.accusationUsed) throw new Error('Accusation already used');
    const target = this.playerById(targetId);
    if (!target || !target.isAlive || target.id === accuser.id) throw new Error('Invalid accusation target');
    accuser.accusationUsed = true;
    this.pendingAccusations.push({ accuserId: accuser.id, targetId: target.id });
    this.maybeAdvance(now);
  }

  submitMystery(playerId: string, choice: MysteryChoice, now = Date.now()): void {
    if (this.phase !== 'REVEAL_AND_BOX') throw new Error('No Mystery Box right now');
    const player = this.requireLiving(playerId);
    if (!this.isSolo(player)) throw new Error('Mystery Box is only for solo hexes');
    player.mysteryChoice = choice;
    this.maybeAdvance(now);
  }

  submitEncounter(playerId: string, choice: EncounterChoice, now = Date.now()): void {
    if (this.phase !== 'ENCOUNTER_DECISION') throw new Error('No encounter decision right now');
    const player = this.requireLiving(playerId);
    if (!this.pairPartners(player)) throw new Error('Not in a 2-player encounter');
    player.encounterChoice = choice;
    this.maybeAdvance(now);
  }

  submitPoison(playerId: string, targetId: string, now = Date.now()): void {
    if (this.phase !== 'ENCOUNTER_DECISION') throw new Error('Poison is chosen during Encounters');
    const murderer = this.requireLiving(playerId);
    if (murderer.role !== 'MURDERER') throw new Error('Only the Murderer can poison');
    if (this.round < this.poisonCooldownUntilRound) throw new Error('Poison is on cooldown');
    const targets = this.coLocatedOthers(murderer);
    if (!targets.some((p) => p.id === targetId)) throw new Error('Target is not on your hex');
    murderer.poisonTargetId = targetId;
    murderer.poisonDecided = true;
    this.maybeAdvance(now);
  }

  skipPoison(playerId: string, now = Date.now()): void {
    if (this.phase !== 'ENCOUNTER_DECISION') throw new Error('Poison is chosen during Encounters');
    const murderer = this.requireLiving(playerId);
    if (murderer.role !== 'MURDERER') throw new Error('Only the Murderer can poison');
    murderer.poisonTargetId = null;
    murderer.poisonDecided = true;
    this.maybeAdvance(now);
  }

  submitMinigame(
    playerId: string,
    payload: {
      gameId: string;
      precisionPos?: number;
      triviaIndex?: number;
      elapsedMs?: number;
      reactionMs?: number;
      falseStart?: boolean;
      estimateGuess?: number;
    },
    now = Date.now(),
  ): void {
    if (this.phase !== 'MINIGAMES_AND_BOXES') throw new Error('No mini-game right now');
    const player = this.requireLiving(playerId);
    const game = this.miniGames.find((g) => g.id === payload.gameId);
    if (!game || !game.playerIds.includes(playerId)) throw new Error('Unknown mini-game');
    if (game.submitted[playerId]) return;
    if (game.kind === 'trivia') {
      this.submitTriviaAnswer(game, player, payload, now);
      this.maybeAdvance(now);
      return;
    }
    const score = this.scoreMinigame(game, player, payload);
    game.results[playerId] = score;
    game.submitted[playerId] = true;
    game.submittedAt[playerId] = now;
    player.miniGameSubmitted = true;
    player.miniGameScore = score;
    if (game.kind === 'estimate' && typeof payload.estimateGuess === 'number') {
      game.estimateGuesses[playerId] = payload.estimateGuess;
    }
    this.maybeAdvance(now);
  }

  private submitTriviaAnswer(
    game: MiniGameSession,
    player: InternalPlayer,
    payload: { triviaIndex?: number; elapsedMs?: number },
    now: number,
  ): void {
    const progress = game.triviaProgress[player.id] ?? 0;
    const view = game.triviaViews[player.id]?.[progress];
    if (!view) throw new Error('No trivia question');
    const elapsed = clamp(payload.elapsedMs ?? 12000, 0, 20000);
    game.triviaElapsed[player.id] = (game.triviaElapsed[player.id] ?? 0) + elapsed;
    if (payload.triviaIndex === view.answer) {
      game.triviaCorrect[player.id] = (game.triviaCorrect[player.id] ?? 0) + 1;
    }
    game.triviaProgress[player.id] = progress + 1;
    if ((game.triviaProgress[player.id] ?? 0) < 2) return;
    const correct = game.triviaCorrect[player.id] ?? 0;
    const totalElapsed = game.triviaElapsed[player.id] ?? 0;
    const score = correct * 1_000_000 - totalElapsed;
    game.results[player.id] = score;
    game.submitted[player.id] = true;
    game.submittedAt[player.id] = now;
    player.miniGameSubmitted = true;
    player.miniGameScore = score;
  }

  tick(now = Date.now()): boolean {
    let changed = false;
    if (this.phase === 'MINIGAMES_AND_BOXES') {
      for (const player of this.players) {
        if (!player.isAlive || player.connected || player.miniGameSubmitted) continue;
        if (player.disconnectedAt && now - player.disconnectedAt >= DISCONNECT_GRACE_MS) {
          const game = this.miniGames.find((g) => g.playerIds.includes(player.id) && !g.submitted[player.id]);
          if (game) {
            game.results[player.id] = -9999;
            game.submitted[player.id] = true;
            game.submittedAt[player.id] = now;
            player.miniGameSubmitted = true;
            player.miniGameScore = -9999;
            changed = true;
          }
        }
      }
    }
    if (this.phase === 'LOBBY' && this.phaseEndsAt && now >= this.phaseEndsAt && this.players.length >= MIN_PLAYERS) {
      this.startGame(now);
      return true;
    }
    if (this.phaseEndsAt && now >= this.phaseEndsAt && this.phase !== 'LOBBY' && this.phase !== 'GAME_OVER') {
      this.applyTimeoutDefaults();
      this.advancePhase(now);
      return true;
    }
    if (this.actBots(now)) changed = true;
    if (changed) this.maybeAdvance(now);
    return changed;
  }

  actBots(now = Date.now()): boolean {
    let acted = false;
    for (const bot of this.players.filter((p) => p.isBot && p.isAlive)) {
      try {
        const botReadyDelay = (this.phaseStartedAt ?? now) + 1000;
        if ((this.phase === 'ROLE_REVEAL' || this.phase === 'NEXT_ROUND_READY' || this.phase === 'LOBBY') && !bot.ready && now >= botReadyDelay) {
          this.markReady(bot.id, now);
          acted = true;
        } else if (this.phase === 'MOVEMENT' && !bot.pendingMove) {
          if (bot.shields <= 0 && bot.resources.wood >= 2 && bot.resources.iron >= 1 && this.rng.next() < 0.45) this.craft(bot.id, 'shield');
          else if (bot.resources.food >= 2 && bot.resources.wood >= 1 && bot.lives < MAX_LIVES && this.rng.next() < 0.5) {
            this.craft(bot.id, 'medkit');
          } else if (bot.resources.wood >= 1 && bot.resources.food >= 1 && bot.resources.iron >= 1 && this.rng.next() < 0.35) {
            this.usePower(bot.id, 'doubleMove');
          }
          const legal = legalMovesFor({ q: bot.q, r: bot.r }, this.map, bot.doubleMoveArmed ? 2 : 1);
          const dest = this.rng.pick(legal.length ? legal : [{ q: bot.q, r: bot.r }]);
          this.submitMove(bot.id, dest, now);
          acted = true;
        } else if (this.phase === 'REVEAL_AND_BOX' && this.soloPlayers().some((p) => p.id === bot.id) && !bot.mysteryChoice) {
          this.submitMystery(bot.id, this.rng.next() < 0.7 ? 'open' : 'skip', now);
          acted = true;
        } else if (this.phase === 'ENCOUNTER_DECISION') {
          if (this.pairPartners(bot) && !bot.encounterChoice) {
            this.submitEncounter(bot.id, this.rng.next() < 0.55 ? 'fight' : 'truce', now);
            acted = true;
          }
          if (bot.role === 'MURDERER' && !bot.poisonDecided) {
            const targets = this.coLocatedOthers(bot);
            if (targets.length && this.round >= this.poisonCooldownUntilRound && this.rng.next() < 0.6) {
              this.submitPoison(bot.id, this.rng.pick(targets).id, now);
            } else {
              this.skipPoison(bot.id, now);
            }
            acted = true;
          }
        } else if (this.phase === 'MINIGAMES_AND_BOXES' && !bot.miniGameSubmitted) {
          const game = this.miniGames.find((g) => g.playerIds.includes(bot.id));
          if (game) {
            this.submitBotMinigame(bot, game, now);
            acted = true;
          }
        }
      } catch {
        // Bot actions are best-effort so a single failure cannot stall the match.
      }
    }
    return acted;
  }

  private submitBotMinigame(bot: InternalPlayer, game: MiniGameSession, now: number): void {
    if (game.kind === 'precision') {
      const pos = 0.5 + (this.rng.next() - 0.5) * 0.35;
      this.submitMinigame(bot.id, { gameId: game.id, precisionPos: pos }, now);
      return;
    }
    if (game.kind === 'trivia') {
      const progress = game.triviaProgress[bot.id] ?? 0;
      const view = game.triviaViews[bot.id]?.[progress];
      if (!view) return;
      const correct = this.rng.next() < 0.7;
      const triviaIndex = correct ? view.answer : (view.answer + 1) % view.options.length;
      this.submitMinigame(bot.id, { gameId: game.id, triviaIndex, elapsedMs: 800 + this.rng.int(2500) }, now);
      return;
    }
    if (game.kind === 'estimate' && game.estimate) {
      const wobble = (this.rng.next() - 0.5) * game.estimate.tolerance * 2.4;
      this.submitMinigame(bot.id, { gameId: game.id, estimateGuess: game.estimate.answer + wobble, elapsedMs: 900 + this.rng.int(2200) }, now);
      return;
    }
    if (game.kind === 'blind') {
      this.submitMinigame(bot.id, { gameId: game.id, elapsedMs: 6400 + this.rng.int(1200) }, now);
      return;
    }
    const falseStart = this.rng.next() < 0.08;
    this.submitMinigame(bot.id, { gameId: game.id, falseStart, reactionMs: 180 + this.rng.int(280) }, now);
  }

  expirePhase(now = Date.now()): void {
    if (this.phase === 'GAME_OVER') return;
    if (this.phase === 'LOBBY') {
      if (this.players.length >= MIN_PLAYERS) this.startGame(now);
      return;
    }
    this.phaseEndsAt = now;
    this.tick(now);
  }

  setJoinUrlOverride(url: string | null): void {
    this.joinUrlOverride = url && url.trim() ? url.trim().replace(/\/$/, '') : null;
  }

  toPublicState(now = Date.now()): PublicRoomState {
    const activeRing = this.round === 0 ? 2 : currentActiveRing(this.map);
    const crackingNow =
      this.phase !== 'LOBBY' &&
      this.phase !== 'GAME_OVER' &&
      this.map.some((h) => h.cracking && !h.collapsed);
    const outerWarning = crackingNow;
    return {
      roomCode: this.roomCode,
      phase: this.phase,
      round: this.round,
      phaseEndsAt: this.phaseEndsAt,
      phaseStartedAt: this.phaseStartedAt,
      serverNow: now,
      players: this.players.map((p) => ({
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        lives: p.lives,
        shields: p.shields,
        isAlive: p.isAlive,
        connected: p.connected,
        q: p.q,
        r: p.r,
        resources: cloneResources(p.resources),
        isBot: p.isBot,
        ready: p.ready,
        ageBracket: p.ageBracket,
        onboarded: p.onboarded,
      })),
      map: this.map.map((h) => ({
        q: h.q,
        r: h.r,
        ring: h.ring,
        revealed: true,
        collapsed: h.collapsed,
        warning: Boolean(h.cracking && !h.collapsed),
        cracking: Boolean(h.cracking && !h.collapsed),
        danger: Boolean(h.danger && !h.collapsed),
        tile: h.tile,
      })),
      joinUrl: this.resolvedJoinUrl(),
      joinUrlOverride: this.joinUrlOverride,
      lanCandidates: this.lanCandidates,
      damageFeed: this.damageFeed.slice(-12),
      lastSummary: this.lastSummary,
      encounters: this.publicEncounters(),
      miniGames: this.miniGames.map((g) => ({
        id: g.id,
        kind: g.kind,
        mode: g.mode,
        playerIds: g.playerIds,
        hex: g.hex,
        status: g.playerIds.every((id) => g.submitted[id]) ? 'done' : 'running',
      })),
      winnerId: this.winnerId,
      murdererReveal:
        this.phase === 'GAME_OVER' && this.murdererId
          ? { id: this.murdererId, name: this.playerById(this.murdererId)?.name ?? 'Unknown' }
          : null,
      outerWarning,
      activeRing,
      collapseCountdown: crackingNow ? 1 : null,
      suddenDeath: this.isSuddenDeath(),
      readyCount: (this.phase === 'LOBBY' ? this.players : this.living()).filter((p) => p.ready).length,
      readyNeeded: this.phase === 'LOBBY' ? this.players.length : this.living().length,
      playerCount: this.players.length,
      minPlayers: MIN_PLAYERS,
      maxPlayers: MAX_PLAYERS,
    };
  }

  toPrivateState(playerId: string): PrivatePlayerState | null {
    const player = this.playerById(playerId);
    if (!player) return null;
    return {
      playerId: player.id,
      role: this.phase === 'LOBBY' ? null : player.role,
      resources: cloneResources(player.resources),
      inventory: { ...player.inventory },
      shieldArmed: player.shieldArmed,
      doubleMoveArmed: player.doubleMoveArmed,
      edge: player.edge,
      accusationUsed: player.accusationUsed,
      prompt: this.promptFor(player),
      submittedMove: Boolean(player.pendingMove),
      pendingMove: player.pendingMove ? { q: player.pendingMove.q, r: player.pendingMove.r } : null,
      submittedMystery: Boolean(player.mysteryChoice),
      submittedEncounter: Boolean(player.encounterChoice),
      submittedPoison: player.poisonDecided,
      submittedMiniGame: player.miniGameSubmitted,
    };
  }

  syncFor(playerId: string | null, youAreHost: boolean, now = Date.now()): StateSyncPayload {
    const full = this.toPublicState(now);
    return {
      public: playerId && !youAreHost ? this.scopeForPlayer(full, playerId) : full,
      private: playerId ? this.toPrivateState(playerId) : null,
      youAreHost,
    };
  }

  scopeForPlayer(state: PublicRoomState, playerId: string): PublicRoomState {
    const viewer = this.playerById(playerId);
    if (!viewer) return state;
    const origin = { q: viewer.q, r: viewer.r };
    const inVision = (q: number | null, r: number | null) =>
      q !== null && r !== null && hexDistance(origin, { q, r }) <= 2;
    return {
      ...state,
      players: state.players.map((p) =>
        p.id === playerId || inVision(p.q, p.r) ? p : { ...p, q: null, r: null },
      ),
      map: state.map.map((h) =>
        inVision(h.q, h.r)
          ? { ...h, revealed: true }
          : { ...h, revealed: false, tile: null, danger: false, warning: h.cracking, cracking: h.cracking },
      ),
      encounters: state.encounters.filter((e) => inVision(e.hex.q, e.hex.r)),
      miniGames: state.miniGames.map((g) =>
        g.hex && inVision(g.hex.q, g.hex.r) ? g : { ...g, hex: null },
      ),
    };
  }

  resolvedJoinUrl(): string {
    if (this.joinUrlOverride) return this.joinUrlOverride;
    return this.joinUrl;
  }

  /** Test helper: force positions after start. */
  placePlayer(playerId: string, q: number, r: number): void {
    const player = this.playerById(playerId);
    if (!player) throw new Error('Unknown player');
    player.q = q;
    player.r = r;
  }

  private requireLiving(playerId: string): InternalPlayer {
    const player = this.playerById(playerId);
    if (!player || !player.isAlive) throw new Error('Player is not active');
    return player;
  }

  private enterPhase(phase: Phase, now: number): void {
    this.phase = phase;
    if (phase === 'MOVEMENT') this.beginMovement();
    if (phase === 'REVEAL_AND_BOX') this.resolveMovementAndReveal();
    if (phase === 'ENCOUNTER_DECISION') this.beginEncounters();
    if (phase === 'MINIGAMES_AND_BOXES') this.beginMinigames(now);
    if (phase === 'ROUND_SUMMARY_AND_COLLAPSE') this.resolveSummary();
    if (phase === 'NEXT_ROUND_READY') {
      for (const p of this.players) p.ready = false;
    }
    this.resetPhaseInputs();
    this.phaseStartedAt = now;
    if (phase === 'GAME_OVER') this.phaseEndsAt = null;
    else if (phase === 'LOBBY') this.phaseEndsAt = null;
    else this.phaseEndsAt = now + this.timerMs(phase);

    if (phase === 'REVEAL_AND_BOX' && this.soloPlayers().length === 0) {
      this.phaseEndsAt = now + Math.min(this.timerMs(phase), Math.round(1500 * this.timerScale) || 400);
    }
    if (phase === 'ENCOUNTER_DECISION' && !this.needsEncounterInput()) {
      this.phaseEndsAt = now + Math.min(this.timerMs(phase), Math.round(1500 * this.timerScale) || 400);
    }
    if (phase === 'MINIGAMES_AND_BOXES' && this.miniGames.length === 0) {
      this.phaseEndsAt = now + Math.min(this.timerMs(phase), Math.round(1200 * this.timerScale) || 400);
    }
    if (phase === 'MOVEMENT' && this.isSuddenDeath()) {
      this.phaseEndsAt = now + Math.min(this.timerMs(phase), Math.round(2500 * this.timerScale) || 400);
    }
  }

  private resetPhaseInputs(): void {
    for (const p of this.players) {
      if (this.phase !== 'MOVEMENT') p.pendingMove = null;
      p.mysteryChoice = null;
      p.encounterChoice = null;
      p.poisonTargetId = null;
      p.poisonDecided = false;
      p.ready = this.phase === 'ROLE_REVEAL' || this.phase === 'NEXT_ROUND_READY' || this.phase === 'LOBBY' ? p.ready : false;
      p.miniGameSubmitted = false;
      p.miniGameScore = null;
      p.usedEdgeThisGame = false;
    }
    if (this.phase !== 'MINIGAMES_AND_BOXES') this.miniGames = [];
  }

  isSuddenDeath(): boolean {
    return this.round > 0 && this.map.length > 0 && onlyCentreRemains(this.map);
  }

  private beginMovement(): void {
    if (this.isSuddenDeath()) {
      for (const p of this.living()) {
        p.q = 0;
        p.r = 0;
        p.pendingMove = { q: 0, r: 0 };
      }
      for (const hex of this.map) hex.cracking = false;
      return;
    }
    this.markCrackingTiles();
  }

  private markCrackingTiles(): void {
    for (const hex of this.map) hex.cracking = false;
    const count = crackingDropCount(this.startingPlayerCount || this.players.length, this.round, this.living().length);
    if (count <= 0) return;
    const chosen = selectCrackingTiles(this.map, count, this.rng);
    for (const hex of chosen) hex.cracking = true;
  }

  private resolveMovementAndReveal(): void {
    for (const p of this.living()) {
      const dest = p.pendingMove ?? { q: p.q, r: p.r };
      const legal = legalMovesFor({ q: p.q, r: p.r }, this.map, p.doubleMoveArmed ? 2 : 1);
      const chosen = legal.some((h) => sameHex(h, dest)) ? dest : { q: p.q, r: p.r };
      if (p.doubleMoveArmed && hexDistance({ q: p.q, r: p.r }, chosen) === 2) {
        if (p.resources.wood >= 1 && p.resources.food >= 1 && p.resources.iron >= 1) {
          p.resources.wood -= 1;
          p.resources.food -= 1;
          p.resources.iron -= 1;
        }
      }
      p.doubleMoveArmed = false;
      p.q = chosen.q;
      p.r = chosen.r;
    }
    const landed = new Map<string, InternalPlayer[]>();
    for (const p of this.living()) {
      const key = hexKey(p.q, p.r);
      const list = landed.get(key) ?? [];
      list.push(p);
      landed.set(key, list);
    }
    for (const [key, group] of landed) {
      const [q, r] = key.split(',').map(Number);
      const hex = this.map.find((h) => h.q === q && h.r === r);
      if (!hex || hex.revealed) continue;
      hex.revealed = true;
      for (const p of group) {
        if (hex.tile === 'wood') p.resources.wood += 1;
        if (hex.tile === 'food') p.resources.food += 1;
        if (hex.tile === 'iron') p.resources.iron += 1;
        if (hex.danger) {
          this.pendingTraps.push(p.id);
        }
      }
    }
  }

  private beginEncounters(): void {
    for (const p of this.living()) {
      p.mysteryOutcome = null;
      if (this.isSolo(p) && p.mysteryChoice === 'open') {
        const roll = rollMysteryBox(this.rng);
        p.mysteryOutcome = roll;
        if (roll === 'resources') {
          grantRandomResources(p.resources, this.rng, 2);
        }
      } else if (this.isSolo(p)) {
        p.mysteryOutcome = 'skip';
      }
    }
  }

  private beginMinigames(now: number): void {
    this.miniGames = [];
    const sudden = this.isSuddenDeath();
    const groups = groupLivingByHex(this.living());
    for (const group of groups) {
      const kind = classifyGroup(group.playerIds.length, sudden && group.playerIds.length >= 2);
      if (kind === 'ffa' && group.playerIds.length >= 2) {
        this.miniGames.push(this.createMiniGame(this.pickFfaKind(), 'ffa', group.playerIds, group.hex, now));
      } else if (kind === 'pair') {
        const [aId, bId] = group.playerIds;
        const a = this.playerById(aId!)!;
        const b = this.playerById(bId!)!;
        if (pairFightTriggered(a.encounterChoice, b.encounterChoice)) {
          this.miniGames.push(this.createMiniGame(this.pickDuelKind(), '1v1', group.playerIds, group.hex, now));
        }
      }
    }
    for (const p of this.living()) {
      if (p.mysteryOutcome === 'challenge') {
        const soloKind = pickSoloChallenge(this.rng);
        this.miniGames.push(this.createMiniGame(soloKind, 'solo', [p.id], { q: p.q, r: p.r }, now));
      }
    }
    const murderer = this.murdererId ? this.playerById(this.murdererId) : undefined;
    if (murderer?.isAlive && murderer.poisonTargetId && this.round >= this.poisonCooldownUntilRound) {
      this.pendingPoisons.push({
        murdererId: murderer.id,
        targetId: murderer.poisonTargetId,
        triggerRound: this.round + 1,
      });
      this.poisonCooldownUntilRound = this.round + 2;
    }
  }

  private resolveSummary(): void {
    const feed: DamageEvent[] = [];
    this.lastSummary = feed;
    const aliveBefore = this.living();

    for (const trapId of this.pendingTraps) {
      const trapped = this.playerById(trapId);
      if (trapped?.isAlive) {
        this.applyLifeLoss(trapped, 'trap', `${trapped.name} triggered a trap! -1 life`, true, feed);
      }
    }
    this.pendingTraps = [];

    for (const game of this.miniGames) {
      this.finalizeMissingScores(game);
      if (game.mode === 'solo') {
        const pid = game.playerIds[0]!;
        const player = this.playerById(pid);
        if (!player?.isAlive) continue;
        const passed = this.soloPassed(game, player);
        if (passed) {
          if (player.edge < 1) player.edge = 1;
          feed.push(this.event('info', `${player.name} passed a solo challenge and earned an Edge token!`));
        } else {
          this.applyLifeLoss(player, 'mystery', `${player.name} failed a Mystery Box challenge. -1 life`, true, feed);
        }
      } else if (game.mode === '1v1') {
        const [aId, bId] = game.playerIds;
        const a = this.playerById(aId!);
        const b = this.playerById(bId!);
        if (!a || !b) continue;
        const sa = game.results[a.id] ?? -9999;
        const sb = game.results[b.id] ?? -9999;
        const winnerId = this.breakScoreTie(game, a.id, b.id, sa, sb);
        if (!winnerId) {
          feed.push(this.event('info', `${a.name} and ${b.name} tied their duel.`));
        } else {
          const winner = winnerId === a.id ? a : b;
          const loser = winnerId === a.id ? b : a;
          feed.push(this.event('duel', `${winner.name} won the duel against ${loser.name}.`));
          this.applyLifeLoss(loser, 'duel', `${loser.name} lost the duel. -1 life`, true, feed);
        }
      } else if (game.mode === 'ffa') {
        const scored = game.playerIds
          .map((id) => ({ player: this.playerById(id)!, score: game.results[id] ?? -9999 }))
          .filter((x) => x.player?.isAlive);
        if (scored.length === 0) continue;
        const lowest = Math.min(...scored.map((s) => s.score));
        const tied = scored.filter((s) => s.score === lowest);
        const losers =
          tied.length === 1
            ? tied
            : (() => {
                const slowest = Math.max(...tied.map((s) => game.submittedAt[s.player.id] ?? 0));
                const late = tied.filter((s) => (game.submittedAt[s.player.id] ?? 0) === slowest);
                return late.length === tied.length ? [] : late;
              })();
        feed.push(this.event('ffa', `Free-for-all on a crowded hex! Lowest score loses a life.`));
        if (losers.length === 0) {
          feed.push(this.event('info', 'The free-for-all ended in a dead tie.'));
        }
        for (const loser of losers) {
          this.applyLifeLoss(loser.player, 'ffa', `${loser.player.name} finished last in the free-for-all. -1 life`, true, feed);
        }
      }
    }

    for (const accusation of this.pendingAccusations) {
      const accuser = this.playerById(accusation.accuserId);
      const target = this.playerById(accusation.targetId);
      if (!accuser || !target) continue;
      if (target.id === this.murdererId) {
        if (accuser.isAlive) {
          accuser.lives = Math.min(MAX_LIVES, accuser.lives + 1);
          feed.push(this.event('heal', `${accuser.name} correctly accused the Murderer! +1 life`));
        }
        if (target.isAlive) {
          this.applyLifeLoss(target, 'accusation', `The accused Murderer, ${target.name}, loses 1 life!`, false, feed);
        }
      } else if (accuser.isAlive) {
        this.applyLifeLoss(accuser, 'accusation', `${accuser.name} accused the wrong player. -1 life`, false, feed);
      }
    }
    this.pendingAccusations = [];

    this.collapseCrackingTiles(feed);

    const triggering = this.pendingPoisons.filter((p) => p.triggerRound === this.round);
    this.pendingPoisons = this.pendingPoisons.filter((p) => p.triggerRound !== this.round);
    for (const poison of triggering) {
      const target = this.playerById(poison.targetId);
      if (!target?.isAlive) continue;
      this.applyLifeLoss(target, 'poison', `A shadow caught up with ${target.name}... -1 life!`, true, feed);
    }

    this.damageFeed.push(...feed);
    this.checkWinner(aliveBefore.filter((p) => !p.isAlive));
  }

  private collapseCrackingTiles(feed: DamageEvent[]): void {
    const cracking = this.map.filter((h) => h.cracking && !h.collapsed);
    if (cracking.length === 0) return;
    for (const hex of cracking) {
      hex.collapsed = true;
      hex.cracking = false;
    }
    for (const p of this.living()) {
      const hex = this.map.find((h) => h.q === p.q && h.r === p.r);
      if (hex && isHexActive(hex)) continue;
      this.applyLifeLoss(p, 'collapse', `${p.name} was stranded as a tile fell. -1 life`, true, feed);
      if (!p.isAlive) continue;
      const dest = inwardPushTarget({ q: p.q, r: p.r }, this.map);
      p.q = dest.q;
      p.r = dest.r;
      feed.push(this.event('info', `${p.name} was pushed to safe ground.`));
    }
    feed.push(
      this.event(
        'info',
        cracking.length === 1 ? 'A cracked tile fell away.' : `${cracking.length} cracked tiles fell away.`,
      ),
    );
    if (onlyCentreRemains(this.map)) {
      for (const p of this.living()) {
        p.q = 0;
        p.r = 0;
      }
      feed.push(this.event('info', 'Only the Centre Sanctuary remains. Sudden Death!'));
    }
  }

  private checkWinner(fallen: InternalPlayer[] = []): void {
    const alive = this.living();
    if (alive.length === 1) {
      this.winnerId = alive[0]!.id;
      return;
    }
    if (alive.length === 0 && fallen.length > 0) {
      const ranked = [...fallen].sort((a, b) => {
        const ra = a.resources.wood + a.resources.food + a.resources.iron;
        const rb = b.resources.wood + b.resources.food + b.resources.iron;
        if (rb !== ra) return rb - ra;
        return `${this.rngSeed}:${a.id}`.localeCompare(`${this.rngSeed}:${b.id}`);
      });
      this.winnerId = ranked[0]!.id;
    }
  }

  private breakScoreTie(game: MiniGameSession, aId: string, bId: string, sa: number, sb: number): string | null {
    if (sa !== sb) return sa > sb ? aId : bId;
    const ta = game.submittedAt[aId];
    const tb = game.submittedAt[bId];
    if (ta !== undefined && tb !== undefined && ta !== tb) return ta < tb ? aId : bId;
    return null;
  }

  private maybeAdvance(now: number): void {
    if (this.phase === 'LOBBY' || this.phase === 'GAME_OVER') return;
    if (this.allInputsIn()) this.advancePhase(now);
  }

  private allInputsIn(): boolean {
    const living = this.living();
    if (this.phase === 'ROLE_REVEAL' || this.phase === 'NEXT_ROUND_READY') return living.every((p) => p.ready);
    if (this.phase === 'MOVEMENT') {
      if (this.isSuddenDeath()) return true;
      return living.every((p) => p.pendingMove);
    }
    if (this.phase === 'REVEAL_AND_BOX') return this.soloPlayers().every((p) => p.mysteryChoice);
    if (this.phase === 'ENCOUNTER_DECISION') {
      const pairsReady = living.every((p) => !this.pairPartners(p) || p.encounterChoice);
      const murderer = this.murdererId ? this.playerById(this.murdererId) : undefined;
      const poisonNeeded = Boolean(
        murderer?.isAlive &&
          this.round >= this.poisonCooldownUntilRound &&
          this.coLocatedOthers(murderer).length > 0,
      );
      const poisonReady = !poisonNeeded || Boolean(murderer?.poisonDecided);
      return pairsReady && poisonReady;
    }
    if (this.phase === 'MINIGAMES_AND_BOXES') {
      return this.miniGames.every((g) => g.playerIds.every((id) => g.submitted[id]));
    }
    return false;
  }

  private applyTimeoutDefaults(): void {
    if (this.phase === 'ROLE_REVEAL' || this.phase === 'NEXT_ROUND_READY') {
      for (const p of this.living()) p.ready = true;
    }
    if (this.phase === 'MOVEMENT') {
      for (const p of this.living()) {
        if (!p.pendingMove) p.pendingMove = { q: p.q, r: p.r };
      }
    }
    if (this.phase === 'REVEAL_AND_BOX') {
      for (const p of this.soloPlayers()) {
        if (!p.mysteryChoice) p.mysteryChoice = 'skip';
      }
    }
    if (this.phase === 'ENCOUNTER_DECISION') {
      for (const p of this.living()) {
        if (this.pairPartners(p) && !p.encounterChoice) p.encounterChoice = 'truce';
      }
      const murderer = this.murdererId ? this.playerById(this.murdererId) : undefined;
      if (murderer?.isAlive && !murderer.poisonDecided) murderer.poisonDecided = true;
    }
    if (this.phase === 'MINIGAMES_AND_BOXES') {
      for (const game of this.miniGames) this.finalizeMissingScores(game);
    }
  }

  private advancePhase(now: number): void {
    if (this.phase === 'ROLE_REVEAL') {
      this.enterPhase('MOVEMENT', now);
      return;
    }
    if (this.phase === 'MOVEMENT') {
      this.enterPhase('REVEAL_AND_BOX', now);
      return;
    }
    if (this.phase === 'REVEAL_AND_BOX') {
      this.enterPhase('ENCOUNTER_DECISION', now);
      return;
    }
    if (this.phase === 'ENCOUNTER_DECISION') {
      this.enterPhase('MINIGAMES_AND_BOXES', now);
      return;
    }
    if (this.phase === 'MINIGAMES_AND_BOXES') {
      this.enterPhase('ROUND_SUMMARY_AND_COLLAPSE', now);
      return;
    }
    if (this.phase === 'ROUND_SUMMARY_AND_COLLAPSE') {
      if (this.winnerId || this.living().length <= 1) {
        this.winnerId = this.winnerId ?? this.living()[0]?.id ?? null;
        this.enterPhase('GAME_OVER', now);
        return;
      }
      this.round += 1;
      this.enterPhase('NEXT_ROUND_READY', now);
      return;
    }
    if (this.phase === 'NEXT_ROUND_READY') {
      this.enterPhase('MOVEMENT', now);
    }
  }

  private soloPlayers(): InternalPlayer[] {
    if (this.isSuddenDeath()) return [];
    return this.living().filter((p) => this.isSolo(p));
  }

  private isSolo(player: InternalPlayer): boolean {
    if (!player.isAlive) return false;
    return this.living().filter((p) => p.q === player.q && p.r === player.r).length === 1;
  }

  private pairPartners(player: InternalPlayer): InternalPlayer[] | null {
    if (this.isSuddenDeath()) return null;
    const group = this.living().filter((p) => p.q === player.q && p.r === player.r);
    return group.length === 2 ? group.filter((p) => p.id !== player.id) : null;
  }

  private coLocatedOthers(player: InternalPlayer): InternalPlayer[] {
    return this.living().filter((p) => p.id !== player.id && p.q === player.q && p.r === player.r);
  }

  private needsEncounterInput(): boolean {
    const living = this.living();
    if (living.some((p) => this.pairPartners(p))) return true;
    const murderer = this.murdererId ? this.playerById(this.murdererId) : undefined;
    return Boolean(
      murderer?.isAlive &&
        this.round >= this.poisonCooldownUntilRound &&
        this.coLocatedOthers(murderer).length > 0,
    );
  }

  private publicEncounters() {
    if (!['REVEAL_AND_BOX', 'ENCOUNTER_DECISION', 'MINIGAMES_AND_BOXES'].includes(this.phase)) return [];
    return groupLivingByHex(this.living()).map((g) => ({
      hex: g.hex,
      playerIds: g.playerIds,
      kind: classifyGroup(g.playerIds.length, this.isSuddenDeath() && g.playerIds.length >= 2),
    }));
  }

  private promptFor(player: InternalPlayer): PlayerPrompt {
    if (!player.isAlive && this.phase !== 'LOBBY' && this.phase !== 'GAME_OVER') {
      return { type: 'spectate', message: 'Eliminated' };
    }
    if (this.phase === 'LOBBY') return { type: 'lobby', message: player.ready ? 'Ready' : 'Tap ready' };
    if (this.phase === 'NEXT_ROUND_READY') return { type: 'ready', message: player.ready ? 'Ready' : 'Ready for next round' };
    if (this.phase === 'ROLE_REVEAL') {
      return {
        type: 'role',
        message: player.role === 'MURDERER' ? 'Murderer' : 'Survivor',
      };
    }
    if (this.phase === 'MOVEMENT') {
      const legal = legalMovesFor({ q: player.q, r: player.r }, this.map, player.doubleMoveArmed ? 2 : 1);
      return {
        type: 'move',
        legalMoves: legal,
        canStay: legal.some((h) => h.q === player.q && h.r === player.r),
        canCraftShield: player.shields <= 0 && player.resources.wood >= 2 && player.resources.iron >= 1,
        canCraftMedkit: player.lives < MAX_LIVES && player.resources.food >= 2 && player.resources.wood >= 1,
        canCraftDoubleMove: player.doubleMoveArmed || (player.resources.wood >= 1 && player.resources.food >= 1 && player.resources.iron >= 1),
        doubleMoveArmed: player.doubleMoveArmed,
        canAccuse: player.role === 'SURVIVOR' && !player.accusationUsed,
        accusationTargets: this.living()
          .filter((p) => p.id !== player.id)
          .map((p) => ({ id: p.id, name: p.name })),
      };
    }
    if (this.phase === 'REVEAL_AND_BOX') {
      if (this.isSolo(player) && !this.isSuddenDeath()) {
        return { type: 'mystery', message: 'Mystery Box' };
      }
      return { type: 'wait', message: 'Revealing' };
    }
    if (this.phase === 'ENCOUNTER_DECISION') {
      const partners = this.pairPartners(player);
      const poisonReady =
        player.role === 'MURDERER' &&
        this.round >= this.poisonCooldownUntilRound &&
        this.coLocatedOthers(player).length > 0;
      if (partners) {
        return {
          type: 'encounter',
          encounterPartners: partners.map((p) => ({ id: p.id, name: p.name })),
          poisonReady,
          poisonTargets: poisonReady ? this.coLocatedOthers(player).map((p) => ({ id: p.id, name: p.name })) : undefined,
        };
      }
      if (poisonReady) {
        return {
          type: 'poison',
          poisonReady: true,
          poisonTargets: this.coLocatedOthers(player).map((p) => ({ id: p.id, name: p.name })),
        };
      }
      return { type: 'wait', message: 'Waiting' };
    }
    if (this.phase === 'MINIGAMES_AND_BOXES') {
      const game = this.miniGames.find((g) => g.playerIds.includes(player.id));
      if (!game) return { type: 'wait', message: 'Watch the board' };
      const progress = game.triviaProgress[player.id] ?? 0;
      const trivia = game.triviaViews[player.id]?.[Math.min(progress, 1)];
      const question = game.triviaQuestions[Math.min(progress, 1)];
      const estimate = game.estimate;
      const submitted = Boolean(game.submitted[player.id]);
      const guess = game.estimateGuesses[player.id];
      return {
        type: 'minigame',
        miniGame: {
          id: game.id,
          kind: game.kind,
          mode: game.mode,
          trivia: trivia && question
            ? {
                id: question.id,
                prompt: trivia.prompt,
                options: trivia.options,
                questionNumber: Math.min(progress + 1, 2),
                questionCount: 2,
              }
            : undefined,
          estimate: estimate
            ? {
                id: estimate.id,
                prompt: estimate.prompt,
                unit: estimate.unit,
                tolerance: game.mode === 'solo' ? estimateSoloTolerance(estimate, player.usedEdgeThisGame) : estimate.tolerance,
                hint: player.usedEdgeThisGame ? estimateHint(estimate) : undefined,
              }
            : undefined,
          estimateReveal:
            estimate && submitted && guess !== undefined
              ? {
                  answer: estimate.answer,
                  unit: estimate.unit,
                  tolerance: estimate.tolerance,
                  guess,
                  markers: game.playerIds
                    .filter((id) => game.estimateGuesses[id] !== undefined)
                    .map((id) => ({
                      id,
                      name: this.playerById(id)?.name ?? 'Player',
                      guess: game.estimateGuesses[id]!,
                    })),
                }
              : undefined,
          reactionDelayMs: game.kind === 'reaction' ? game.reactionDelayMs : undefined,
          edgeActive: player.usedEdgeThisGame,
          durationMs: game.durationMs,
          remainingMs: Math.max(0, game.startedAt + game.durationMs - Date.now()),
        },
      };
    }
    if (this.phase === 'ROUND_SUMMARY_AND_COLLAPSE') {
      return { type: 'summary', message: 'Round over' };
    }
    return { type: 'wait', message: 'Match over' };
  }

  private createMiniGame(
    kind: MiniGameKind,
    mode: MiniGameMode,
    playerIds: string[],
    hex: Axial | null,
    now: number,
  ): MiniGameSession {
    const brackets = playerIds.map((id) => this.playerById(id)?.ageBracket ?? '19-35');
    const triviaQuestions: TriviaQuestion[] = [];
    if (kind === 'trivia') {
      for (let i = 0; i < 2; i++) {
        const question = pickTrivia(this.rng, this.usedTriviaIds, brackets, mode === 'solo');
        this.usedTriviaIds.add(question.id);
        triviaQuestions.push(question);
      }
    }
    const estimate = kind === 'estimate' ? pickEstimate(this.rng, this.usedEstimateIds) : null;
    if (estimate) this.usedEstimateIds.add(estimate.id);
    const triviaView: MiniGameSession['triviaView'] = {};
    const triviaViews: MiniGameSession['triviaViews'] = {};
    for (const id of playerIds) {
      const player = this.playerById(id)!;
      const edgeActive = player.edge > 0;
      if (edgeActive) {
        player.edge = 0;
        player.usedEdgeThisGame = true;
      }
      triviaViews[id] = triviaQuestions.map((question) =>
        edgeActive
          ? applyEdgeToTrivia(question, this.rng)
          : { prompt: question.prompt, options: [...question.options], answer: question.answer },
      );
      if (triviaViews[id][0]) triviaView[id] = triviaViews[id][0]!;
    }
    const durationMs =
      kind === 'precision' ? 8000 : kind === 'trivia' ? 20000 : kind === 'estimate' ? 15000 : kind === 'blind' ? 12000 : 9000;
    return {
      id: randomUUID(),
      kind,
      mode,
      playerIds: [...playerIds].sort(),
      hex,
      trivia: triviaQuestions[0] ?? null,
      triviaQuestions,
      triviaView,
      triviaViews,
      triviaProgress: {},
      triviaCorrect: {},
      triviaElapsed: {},
      estimate,
      estimateGuesses: {},
      reactionDelayMs: 2000 + this.rng.int(3000),
      startedAt: now,
      durationMs: Math.max(1500, Math.round(durationMs * Math.max(this.timerScale, 0.35))),
      results: {},
      submitted: {},
      submittedAt: {},
    };
  }

  private pickDuelKind(): MiniGameKind {
    return this.rng.pick(['precision', 'trivia', 'blind', 'reaction', 'estimate'] as MiniGameKind[]);
  }

  private pickFfaKind(): MiniGameKind {
    return this.rng.pick(['precision', 'trivia', 'blind', 'estimate'] as MiniGameKind[]);
  }

  private scoreMinigame(
    game: MiniGameSession,
    player: InternalPlayer,
    payload: {
      precisionPos?: number;
      triviaIndex?: number;
      elapsedMs?: number;
      reactionMs?: number;
      falseStart?: boolean;
      estimateGuess?: number;
    },
  ): number {
    if (game.kind === 'precision') {
      const pos = clamp(payload.precisionPos ?? 0, 0, 1);
      const dist = Math.abs(pos - 0.5);
      return Math.round((1 - dist * 2) * 1000);
    }
    if (game.kind === 'estimate') {
      if (!game.estimate || typeof payload.estimateGuess !== 'number' || !Number.isFinite(payload.estimateGuess)) return -9999;
      const error = estimateEffectiveError(payload.estimateGuess, game.estimate.answer, player.usedEdgeThisGame);
      return Math.round(1_000_000 - error * 1000);
    }
    if (game.kind === 'trivia') {
      const view = game.triviaView[player.id];
      const elapsed = clamp(payload.elapsedMs ?? 12000, 0, 20000);
      if (!view || payload.triviaIndex !== view.answer) return 0;
      return 100000 - elapsed;
    }
    if (game.kind === 'blind') {
      const elapsed = clamp(payload.elapsedMs ?? 0, 0, 20000);
      const buffer = player.usedEdgeThisGame ? 250 : 0;
      const delta = Math.max(0, Math.abs(elapsed - 7000) - buffer);
      return 10000 - delta;
    }
    if (payload.falseStart) return -1;
    const reaction = clamp(payload.reactionMs ?? 5000, 0, 8000);
    return 10000 - reaction;
  }

  private soloPassed(game: MiniGameSession, player: InternalPlayer): boolean {
    const score = game.results[player.id] ?? -9999;
    if (game.kind === 'trivia') return (game.triviaCorrect[player.id] ?? 0) >= 2;
    if (game.kind === 'estimate') {
      if (!game.estimate) return false;
      const guess = game.estimateGuesses[player.id];
      if (guess === undefined) return false;
      return Math.abs(guess - game.estimate.answer) <= estimateSoloTolerance(game.estimate, player.usedEdgeThisGame);
    }
    if (game.kind === 'precision') {
      const threshold = player.usedEdgeThisGame ? 700 : 760;
      return score >= threshold;
    }
    return score > 0;
  }

  private finalizeMissingScores(game: MiniGameSession): void {
    for (const id of game.playerIds) {
      if (game.submitted[id]) continue;
      if (game.kind === 'trivia') {
        const correct = game.triviaCorrect[id] ?? 0;
        game.results[id] = correct * 1_000_000 - (game.triviaElapsed[id] ?? 20000);
      } else {
        game.results[id] = game.mode === 'solo' ? -9999 : -5000;
      }
      game.submitted[id] = true;
      game.submittedAt[id] = Date.now();
      const player = this.playerById(id);
      if (player) {
        player.miniGameSubmitted = true;
        player.miniGameScore = game.results[id]!;
      }
    }
  }

  private applyLifeLoss(
    player: InternalPlayer,
    kind: DamageEvent['kind'],
    text: string,
    shieldable: boolean,
    feed: DamageEvent[] = this.damageFeed,
  ): void {
    if (!player.isAlive) return;
    if (shieldable && player.shields > 0) {
      player.shields -= 1;
      player.shieldArmed = false;
      player.inventory.shield = player.shields;
      feed.push(this.event('shield', `A shield shattered! ${player.name} was protected.`));
      return;
    }
    player.lives = Math.max(0, player.lives - 1);
    feed.push(this.event(kind, text));
    if (player.lives <= 0) {
      player.isAlive = false;
      feed.push(this.event('elim', `${player.name} has been eliminated.`));
    }
  }

  private event(kind: DamageEvent['kind'], text: string): DamageEvent {
    this.eventSeq += 1;
    return { id: `e${this.eventSeq}`, text, kind };
  }
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

export function generateRoomCode(existing: Set<string>): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  for (let attempt = 0; attempt < 200; attempt++) {
    let code = '';
    for (let i = 0; i < 4; i++) code += alphabet[Math.floor(Math.random() * alphabet.length)];
    if (!existing.has(code)) return code;
  }
  return randomUUID().slice(0, 4).toUpperCase();
}
