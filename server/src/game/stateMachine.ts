import { randomUUID } from 'node:crypto';
import type {
  Avatar,
  Axial,
  CraftItem,
  DamageEvent,
  EncounterChoice,
  MiniGameMode,
  MysteryChoice,
  Phase,
  PhaseScope,
  PlayerPrompt,
  PrivatePlayerState,
  PublicRoomState,
  Resources,
  Role,
  StateSyncPayload,
} from '../../../shared/types.ts';
import { PRESET_AVATARS } from '../../../shared/types.ts';
import {
  generateMap,
  hexDistance,
  hexKey,
  inwardPushTarget,
  legalMovesFor,
  sameHex,
  spawnPositions,
  type MapHex,
} from './mapGen.ts';
import { classifyGroup, groupLivingByHex, pairFightTriggered } from './encounters.ts';
import { grantRandomResources, rollMysteryBox } from './mysteryBox.ts';
import { applyEdgeToTrivia, pickTrivia, type TriviaQuestion } from './triviaBank.ts';
import { createRng, type Rng } from './rng.ts';


export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 20;
export const START_LIVES = 3;
export const MAX_LIVES = 4;
export const DISCONNECT_GRACE_MS = 10_000;
const NO_SHOW = -Infinity;

const BASE_TIMERS: Record<Phase, number> = {
  LOBBY: 0,
  ROLE_REVEAL: 5000,
  MOVEMENT: 20000,
  REVEAL_AND_BOX: 8000,
  ENCOUNTER_DECISION: 8000,
  MINIGAMES_AND_BOXES: 15000,
  ROUND_SUMMARY_AND_COLLAPSE: 5000,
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
  resources: Resources;
  edge: number;
  role: Role;
  isAlive: boolean;
  connected: boolean;
  disconnectedAt: number | null;
  q: number;
  r: number;
  accusationUsed: boolean;
  accusationResult: 'correct' | 'wrong' | null;
  accusationRound: number | null;
  pendingAccusation: string | null;
  pendingCraft: CraftItem | null;
  pendingMove: Axial | null;
  moved: boolean;
  mysteryChoice: MysteryChoice | null;
  mysteryOutcome: 'resources' | 'challenge' | 'skip' | null;
  encounterChoice: EncounterChoice | null;
  poisonTargetId: string | null;
  poisonDecided: boolean;
  ready: boolean;
  miniGameSubmitted: boolean;
  miniGameMissed: boolean;
  isBot: boolean;
  onboarded: boolean;
  kicked: boolean;
  eliminatedRound: number | null;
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
  kind: 'trivia';
  mode: MiniGameMode;
  playerIds: string[];
  hex: Axial | null;
  trivia: TriviaQuestion | null;
  triviaView: Record<string, { prompt: string; options: string[]; answer: number }>;
  durationMs: number;
  results: Record<string, number>;
  submitted: Record<string, boolean>;
}

export interface GameRoomOptions {
  roomCode: string;
  hostToken?: string;
  seed?: number;
  timerScale?: number;
  minPlayers?: number;
}

function cloneResources(r: Resources): Resources {
  return { wood: r.wood, food: r.food, iron: r.iron };
}

function isValidAvatar(avatar: Avatar): boolean {
  return avatar?.type === 'emoji' && PRESET_AVATARS.some((value) => avatar.value === value);
}

export class GameRoom {
  roomCode: string;
  hostToken: string;
  joinUrlOverride: string | null = null;
  joinUrlLocked = false;
  phase: Phase = 'LOBBY';
  matchId: string | null = null;
  phaseId = 0;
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
  tieOrder: string[] = [];
  usedTriviaIds = new Set<string>();
  rng: Rng;
  rngSeed: number;
  timerScale: number;
  minPlayers: number;
  eventSeq = 0;
  joinUrl = '';
  lanCandidates: string[] = [];

  constructor(opts: GameRoomOptions) {
    this.roomCode = opts.roomCode;
    this.hostToken = opts.hostToken ?? randomUUID();
    this.rngSeed = opts.seed ?? Math.floor(Math.random() * 1_000_000_000);
    this.rng = createRng(this.rngSeed);
    this.timerScale = opts.timerScale ?? Number(process.env.HEXFALL_TIMER_SCALE ?? '1');
    this.minPlayers = opts.minPlayers ?? MIN_PLAYERS;
  }

  matchesPhase(scope: PhaseScope | undefined): boolean {
    return this.matchesMatch(scope) && scope?.phaseId === this.phaseId;
  }

  matchesMatch(scope: PhaseScope | undefined): boolean {
    return scope?.roomCode === this.roomCode && scope.matchId === this.matchId &&
      (this.matchId !== null || scope.phaseId === this.phaseId);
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
    return this.players.find((p) => p.token === token && !p.kicked);
  }

  addPlayer(name: string, avatar: Avatar): InternalPlayer {
    if (this.phase !== 'LOBBY') throw new Error('Match already started');
    if (this.players.length >= MAX_PLAYERS) throw new Error('Room is full');
    if (!isValidAvatar(avatar)) throw new Error('Invalid avatar');
    const trimmed = typeof name === 'string' ? name.normalize().trim().slice(0, 16).trimEnd() : '';
    if (!trimmed) throw new Error('Name required');
    if (this.hasName(trimmed)) throw new Error('That name is taken. Choose another.');
    const player: InternalPlayer = {
      id: randomUUID(),
      token: randomUUID(),
      name: trimmed,
      avatar,
      lives: START_LIVES,
      shields: 0,
      resources: { wood: 1, food: 1, iron: 0 },
      edge: 0,
      role: 'SURVIVOR',
      isAlive: true,
      connected: true,
      disconnectedAt: null,
      q: 0,
      r: 0,
      accusationUsed: false,
      accusationResult: null,
      accusationRound: null,
      pendingAccusation: null,
      pendingCraft: null,
      pendingMove: null,
      moved: false,
      mysteryChoice: null,
      mysteryOutcome: null,
      encounterChoice: null,
      poisonTargetId: null,
      poisonDecided: false,
      ready: false,
      miniGameSubmitted: false,
      miniGameMissed: false,
      isBot: false,
      onboarded: false,
      kicked: false,
      eliminatedRound: null,
    };
    this.players.push(player);
    this.joinUrlLocked = true;
    return player;
  }

  addBot(): InternalPlayer {
    const names = ['Ash', 'Bee', 'Cal', 'Dot', 'Eli', 'Fay'];
    const faces = ['🐨', '🐰', '🦉', '🐙', '🦋', '🐢'];
    let idx = 0;
    const name = () => names[idx] ?? `Bot${idx + 1}`;
    while (this.hasName(name())) idx++;
    const bot = this.addPlayer(name(), { type: 'emoji', value: faces[idx] ?? '🎲' });
    bot.isBot = true;
    bot.connected = true;
    bot.onboarded = true;
    return bot;
  }

  private hasName(name: string): boolean {
    return this.players.some((p) => p.name.toLowerCase() === name.toLowerCase());
  }

  fillBots(target = 6): void {
    if (this.phase !== 'LOBBY') throw new Error('Bots can only join the lobby');
    while (this.players.length < Math.min(target, MAX_PLAYERS) && this.players.filter((p) => p.isBot).length < 5) {
      this.addBot();
    }
  }

  completeOnboarding(playerId: string): void {
    const player = this.requireLiving(playerId);
    if (this.phase !== 'LOBBY') throw new Error('Onboarding is only available in the lobby');
    player.onboarded = true;
  }

  kickPlayer(playerId: string, now = Date.now()): void {
    if (this.phase === 'NEXT_ROUND_READY') this.requireBeforeDeadline(now);
    this.removePlayer(playerId);
    this.afterKick(now);
  }

  private removePlayer(playerId: string): void {
    const player = this.playerById(playerId);
    if (!player) throw new Error('Unknown player');
    if (this.phase === 'LOBBY') {
      this.players = this.players.filter((p) => p.id !== playerId);
      return;
    }
    if (this.phase !== 'NEXT_ROUND_READY' || !player.isAlive) throw new Error('Kick living players only between rounds');
    player.kicked = true;
    player.isAlive = false;
    player.lives = 0;
    player.connected = false;
    player.eliminatedRound = this.round - 1;
    this.pendingPoisons = this.pendingPoisons.filter((p) => p.targetId !== playerId);
  }

  private afterKick(now: number): void {
    if (this.phase !== 'NEXT_ROUND_READY') return;
    this.checkWinner();
    if (this.winnerId) this.enterPhase('GAME_OVER', now);
    else this.maybeAdvance(now);
  }

  kickAfk(now = Date.now()): void {
    if (this.phase !== 'LOBBY' && this.phase !== 'NEXT_ROUND_READY') throw new Error('Kick only between rounds');
    if (this.phase === 'NEXT_ROUND_READY') this.requireBeforeDeadline(now);
    if (this.phase === 'NEXT_ROUND_READY' && !this.living().some((p) => p.connected)) {
      throw new Error('No players are connected. Wait for them or end the room.');
    }
    const afk = this.players.filter((p) => !p.isBot && !p.connected && (this.phase === 'LOBBY' || p.isAlive));
    for (const p of afk) this.removePlayer(p.id);
    this.afterKick(now);
  }

  skipTimer(now = Date.now()): void {
    if (this.phase !== 'NEXT_ROUND_READY') throw new Error('Only ready-up can be skipped');
    this.advancePhase(now);
  }

  playAgain(): void {
    if (this.phase !== 'GAME_OVER') throw new Error('Finish this match first');
    this.phase = 'LOBBY';
    this.matchId = null;
    this.phaseId += 1;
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
    this.rngSeed = Math.floor(Math.random() * 1_000_000_000);
    this.rng = createRng(this.rngSeed);
    this.players = this.players.filter((p) => !p.kicked).map((p) => ({
      ...p,
      lives: START_LIVES,
      shields: 0,
      resources: { wood: 1, food: 1, iron: 0 },
      edge: 0,
      role: 'SURVIVOR' as const,
      isAlive: true,
      disconnectedAt: null,
      q: 0,
      r: 0,
      accusationUsed: false,
      accusationResult: null,
      accusationRound: null,
      pendingAccusation: null,
      pendingCraft: null,
      pendingMove: null,
      moved: false,
      mysteryChoice: null,
      mysteryOutcome: null,
      encounterChoice: null,
      poisonTargetId: null,
      poisonDecided: false,
      ready: false,
      miniGameSubmitted: false,
      miniGameMissed: false,
      eliminatedRound: null,
    }));
  }

  reconnect(token: string, now = Date.now()): InternalPlayer {
    const player = this.playerByToken(token);
    if (!player) throw new Error('Unknown player token');
    const expired = this.expireGrace(player, now);
    player.connected = true;
    player.disconnectedAt = null;
    if (expired && this.phaseEndsAt !== null && now < this.phaseEndsAt) this.maybeAdvance(now);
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
    if (this.players.length < this.minPlayers) throw new Error(`Need at least ${this.minPlayers} players`);
    if (this.players.some((p) => !p.connected)) throw new Error('All occupied seats must be connected');
    if (this.players.some((p) => !p.onboarded)) throw new Error('Wait for players to finish onboarding');
    this.matchId = randomUUID();
    this.map = generateMap(this.rng);
    const spawns = spawnPositions(this.players.length, this.rng);
    this.rng.shuffle(this.players).forEach((p, i) => {
      const spawn = spawns[i]!;
      p.q = spawn.q;
      p.r = spawn.r;
      p.lives = START_LIVES;
      p.shields = 0;
      p.resources = { wood: 1, food: 1, iron: 0 };
      p.edge = 0;
      p.isAlive = true;
      p.accusationUsed = false;
      p.role = 'SURVIVOR';
      p.ready = false;
    });
    for (const hex of this.map) if (spawns.some((p) => sameHex(p, hex))) hex.revealed = true;
    this.tieOrder = this.rng.shuffle(this.players.map((p) => p.id));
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
    if (this.phase !== 'NEXT_ROUND_READY' || !player.isAlive) return;
    this.requireBeforeDeadline(now);
    player.ready = true;
    this.maybeAdvance(now);
  }

  private requireBeforeDeadline(now: number): void {
    if (this.phaseEndsAt !== null && now >= this.phaseEndsAt) throw new Error('The phase deadline has passed');
  }

  submitMove(playerId: string, target: Axial, now = Date.now()): void {
    if (this.phase !== 'MOVEMENT') throw new Error('Not in movement');
    this.requireBeforeDeadline(now);
    const player = this.requireLiving(playerId);
    const legal = legalMovesFor({ q: player.q, r: player.r }, this.map, this.round);
    if (!legal.some((h) => sameHex(h, target))) throw new Error('Illegal move');
    player.pendingMove = { q: target.q, r: target.r };
  }

  craft(playerId: string, item: CraftItem | null, now = Date.now()): void {
    if (this.phase !== 'MOVEMENT') throw new Error('Crafting is only allowed during Movement');
    this.requireBeforeDeadline(now);
    const player = this.requireLiving(playerId);
    if (item === 'shield' && player.shields >= 1) throw new Error('Already holding a shield');
    if (item === 'shield' && (player.resources.wood < 2 || player.resources.iron < 1)) throw new Error('Need 2 Wood and 1 Iron');
    if (item === 'medkit' && player.lives >= MAX_LIVES) throw new Error('Already at max lives');
    if (item === 'medkit' && (player.resources.food < 2 || player.resources.wood < 1)) throw new Error('Need 2 Food and 1 Wood');
    if (item !== null && item !== 'shield' && item !== 'medkit') throw new Error('Unknown item');
    player.pendingCraft = item;
  }

  private applyCraft(player: InternalPlayer): void {
    const item = player.pendingCraft;
    player.pendingCraft = null;
    if (item === 'shield') {
      player.resources.wood -= 2;
      player.resources.iron -= 1;
      player.shields = 1;
    } else if (item === 'medkit') {
      player.resources.food -= 2;
      player.resources.wood -= 1;
      player.lives += 1;
    }
  }

  accuse(playerId: string, targetId: string | null, now = Date.now()): void {
    if (this.phase !== 'MOVEMENT') throw new Error('Accusations happen during Movement');
    this.requireBeforeDeadline(now);
    const accuser = this.requireLiving(playerId);
    if (accuser.role !== 'SURVIVOR') throw new Error('Only Survivors can accuse');
    if (accuser.accusationUsed) throw new Error('Accusation already used');
    if (targetId !== null) {
      const target = this.playerById(targetId);
      if (!target?.isAlive || target.id === accuser.id || !this.living().some((p) => p.id === this.murdererId)) {
        throw new Error('Invalid accusation target');
      }
    }
    accuser.pendingAccusation = targetId;
  }

  submitMystery(playerId: string, choice: MysteryChoice, now = Date.now()): void {
    if (this.phase !== 'REVEAL_AND_BOX') throw new Error('No Mystery Box right now');
    this.requireBeforeDeadline(now);
    const player = this.requireLiving(playerId);
    if (!player.moved || !this.isSolo(player)) throw new Error('Mystery Box is only for solo arrivals');
    if (choice !== 'open' && choice !== 'skip') throw new Error('Invalid box choice');
    if (player.mysteryChoice) return;
    player.mysteryChoice = choice;
    this.maybeAdvance(now);
  }

  submitEncounter(playerId: string, choice: EncounterChoice, now = Date.now()): void {
    if (this.phase !== 'ENCOUNTER_DECISION') throw new Error('No encounter decision right now');
    this.requireBeforeDeadline(now);
    const player = this.requireLiving(playerId);
    if (!this.pairPartners(player)) throw new Error('Not in a 2-player encounter');
    if (choice !== 'truce' && choice !== 'fight') throw new Error('Invalid encounter choice');
    player.encounterChoice = choice;
  }

  submitPoison(playerId: string, targetId: string, now = Date.now()): void {
    if (this.phase !== 'ENCOUNTER_DECISION') throw new Error('Poison is chosen during Encounters');
    this.requireBeforeDeadline(now);
    const murderer = this.requireLiving(playerId);
    if (murderer.role !== 'MURDERER') throw new Error('Only the Murderer can poison');
    if (this.round >= 6 || this.round < this.poisonCooldownUntilRound) throw new Error('Poison is unavailable');
    const targets = this.coLocatedOthers(murderer);
    if (!targets.some((p) => p.id === targetId)) throw new Error('Target is not on your hex');
    murderer.poisonTargetId = targetId;
    murderer.poisonDecided = true;
  }

  skipPoison(playerId: string, now = Date.now()): void {
    if (this.phase !== 'ENCOUNTER_DECISION') throw new Error('Poison is chosen during Encounters');
    this.requireBeforeDeadline(now);
    const murderer = this.requireLiving(playerId);
    if (murderer.role !== 'MURDERER') throw new Error('Only the Murderer can poison');
    murderer.poisonTargetId = null;
    murderer.poisonDecided = true;
  }

  submitMinigame(
    playerId: string,
    payload: {
      gameId: string;
      triviaIndex?: number;
      elapsedMs?: number;
      noShow?: boolean;
    },
    now = Date.now(),
  ): void {
    if (this.phase !== 'MINIGAMES_AND_BOXES') throw new Error('No mini-game right now');
    this.requireBeforeDeadline(now);
    const player = this.requireLiving(playerId);
    const game = this.miniGames.find((g) => g.id === payload.gameId);
    if (!game || !game.playerIds.includes(playerId)) throw new Error('Unknown mini-game');
    if (game.submitted[playerId]) return;
    if (payload.noShow === true) {
      this.recordScore(game, player, NO_SHOW);
    } else {
      this.recordScore(game, player, this.scoreMinigame(game, player, payload));
      if (this.round < 7 && player.edge > 0) player.edge = 0;
    }
    this.maybeAdvance(now);
  }

  tick(now = Date.now()): boolean {
    let changed = false;
    if (this.phase === 'MINIGAMES_AND_BOXES') {
      for (const player of this.players) {
        if (this.expireGrace(player, now)) changed = true;
      }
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

  private expireGrace(player: InternalPlayer, now: number): boolean {
    if (this.phase !== 'MINIGAMES_AND_BOXES' || player.disconnectedAt === null ||
      now < player.disconnectedAt + DISCONNECT_GRACE_MS) return false;
    const game = this.miniGames.find((g) => g.playerIds.includes(player.id) && !g.submitted[player.id]);
    if (!game) return false;
    this.recordScore(game, player, NO_SHOW);
    return true;
  }

  actBots(now = Date.now()): boolean {
    let acted = false;
    for (const bot of this.players.filter((p) => p.isBot && p.isAlive)) {
      try {
        const botReadyDelay = (this.phaseStartedAt ?? now) + 1000;
        if (this.phase === 'NEXT_ROUND_READY' && !bot.ready && now >= botReadyDelay) {
          this.markReady(bot.id, now);
          acted = true;
        } else if (this.phase === 'MOVEMENT' && !bot.pendingMove) {
          if (bot.shields === 0 && bot.resources.wood >= 2 && bot.resources.iron >= 1 && this.rng.next() < 0.45) this.craft(bot.id, 'shield', now);
          else if (bot.resources.food >= 2 && bot.resources.wood >= 1 && bot.lives < MAX_LIVES && this.rng.next() < 0.5) {
            this.craft(bot.id, 'medkit', now);
          }
          const legal = legalMovesFor({ q: bot.q, r: bot.r }, this.map, this.round);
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
            if (targets.length && this.round < 6 && this.round >= this.poisonCooldownUntilRound && this.rng.next() < 0.6) {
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
    const view = game.triviaView[bot.id]!;
    const triviaIndex = this.rng.next() < 0.7 ? view.answer : (view.answer + 1) % view.options.length;
    this.submitMinigame(bot.id, { gameId: game.id, triviaIndex, elapsedMs: Math.min(game.durationMs, 800 + this.rng.int(2500)) }, now);
  }

  setJoinUrlOverride(url: string | null): void {
    if (this.phase !== 'LOBBY' || this.joinUrlLocked) throw new Error('End the room before changing its join URL');
    this.joinUrlOverride = url && url.trim() ? url.trim().replace(/\/$/, '') : null;
  }

  toPublicState(now = Date.now()): PublicRoomState {
    const activeRing = this.map.some((h) => h.ring === 2 && !h.collapsed) || this.round === 0 ? 2
      : this.map.some((h) => h.ring === 1 && !h.collapsed) ? 1 : 0;
    const warning = this.round >= 3 && this.round <= 4 ? 2 : this.round >= 5 && this.round <= 6 ? 1 : null;
    const warningRing = warning === activeRing && !this.winnerId ? warning : null;
    return {
      roomCode: this.roomCode,
      matchId: this.matchId,
      phaseId: this.phaseId,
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
        isBot: p.isBot,
        ready: p.ready,
        onboarded: p.onboarded,
        place: this.phase !== 'GAME_OVER' ? null : p.id === this.winnerId ? 1 :
          2 + this.players.filter((other) => other.id !== this.winnerId &&
            (other.eliminatedRound ?? -1) > (p.eliminatedRound ?? -1)).length,
      })),
      map: this.map.map((h) => ({
        q: h.q,
        r: h.r,
        ring: h.ring,
        revealed: h.revealed,
        collapsed: h.collapsed || h.ring > activeRing,
        warning: h.ring === warningRing && !h.collapsed,
        tile: h.revealed ? h.tile : null,
      })),
      joinUrl: this.joinUrl,
      joinUrlOverride: this.joinUrlOverride,
      joinUrlLocked: this.joinUrlLocked,
      lanCandidates: this.lanCandidates,
      damageFeed: this.damageFeed.slice(-12),
      lastSummary: this.lastSummary,
      encounters: this.publicEncounters(),
      miniGames: this.miniGames.filter((g) => g.mode !== 'solo').map((g) => ({
        id: g.id,
        kind: g.kind,
        mode: g.mode,
        playerIds: g.playerIds,
        hex: g.hex,
        status: g.playerIds.every((id) => g.submitted[id]) ? 'done' : 'running',
      })),
      winnerId: this.winnerId,
      warningRing,
      activeRing,
      collapseCountdown: warningRing === null ? null : this.round % 2 === 0 ? 1 : 2,
      suddenDeath: this.round >= 7,
      readyCount: this.phase === 'LOBBY' ? this.players.filter((p) => p.connected && p.onboarded).length
        : this.living().filter((p) => p.ready).length,
      readyNeeded: this.phase === 'LOBBY' ? this.players.length : this.living().length,
      playerCount: this.players.length,
      minPlayers: this.minPlayers,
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
      edge: player.edge,
      accusationUsed: player.accusationUsed,
      accusationResult: player.accusationResult,
      accusationRound: player.accusationRound,
      selectedAccusation: player.pendingAccusation,
      selectedCraft: player.pendingCraft,
      selectedMove: player.pendingMove,
      selectedEncounter: player.encounterChoice,
      selectedPoison: player.poisonTargetId,
      prompt: this.promptFor(player),
      submittedMystery: Boolean(player.mysteryChoice),
      submittedPoison: player.poisonDecided,
      submittedMiniGame: player.miniGameSubmitted,
      miniGameMissed: player.miniGameMissed,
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
      viewer.isAlive && q !== null && r !== null && hexDistance(origin, { q, r }) <= 2;
    return {
      ...state,
      players: state.players.map((p) =>
        p.id === playerId || inVision(p.q, p.r) ? p : { ...p, q: null, r: null },
      ),
      map: state.map.map((h) =>
        inVision(h.q, h.r) ? h : { ...h, revealed: false, tile: null, warning: false },
      ),
      encounters: state.encounters.filter((e) => inVision(e.hex.q, e.hex.r)),
      miniGames: state.miniGames.filter((g) => g.hex && inVision(g.hex.q, g.hex.r)),
      joinUrlOverride: null,
      lanCandidates: [],
    };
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
    this.phaseId += 1;
    if (phase === 'MOVEMENT') for (const p of this.players) p.moved = false;
    if (phase === 'REVEAL_AND_BOX') this.resolveMovementAndReveal();
    if (phase === 'ENCOUNTER_DECISION') this.beginEncounters();
    if (phase === 'MINIGAMES_AND_BOXES') this.beginMinigames();
    if (phase === 'ROUND_SUMMARY_AND_COLLAPSE') this.resolveSummary();
    if (phase === 'NEXT_ROUND_READY') {
      for (const p of this.players) p.ready = false;
    }
    this.resetPhaseInputs();
    this.phaseStartedAt = now;
    this.phaseEndsAt = phase === 'GAME_OVER' || phase === 'LOBBY' ? null : now + this.timerMs(phase);
    if ((phase === 'REVEAL_AND_BOX' && !this.soloPlayers().length) ||
      (phase === 'ENCOUNTER_DECISION' && !groupLivingByHex(this.living()).some((g) => g.playerIds.length >= 2)) ||
      (phase === 'MINIGAMES_AND_BOXES' && !this.miniGames.length)) {
      this.advancePhase(now);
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
      p.miniGameMissed = false;
    }
    if (this.phase !== 'MINIGAMES_AND_BOXES') this.miniGames = [];
  }

  private resolveMovementAndReveal(): void {
    for (const p of this.living()) {
      this.applyCraft(p);
      if (p.pendingAccusation !== null) {
        this.pendingAccusations.push({ accuserId: p.id, targetId: p.pendingAccusation });
        p.accusationUsed = true;
        p.pendingAccusation = null;
      }
      const dest = p.pendingMove ?? { q: p.q, r: p.r };
      const legal = legalMovesFor({ q: p.q, r: p.r }, this.map, this.round);
      const chosen = legal.some((h) => sameHex(h, dest)) ? dest : { q: p.q, r: p.r };
      p.moved = !sameHex(p, chosen);
      p.q = chosen.q;
      p.r = chosen.r;
    }
    const landed = new Map<string, InternalPlayer[]>();
    for (const p of this.living()) {
      if (!p.moved) continue;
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
        if (hex.tile === 'wood') p.resources.wood += 2;
        if (hex.tile === 'food') p.resources.food += 2;
        if (hex.tile === 'iron') p.resources.iron += 1;
        if (hex.tile === 'safe') p.lives = Math.min(MAX_LIVES, p.lives + 1);
        if (hex.tile === 'trap') {
          this.pendingTraps.push(p.id);
        }
      }
    }
  }

  private beginEncounters(): void {
    for (const p of this.living()) {
      p.mysteryOutcome = null;
      if (p.moved && this.isSolo(p) && p.mysteryChoice === 'open') {
        const roll = rollMysteryBox(this.rng);
        p.mysteryOutcome = roll;
        if (roll === 'resources') {
          grantRandomResources(p.resources, this.rng, 2);
        }
      } else if (p.moved && this.isSolo(p)) {
        p.mysteryOutcome = 'skip';
      }
    }
  }

  private beginMinigames(): void {
    this.miniGames = [];
    const sudden = this.round >= 7;
    const groups = groupLivingByHex(this.living());
    for (const group of groups) {
      const kind = classifyGroup(group.playerIds.length, sudden && group.playerIds.length >= 2);
      if (kind === 'ffa' && group.playerIds.length >= 2) {
        this.miniGames.push(this.createMiniGame('ffa', group.playerIds, group.hex));
      } else if (kind === 'pair') {
        const [aId, bId] = group.playerIds;
        const a = this.playerById(aId!)!;
        const b = this.playerById(bId!)!;
        if (pairFightTriggered(a.encounterChoice, b.encounterChoice)) {
          this.miniGames.push(this.createMiniGame('1v1', group.playerIds, group.hex));
        }
      }
    }
    for (const p of this.living()) {
      if (!sudden && p.mysteryOutcome === 'challenge') {
        this.miniGames.push(this.createMiniGame('solo', [p.id], { q: p.q, r: p.r }));
      }
    }
    const murderer = this.murdererId ? this.playerById(this.murdererId) : undefined;
    if (murderer?.isAlive && murderer.poisonTargetId && this.round < 6 && this.round >= this.poisonCooldownUntilRound) {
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
    const sudden = this.round >= 7;

    for (const accusation of this.pendingAccusations) {
      const accuser = this.playerById(accusation.accuserId);
      if (!accuser?.isAlive) continue;
      accuser.accusationResult = accusation.targetId === this.murdererId ? 'correct' : 'wrong';
      accuser.accusationRound = this.round;
      if (accuser.accusationResult === 'correct') accuser.lives = Math.min(MAX_LIVES, accuser.lives + 1);
    }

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
        const passed = (game.results[player.id] ?? NO_SHOW) > 0;
        if (passed) {
          if (player.edge < 1) player.edge = 1;
          feed.push(this.event('info', `${player.name} passed a solo challenge and earned an Edge token!`));
        } else {
          this.applyLifeLoss(player, 'mystery', `${player.name} failed a Mystery Box challenge. -1 life`, true, feed);
        }
      } else {
        const score = (id: string) => game.results[id] ?? NO_SHOW;
        const ranked = [...game.playerIds].sort((a, b) => score(a) - score(b) || this.compareTie(a, b));
        if (sudden) {
          for (const id of ranked.slice(0, Math.floor(ranked.length / 2))) this.playerById(id)!.lives = 0;
        } else if (ranked.length >= 2 && score(ranked[0]!) !== score(ranked[1]!)) {
          const loser = this.playerById(ranked[0]!)!;
          this.applyLifeLoss(loser, game.mode === '1v1' ? 'duel' : 'ffa', `${loser.name} finished last. -1 life`, true, feed);
        } else {
          feed.push(this.event('info', 'Tie. No lives lost.'));
        }
      }
    }

    const triggering = this.pendingPoisons.filter((p) => p.triggerRound === this.round);
    this.pendingPoisons = this.pendingPoisons.filter((p) => p.triggerRound > this.round);
    for (const poison of triggering) {
      const target = this.playerById(poison.targetId);
      if (!target?.isAlive) continue;
      this.applyLifeLoss(target, 'poison', `A shadow caught up with ${target.name}... -1 life!`, true, feed);
    }

    const collapseRing = this.round === 4 ? 2 : this.round === 6 ? 1 : null;
    const stranded = collapseRing === null ? [] : aliveBefore.filter((p) =>
      this.map.some((h) => h.ring === collapseRing && sameHex(h, p)));
    for (const p of stranded) {
      this.applyLifeLoss(p, 'collapse', `${p.name} was stranded as the arena collapsed. -1 life`, true, feed);
    }

    for (const { accuserId, targetId } of this.pendingAccusations) {
      const penalized = this.playerById(targetId === this.murdererId ? targetId : accuserId);
      if (penalized) this.applyLifeLoss(penalized, 'accusation', 'An accusation cost a life.', false, feed);
    }
    this.pendingAccusations = [];

    const fallen = aliveBefore.filter((p) => p.lives === 0);
    for (const p of fallen) {
      p.isAlive = false;
      p.eliminatedRound = this.round;
      feed.push(this.event('elim', `${p.name} has been eliminated.`));
    }
    this.checkWinner(fallen);
    if (this.winnerId) this.pendingPoisons = [];
    if (collapseRing !== null && !this.winnerId) {
      for (const hex of this.map) if (hex.ring === collapseRing) hex.collapsed = true;
      for (const p of stranded.filter((player) => player.isAlive)) {
        const { q, r } = inwardPushTarget(p, this.map, this.round + 1);
        p.q = q;
        p.r = r;
      }
      feed.push(this.event('info', collapseRing === 2 ? 'The Outer Ring collapsed!' : 'Only the Centre remains.'));
    }
    this.damageFeed.push(...feed);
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
        return this.compareTie(a.id, b.id);
      });
      this.winnerId = ranked[0]!.id;
    }
  }

  private compareTie(a: string, b: string): number {
    return this.tieOrder.indexOf(a) - this.tieOrder.indexOf(b);
  }

  private maybeAdvance(now: number): void {
    if (this.phase === 'LOBBY' || this.phase === 'GAME_OVER') return;
    if (this.allInputsIn()) this.advancePhase(now);
  }

  private allInputsIn(): boolean {
    const living = this.living();
    if (this.phase === 'NEXT_ROUND_READY') return living.every((p) => p.ready);
    if (this.phase === 'REVEAL_AND_BOX') return this.soloPlayers().every((p) => p.mysteryChoice);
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
      this.enterPhase('NEXT_ROUND_READY', now);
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
      this.enterPhase(this.round >= 7 ? 'MINIGAMES_AND_BOXES' : 'MOVEMENT', now);
    }
  }

  private soloPlayers(): InternalPlayer[] {
    if (this.round >= 7) return [];
    return this.living().filter((p) => p.moved && this.isSolo(p));
  }

  private isSolo(player: InternalPlayer): boolean {
    if (!player.isAlive) return false;
    return this.living().filter((p) => p.q === player.q && p.r === player.r).length === 1;
  }

  private pairPartners(player: InternalPlayer): InternalPlayer[] | null {
    if (this.round >= 7) return null;
    const group = this.living().filter((p) => p.q === player.q && p.r === player.r);
    return group.length === 2 ? group.filter((p) => p.id !== player.id) : null;
  }

  private coLocatedOthers(player: InternalPlayer): InternalPlayer[] {
    return this.living().filter((p) => p.id !== player.id && p.q === player.q && p.r === player.r);
  }

  private publicEncounters() {
    if (!['REVEAL_AND_BOX', 'ENCOUNTER_DECISION', 'MINIGAMES_AND_BOXES'].includes(this.phase)) return [];
    return groupLivingByHex(this.living()).map((g) => ({
      hex: g.hex,
      playerIds: g.playerIds,
      kind: classifyGroup(g.playerIds.length, this.round >= 7 && g.playerIds.length >= 2),
    }));
  }

  private promptFor(player: InternalPlayer): PlayerPrompt {
    if (!player.isAlive && this.phase !== 'LOBBY' && this.phase !== 'GAME_OVER') {
      return { type: 'spectate', message: 'Eliminated' };
    }
    if (this.phase === 'LOBBY') return { type: 'lobby', message: 'Waiting for the host' };
    if (this.phase === 'NEXT_ROUND_READY') return { type: 'ready', message: player.ready ? 'Ready' : 'Ready for next round' };
    if (this.phase === 'ROLE_REVEAL') {
      return {
        type: 'role',
        message: player.role === 'MURDERER' ? 'Murderer' : 'Survivor',
      };
    }
    if (this.phase === 'MOVEMENT') {
      const legal = legalMovesFor({ q: player.q, r: player.r }, this.map, this.round);
      return {
        type: 'move',
        legalMoves: legal,
        canStay: legal.some((h) => h.q === player.q && h.r === player.r),
        canCraftShield: player.shields === 0 && player.resources.wood >= 2 && player.resources.iron >= 1,
        canCraftMedkit: player.resources.food >= 2 && player.resources.wood >= 1 && player.lives < MAX_LIVES,
        canAccuse: player.role === 'SURVIVOR' && !player.accusationUsed && this.living().some((p) => p.id === this.murdererId),
        accusationTargets: this.living()
          .filter((p) => p.id !== player.id)
          .map((p) => ({ id: p.id, name: p.name })),
      };
    }
    if (this.phase === 'REVEAL_AND_BOX') {
      if (player.moved && this.isSolo(player) && this.round < 7) {
        return { type: 'mystery', message: 'Mystery Box' };
      }
      return { type: 'wait', message: 'Revealing' };
    }
    if (this.phase === 'ENCOUNTER_DECISION') {
      const partners = this.pairPartners(player);
      const poisonReady =
        player.role === 'MURDERER' &&
        this.round < 6 &&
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
      const trivia = game.triviaView[player.id];
      return {
        type: 'minigame',
        miniGame: {
          id: game.id,
          kind: game.kind,
          mode: game.mode,
          trivia: trivia ? { id: game.trivia!.id, prompt: trivia.prompt, options: trivia.options } : undefined,
          edgeActive: this.round < 7 && player.edge > 0,
          durationMs: game.durationMs,
        },
      };
    }
    if (this.phase === 'ROUND_SUMMARY_AND_COLLAPSE') {
      return { type: 'summary', message: 'Round over' };
    }
    return { type: 'wait', message: 'Match over' };
  }

  private createMiniGame(
    mode: MiniGameMode,
    playerIds: string[],
    hex: Axial | null,
  ): MiniGameSession {
    const trivia = pickTrivia(this.rng, this.usedTriviaIds);
    this.usedTriviaIds.add(trivia.id);
    const triviaView: MiniGameSession['triviaView'] = {};
    for (const id of playerIds) {
      const player = this.playerById(id)!;
      triviaView[id] = this.round < 7 && player.edge > 0
        ? applyEdgeToTrivia(trivia, this.rng)
        : { prompt: trivia.prompt, options: [...trivia.options], answer: trivia.answer };
    }
    return {
      id: randomUUID(),
      kind: 'trivia',
      mode,
      playerIds: [...playerIds].sort(),
      hex,
      trivia,
      triviaView,
      durationMs: this.timerMs('MINIGAMES_AND_BOXES'),
      results: {},
      submitted: {},
    };
  }

  private scoreMinigame(
    game: MiniGameSession,
    player: InternalPlayer,
    payload: { triviaIndex?: number; elapsedMs?: number },
  ): number {
    const view = game.triviaView[player.id]!;
    const { triviaIndex: index, elapsedMs: elapsed } = payload;
    if (typeof index !== 'number' || !Number.isInteger(index) || index < 0 || index >= view.options.length ||
      typeof elapsed !== 'number' || !Number.isFinite(elapsed) || elapsed < 0 || elapsed > game.durationMs) {
      throw new Error('Invalid trivia answer or time');
    }
    return index === view.answer ? 1 + Math.floor(game.durationMs / 50) - Math.floor(elapsed / 50) : 0;
  }

  private recordScore(game: MiniGameSession, player: InternalPlayer, score: number): void {
    game.results[player.id] = score;
    game.submitted[player.id] = true;
    player.miniGameSubmitted = true;
    player.miniGameMissed = score === NO_SHOW;
  }

  private finalizeMissingScores(game: MiniGameSession): void {
    for (const id of game.playerIds) {
      if (game.submitted[id]) continue;
      const player = this.playerById(id);
      if (player) this.recordScore(game, player, NO_SHOW);
    }
  }

  private applyLifeLoss(
    player: InternalPlayer,
    kind: DamageEvent['kind'],
    text: string,
    shieldable: boolean,
    feed: DamageEvent[] = this.damageFeed,
  ): void {
    if (!player.isAlive || player.lives <= 0) return;
    if (shieldable && player.shields > 0) {
      player.shields -= 1;
      feed.push(this.event('shield', `A shield shattered! ${player.name} was protected.`));
      return;
    }
    player.lives = Math.max(0, player.lives - 1);
    feed.push(this.event(kind, text));
  }

  private event(kind: DamageEvent['kind'], text: string): DamageEvent {
    this.eventSeq += 1;
    return { id: `e${this.eventSeq}`, text, kind };
  }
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
