import { randomUUID } from 'node:crypto';
import type {
  AgeBracket,
  Avatar,
  Axial,
  CraftItem,
  ContestResult,
  DamageEvent,
  EncounterChoice,
  EstimateReveal,
  AnswerFeedback,
  LifeLossCause,
  LifeNotice,
  MiniGameKind,
  MiniGameMode,
  MurderClue,
  Phase,
  PlayerPrompt,
  PowerItem,
  PrivatePlayerState,
  PublicRoomState,
  ResourceKind,
  Resources,
  ResourceGain,
  MatchStatCounters,
  RoundChange,
  RoundWashup,
  Role,
  RpsThrow,
  SplitOrStealChoice,
  StateSyncPayload,
  Inventory,
  DuelCard,
  TradeOffer,
  TradeOfferStatus,
  PlayerMatchStats,
} from '../../../shared/types.ts';
import { PRESET_AVATARS, TILE_LABELS } from '../../../shared/types.ts';
import {
  emptyMatchStatCounters,
  encounterTotals,
  matchStatusFor,
  normalizeMatchStatCounters,
  roundsSurvivedFor,
} from '../../../shared/playerStats.ts';
import { roundMs } from '../../../shared/ms.ts';
import {
  BANK_TRADE_GIVE,
  RESOURCE_LABELS,
  bankTradeFeedText,
  bankTradeNeedMessage,
  canAfford,
  CRAFT_COSTS,
  craftNeedMessage,
  isResourceKind,
  playerTradeFeedText,
  spendResources,
} from '../../../shared/gameRules.ts';
import {
  crackingDropCount,
  currentActiveRing,
  generateMap,
  activeHexes,
  hexDistance,
  hexKey,
  hexBoardLabel,
  hexRing,
  inwardPushTarget,
  isHexActive,
  isPlayableTile,
  legalMovesFor,
  onlyCentreRemains,
  onlyOneHexRemains,
  sameHex,
  selectCrackingTiles,
  spawnPositions,
  type MapHex,
} from './mapGen.ts';
import { classifyGroup, groupLivingByHex } from './encounters.ts';
import {
  MYSTERY_BLIND_WINDOW_MS,
  MYSTERY_COMPUTER_ID,
  MYSTERY_PRECISION_PASS,
  MYSTERY_QUICK_DRAW_TAPS,
  rewardLabel,
} from './mysteryBox.ts';
import {
  MURDERER_MIN_PLAYERS,
  RECRUIT_LIVES,
  RECRUIT_MIN_PLAYERS,
  ROUND_UP_COUNT,
  canSpawnRoundUp,
  pickRoundUpHex,
  scheduleRoundUpRounds,
  type RoundUpBox,
} from './roundUp.ts';
import { applyEdgeToTrivia, isAgeBracket, pickTrivia, type TriviaQuestion } from './triviaBank.ts';
import { pickHigherLower, type HigherLowerQuestion } from './higherLowerBank.ts';
import { applyEdgeToMath, generateMathSprint, type MathQuestion } from './mathSprint.ts';
import {
  generateMemorySequence,
  MEMORY_DURATION_MS,
  MEMORY_FLASH_MS,
  MEMORY_INTRO_MS,
  MEMORY_SEQUENCE_LENGTH,
  MEMORY_STEP_OFF_MS,
  MEMORY_STEP_ON_MS,
  MEMORY_TILE_COUNT,
  memoryPrefixScore,
  memorySequenceLength,
  memoryWatchMs,
} from './memoryFlash.ts';
import {
  brawlMiniGameKinds,
  duelMiniGameKinds,
  effectiveMiniGameWeights,
  incrementMiniGamePlayCounts,
  miniGameWeightsFor,
  pickRotatingKind,
  rememberMiniGameKind,
  soloMiniGameKinds,
  unfilteredBrawlMiniGameKinds,
  unfilteredDuelMiniGameKinds,
  type MiniGamePlayCounts,
} from './miniGameRotation.ts';
import {
  canDisableMiniGame,
  isMiniGameKind,
  LAST_POOL_GAME_HINT,
  sanitizeDisabledMiniGames,
} from '../../../shared/miniGameCatalog.ts';
import {
  botPointlessAnswer,
  pickPointless,
  pointlessExamples,
  pointlessRevealMs,
  scorePointlessAnswer,
  type PointlessCategory,
} from './pointlessBank.ts';
import { matchPointlessInput } from '../../../shared/pointless.ts';
import {
  CARD_HL_DURATION_MS,
  CARD_HL_FLIP_MS,
  CARD_HL_FLIPS,
  CARD_HL_REVEAL_MS,
  botCardDelayMs,
  botCardGuess,
  cardFlipScore,
  cardHigherLowerResultScore,
  cardLabel,
  compareGuess,
  publicCard,
  shuffleDeck,
  type CardFlipResult,
  type CardGuess,
  type PlayingCard,
} from './cardHigherLower.ts';
import { canPassHotPotato, hotPotatoFuseMs, hotPotatoPassReadyAt, HOT_POTATO_PASS_COOLDOWN_MS } from './hotPotato.ts';
import { SPEED_TAP_MS, speedTapScore } from './speedTap.ts';
import { ALL_READY_COUNTDOWN_MS, ANSWER_REVEAL_MS, DUEL_ACCEPT_MS, GAME_RULES, GAME_TITLES, LOBBY_ADD_TIME_MS, LOBBY_COUNTDOWN_MS, TAP_TO_START_MS, WASHUP_AUTO_CONTINUE_MS, speedTieBreakNote, trustOrTrickChoiceLabel } from '../../../shared/gameRules.ts';
import {
  applyTicTacToeMove,
  chooseTicTacToeMove,
  emptyTicTacToeBoard,
  randomOpenCell,
  TIC_TAC_TOE_TURN_MS,
  ticTacToeDraw,
  ticTacToeWinner,
  type TicTacToeCell,
  type TicTacToeMark,
} from './ticTacToe.ts';
import {
  applyConnectFourDrop,
  chooseConnectFourMove,
  CONNECT_FOUR_TURN_MS,
  connectFourDraw,
  connectFourWinner,
  emptyConnectFourBoard,
  randomOpenColumn,
  type ConnectFourCell,
  type ConnectFourDisc,
} from './connectFour.ts';
import { isSplitOrStealChoice, resolveSplitOrSteal, SPLIT_OR_STEAL_MS } from './splitOrSteal.ts';
import {
  CUT_THE_WIRE_TURN_MS,
  createCutTheWireRound,
  currentCutTheWirePlayer,
  pickRandomRemainingWire,
} from './cutTheWire.ts';
import { CUT_THE_WIRE_REVEAL_MS } from '../../../shared/cutTheWire.ts';
import {
  fillHexSnipeCells,
  hexSnipeHits,
  resolveHexSnipeWinner,
  uniqueHexSnipeCells,
} from './hexSnipe.ts';
import {
  HEX_SNIPE_FIRE_MS,
  HEX_SNIPE_HIDE_MS,
  HEX_SNIPE_REVEAL_MS,
  HEX_SNIPE_SHOT_COUNT,
  HEX_SNIPE_TOKEN_COUNT,
} from '../../../shared/hexSnipe.ts';
import {
  applyWordleGuess,
  compareWordleProgress,
  createWordleSecret,
  pickBotWordleGuess,
  wordleSolved,
  type WordleGuessRecord,
} from './wordle.ts';
import {
  WORDLE_MAX_GUESSES,
  WORDLE_MS,
  WORDLE_REVEAL_MS,
  wordleKeyboardState,
} from '../../../shared/wordle.ts';
import type { CutTheWirePublicWire } from '../../../shared/cutTheWire.ts';
import type { HexSnipePhase, WordleTile } from '../../../shared/types.ts';
import { isRpsThrow, RPS_MAX_ROUNDS, RPS_THROW_MS, RPS_THROWS, rpsMatchOver, rpsMatchWinner, rpsRoundWinner } from './rps.ts';
import {
  activeHexTapBeat,
  applyHexTapScore,
  generateHexTapSchedule,
  HEX_TAP_COUNT,
  HEX_TAP_MS,
  HEX_TAP_SOLO_PASS,
  hexTapBrawlMessage,
  hexTapBotReactionMs,
  hexTapSoloPassed,
  hexTapWinner,
  type HexTapBeat,
} from './hexTap.ts';
import {
  QUICK_DRAW_DURATION_MS,
  QUICK_DRAW_PENALTY_MS,
  QUICK_DRAW_SOLO_TARGET,
  QUICK_DRAW_SPRINT_MS,
  quickDrawDelayMs,
  quickDrawSoloPassed,
  quickDrawTapCounts,
  quickDrawTapIsEarly,
  quickDrawUnlockAt,
  quickDrawWinner,
} from './quickDraw.ts';
import {
  BLIND_COUNTDOWN_MS,
  BLIND_DURATION_MS,
  BLIND_EARLY_GRACE_MS,
  BLIND_EXPLAIN_MS,
  BLIND_TARGET_MS,
} from '../../../shared/blindClock.ts';
import {
  estimateEffectiveError,
  estimateHint,
  estimateSoloTolerance,
  pickEstimate,
  type EstimateQuestion,
} from './estimateBank.ts';
import {
  botGuessNearest,
  guessNearestEffectiveError,
  guessNearestHint,
  guessNearestPassed,
  guessNearestSoloTolerance,
  pickGuessNearest,
  type GuessNearestQuestion,
} from './guessNearestBank.ts';
import { createRng, type Rng } from './rng.ts';
import { contestAnswers, contestMargin, contestRankLabel, contestScore } from './roundResults.ts';
import { castPresentationMs, fallenPresentationMs, FALLEN_RECAP_MS, FIGHTER_LINEUP_MS } from '../../../shared/presentation.ts';


export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 20;

const BOT_NAMES = [
  'Ash', 'Bee', 'Cal', 'Dot', 'Eli', 'Fay', 'Gus', 'Hex', 'Ivy', 'Jem',
  'Kit', 'Lux', 'Max', 'Nia', 'Oak', 'Pip', 'Quin', 'Rio', 'Sol', 'Ty',
] as const;
const BOT_FACES = [
  '🐨', '🐰', '🦉', '🐙', '🦋', '🐢', '🦈', '🐧', '🐝', '🦖',
  '🦊', '🐻', '🐼', '🦁', '🐸', '🐵', '🦄', '🐲', '🐺', '🐯',
] as const;
export const START_LIVES = 3;
export const MAX_LIVES = 4;
export const SHOWDOWN_BONUS_LIVES = 2;
export const SHOWDOWN_MAX_LIVES = 6;
export const SHOWDOWN_RESULT_MS = 4_000;
export const AVATAR_MAX_BYTES = 160 * 1024;
export const AVATAR_MAX_DATA_URL_CHARS = 240_000;
export const DISCONNECT_GRACE_MS = 10_000;
export const BOT_TRADE_DELAY_MS = 2500;
export const TRADE_HISTORY_LIMIT = 24;
export const TRADE_OFFER_WINDOW_MS = 5000;
export const TRADE_OFFER_WINDOW_LIMIT = 6;

export const PRECISION_MS = 20_000;
export const TRIVIA_MS = 25_000;
export const ESTIMATE_MS = 18_000;
export const GUESS_NEAREST_MS = 24_000;
export const POINTLESS_MS = 25_000;
export const MATH_MS = 22_000;
export const MATH_EDGE_MS = 26_000;
export const HIGHER_LOWER_MS = 20_000;
export const BOARD_GAME_MS = 108_000;
export const REACTION_MS = 20_000;
export const HOT_POTATO_MS = 25_000;
export const CUT_THE_WIRE_MS = 72_000;
export const HEX_SNIPE_MS = HEX_SNIPE_HIDE_MS + HEX_SNIPE_FIRE_MS + HEX_SNIPE_REVEAL_MS;
export const FALLBACK_MINIGAME_MS = 15_000;

const BASE_TIMERS: Record<Phase, number> = {
  LOBBY: LOBBY_COUNTDOWN_MS,
  ROLE_REVEAL: 12_000,
  MOVEMENT: 25_000,
  REVEAL_AND_BOX: 15_000,
  ENCOUNTER_DECISION: 22_000,
  MINIGAMES_AND_BOXES: 34_000,
  ROUND_SUMMARY_AND_COLLAPSE: 10_000,
  NEXT_ROUND_READY: 36_000,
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
  cloakedRound: number | null;
  pendingShield: boolean;
  pendingExtraLives: number;
  resources: Resources;
  edge: number;
  role: Role;
  isAlive: boolean;
  connected: boolean;
  disconnectedAt: number | null;
  q: number;
  r: number;
  prevQ: number;
  prevR: number;
  accusationUsed: boolean;
  pendingMove: Axial | null;
  encounterChoice: EncounterChoice | null;
  duelTargetId: string | null;
  duelSkipped: boolean;
  duelResponded: boolean;
  poisonTargetId: string | null;
  poisonDecided: boolean;
  poisonCooldownUntilRound: number;
  recruitedById: string | null;
  recruitmentNotice: string | null;
  ready: boolean;
  miniGameSubmitted: boolean;
  miniGameScore: number | null;
  usedEdgeThisGame: boolean;
  isBot: boolean;
  ageBracket: AgeBracket;
  onboarded: boolean;
  matchStats: MatchStatCounters;
}

export interface PendingPoison {
  murdererId: string;
  targetId: string;
  triggerRound: number;
  q: number;
  r: number;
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
  vsComputer?: boolean;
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
  guessNearest: GuessNearestQuestion | null;
  guessNearestBotAt: Record<string, number>;
  pointless: {
    category: PointlessCategory;
    drafts: Record<string, string>;
    answers: Record<string, {
      typed: string;
      display: string;
      canonical: string | null;
      score: number;
      valid: boolean;
      correctedFrom: string | null;
    }>;
    botAt: Record<string, number>;
    revealStartedAt: number | null;
    revealUntil: number | null;
  } | null;
  usedEstimateIds?: string[];
  memorySequence: number[];
  memorySequences: Record<string, number[]>;
  memoryTaps: Record<string, number[]>;
  memoryCorrect: Record<string, number>;
  memoryElapsed: Record<string, number>;
  mathQuestions: MathQuestion[];
  mathViews: Record<string, { prompt: string; options: string[]; answer: number }[]>;
  mathProgress: Record<string, number>;
  mathCorrect: Record<string, number>;
  mathElapsed: Record<string, number>;
  higherLowerQuestions: HigherLowerQuestion[];
  higherLowerProgress: Record<string, number>;
  higherLowerCorrect: Record<string, number>;
  higherLowerElapsed: Record<string, number>;
  ticTacToe: {
    board: TicTacToeCell[];
    marks: Record<string, TicTacToeMark>;
    turnPlayerId: string | null;
    turnEndsAt: number | null;
    winnerId: string | null;
    draw: boolean;
  } | null;
  splitOrSteal: {
    choices: Record<string, SplitOrStealChoice | null>;
    endsAt: number | null;
    revealed: boolean;
    winnerId: string | null;
    draw: boolean;
    bothLose: boolean;
    revealUntil: number | null;
  } | null;
  connectFour: {
    board: ConnectFourCell[];
    discs: Record<string, ConnectFourDisc>;
    turnPlayerId: string | null;
    turnEndsAt: number | null;
    winnerId: string | null;
    draw: boolean;
  } | null;
  rps: {
    throws: Record<string, RpsThrow | null>;
    scores: Record<string, number>;
    round: number;
    endsAt: number | null;
    revealed: boolean;
    winnerId: string | null;
    draw: boolean;
    revealUntil: number | null;
    lastThrows: Record<string, RpsThrow | null>;
  } | null;
  hexTap: {
    schedule: HexTapBeat[];
    scores: Record<string, number>;
    tapped: Record<string, number[]>;
    finished: boolean;
    winnerId: string | null;
    draw: boolean;
    revealUntil: number | null;
  } | null;
  quickDraw: {
    delayMs: number;
    goAt: number;
    endsAt: number;
    taps: Record<string, number>;
    penalties: Record<string, number>;
    finished: boolean;
    winnerId: string | null;
    draw: boolean;
    revealUntil: number | null;
  } | null;
  blindClock: {
    targetMs: number;
    explainUntil: number;
    goAt: number;
    countdownStepMs: number;
    botStopMs: Record<string, number>;
  } | null;
  hotPotato: {
    holderId: string;
    fuseMs: number;
    explodeAt: number;
    lastPassAt: number;
    exploding: boolean;
    loserId: string | null;
    passUnlockSent?: boolean;
    lastPasserId?: string | null;
    passCount?: number;
  } | null;
  speedTap: {
    taps: Record<string, number>;
    endsAt: number;
  } | null;
  cardHigherLower: {
    deck: PlayingCard[];
    face: PlayingCard;
    flipIndex: number;
    flipCount: number;
    phase: 'answer' | 'reveal' | 'done';
    flipEndsAt: number | null;
    revealUntil: number | null;
    guesses: Record<string, CardGuess>;
    guessAt: Record<string, number>;
    scores: Record<string, number>;
    answerMs: Record<string, number>;
    lastCard: PlayingCard | null;
    lastResults: Record<string, CardFlipResult>;
    botGuessAt: Record<string, number>;
  } | null;
  cutTheWire: {
    wires: CutTheWirePublicWire[];
    liveIndex: number;
    turnOrder: string[];
    turnIndex: number;
    turnEndsAt: number | null;
    exploding: boolean;
    loserId: string | null;
    lastCutIndex: number | null;
    lastCutById: string | null;
    revealUntil: number | null;
  } | null;
  hexSnipe: {
    phase: HexSnipePhase;
    phaseEndsAt: number | null;
    hides: Record<string, number[]>;
    hideLocked: Record<string, boolean>;
    hideLockedAt: Record<string, number>;
    shots: Record<string, number[]>;
    fireLocked: Record<string, boolean>;
    fireLockedAt: Record<string, number>;
    hits: Record<string, number>;
    winnerId: string | null;
    draw: boolean;
    revealUntil: number | null;
    hideStartedAt: number;
    fireStartedAt: number | null;
  } | null;
  wordle: {
    secret: string;
    endsAt: number | null;
    guesses: Record<string, WordleGuessRecord[]>;
    solved: Record<string, boolean>;
    solvedAt: Record<string, number>;
    revealed: boolean;
    winnerId: string | null;
    loserId: string | null;
    draw: boolean;
    revealUntil: number | null;
    botGuessAt: Record<string, number>;
  } | null;
  reactionDelayMs: number;
  startedAt: number;
  durationMs: number;
  readyMs: number;
  readyEndsAt: number;
  playStartsAt: number;
  playStarted: boolean;
  ready: Record<string, boolean>;
  results: Record<string, number>;
  submitted: Record<string, boolean>;
  submittedAt: Record<string, number>;
  noShows?: string[];
  answerFeedback: Record<string, AnswerFeedback>;
  answerRevealUntil?: number | null;
}

export interface RoomSnapshot {
  roomCode: string;
  hostToken: string;
  joinUrlOverride: string | null;
  phase: Phase;
  round: number;
  phaseEndsAt: number | null;
  phaseStartedAt: number | null;
  lobbyCountdownExpired?: boolean;
  paused?: boolean;
  pausedAt?: number | null;
  pausedRemainingMs?: number | null;
  allReadyCountdown?: boolean;
  readyFallbackEndsAt?: number | null;
  players: InternalPlayer[];
  map: MapHex[];
  murdererId: string | null;
  pendingPoisons: PendingPoison[];
  poisonCooldownUntilRound: number;
  pendingAccusations: PendingAccusation[];
  recruitUsed?: boolean;
  roundUpSpawnRounds?: number[];
  roundUpSpawnedCount?: number;
  roundUpTriggeredCount?: number;
  activeRoundUp?: RoundUpBox | null;
  roundUpBanner?: string | null;
  roundUpRetry?: boolean;
  miniGames: MiniGameSession[];
  damageFeed: DamageEvent[];
  lastSummary: DamageEvent[];
  roundWashup?: RoundWashup | null;
  estimateReveals?: Record<string, EstimateReveal>;
  roundChanges?: Record<string, RoundChange>;
  lifeNotices?: Record<string, LifeNotice[]>;
  lastRoundResults?: ContestResult[];
  presentationSkippedFor?: number | null;
  centreClash?: number;
  winnerId: string | null;
  usedTriviaIds: string[];
  usedEstimateIds: string[];
  usedGuessNearestIds: string[];
  usedWordleSecrets?: string[];
  usedPointlessIds?: string[];
  usedHigherLowerIds: string[];
  recentMiniGameKinds: MiniGameKind[];
  miniGamePlayCounts?: MiniGamePlayCounts;
  pendingDuels?: PendingDuel[];
  tradeOffers?: InternalTradeOffer[];
  rngSeed: number;
  eventSeq: number;
  startingPlayerCount: number;
  showdown: boolean;
  showdownStarted: boolean;
  clues: MurderClue[];
  includeTrivia?: boolean;
  includeMassBrawl?: boolean;
  includeMurderer?: boolean;
  disabledMiniGames?: MiniGameKind[];
  roundUpClashThisRound?: boolean;
  matchId?: string | null;
}

export interface PendingDuel {
  fromId: string;
  toId: string;
  status: 'pending' | 'accepted' | 'declined';
  expiresAt: number;
}

export interface InternalTradeOffer extends TradeOffer {
  botRespondAt: number | null;
}

export interface GameRoomOptions {
  presentationPacing?: boolean;
  roomCode: string;
  hostToken?: string;
  seed?: number;
  timerScale?: number;
  now?: number;
}

function cloneResources(r: Resources): Resources {
  return { wood: r.wood, food: r.food, iron: r.iron };
}

function resourceTotal(resources: Resources): number {
  return resources.wood + resources.food + resources.iron;
}

function hasResources(owned: Resources, needed: Resources): boolean {
  return owned.wood >= needed.wood && owned.food >= needed.food && owned.iron >= needed.iron;
}

function subtractResources(owned: Resources, spent: Resources): void {
  owned.wood -= spent.wood;
  owned.food -= spent.food;
  owned.iron -= spent.iron;
}

function addResources(owned: Resources, gained: Resources): void {
  owned.wood += gained.wood;
  owned.food += gained.food;
  owned.iron += gained.iron;
}

function parseTradeAmount(value: unknown, label: string): number {
  if (value == null) return 0;
  if (typeof value !== 'number' || !Number.isFinite(value) || !Number.isInteger(value) || value < 0) {
    throw new Error(`${label} amounts must be whole numbers of 0 or more`);
  }
  return value;
}

function parseTradeBundle(raw: unknown, label: string): Resources {
  if (!raw || typeof raw !== 'object') throw new Error(`${label} needs Wood, Food, and Iron amounts`);
  const bundle = raw as Record<string, unknown>;
  return {
    wood: parseTradeAmount(bundle.wood, label),
    food: parseTradeAmount(bundle.food, label),
    iron: parseTradeAmount(bundle.iron, label),
  };
}

function publicTradeOffer(trade: InternalTradeOffer): TradeOffer {
  return {
    id: trade.id,
    groupId: trade.groupId,
    fromPlayerId: trade.fromPlayerId,
    toPlayerId: trade.toPlayerId,
    toPlayerIds: [...trade.toPlayerIds],
    offer: cloneResources(trade.offer),
    request: cloneResources(trade.request),
    status: trade.status,
    createdAt: trade.createdAt,
  };
}

function normalizeTradeRecipients(raw: unknown): string[] {
  const values = Array.isArray(raw) ? raw : typeof raw === 'string' ? [raw] : [];
  const ids = [...new Set(values.filter((value): value is string => typeof value === 'string' && value.length > 0))];
  if (ids.length === 0) throw new Error('Pick at least one player to trade with');
  return ids;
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
  if (avatar.dataUrl.length > AVATAR_MAX_DATA_URL_CHARS) return false;
  return avatarPayloadBytes(avatar) > 0 && avatarPayloadBytes(avatar) <= AVATAR_MAX_BYTES;
}

export function avatarVersion(dataUrl: string): string {
  let hash = 2166136261;
  for (let i = 0; i < dataUrl.length; i++) {
    hash ^= dataUrl.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

// Avatars are never mutated, so each photo is hashed once rather than on every broadcast.
const avatarVersions = new WeakMap<Avatar, string>();

export function toPublicAvatar(roomCode: string, playerId: string, avatar: Avatar): Avatar {
  if (avatar.type !== 'photo') return avatar;
  if (!avatar.dataUrl.startsWith('data:')) return avatar;
  let version = avatarVersions.get(avatar);
  if (!version) avatarVersions.set(avatar, version = avatarVersion(avatar.dataUrl));
  return { type: 'photo', dataUrl: `/api/rooms/${encodeURIComponent(roomCode)}/avatars/${encodeURIComponent(playerId)}?v=${version}` };
}

export function decodePhotoAvatar(dataUrl: string): { mime: string; bytes: Buffer } | null {
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/]+=*)$/.exec(dataUrl);
  if (!match) return null;
  return { mime: match[1]!, bytes: Buffer.from(match[2]!, 'base64') };
}

export class GameRoom {
  private readonly presentationPacing: boolean;
  roomCode: string;
  hostToken: string;
  joinUrlOverride: string | null = null;
  phase: Phase = 'LOBBY';
  round = 0;
  phaseEndsAt: number | null = null;
  phaseStartedAt: number | null = null;
  lobbyCountdownExpired = false;
  paused = false;
  pausedAt: number | null = null;
  pausedRemainingMs: number | null = null;
  allReadyCountdown = false;
  readyFallbackEndsAt: number | null = null;
  players: InternalPlayer[] = [];
  map: MapHex[] = [];
  murdererId: string | null = null;
  pendingPoisons: PendingPoison[] = [];
  poisonCooldownUntilRound = 1;
  pendingAccusations: PendingAccusation[] = [];
  recruitUsed = false;
  roundUpSpawnRounds: number[] = [];
  roundUpSpawnedCount = 0;
  roundUpTriggeredCount = 0;
  activeRoundUp: RoundUpBox | null = null;
  roundUpBanner: string | null = null;
  roundUpRetry = false;
  miniGames: MiniGameSession[] = [];
  damageFeed: DamageEvent[] = [];
  lastSummary: DamageEvent[] = [];
  private roundWashup: RoundWashup | null = null;
  private estimateReveals: Record<string, EstimateReveal> = {};
  private roundChanges: Record<string, RoundChange> = {};
  private lifeNotices: Record<string, LifeNotice[]> = {};
  private lastRoundResults: ContestResult[] = [];
  private presentationSkippedFor: number | null = null;
  private centreClash = 0;
  winnerId: string | null = null;
  usedTriviaIds = new Set<string>();
  usedEstimateIds = new Set<string>();
  usedGuessNearestIds = new Set<string>();
  usedWordleSecrets = new Set<string>();
  usedPointlessIds = new Set<string>();
  usedHigherLowerIds = new Set<string>();
  recentMiniGameKinds: MiniGameKind[] = [];
  miniGamePlayCounts: MiniGamePlayCounts = {};
  pendingDuels: PendingDuel[] = [];
  tradeOffers: InternalTradeOffer[] = [];
  private tradeNotices: { playerIds: string[] | 'room'; message: string }[] = [];
  freshlyRevealedKeys = new Set<string>();
  rng: Rng;
  rngSeed: number;
  timerScale: number;
  eventSeq = 0;
  startingPlayerCount = 0;
  showdown = false;
  showdownStarted = false;
  clues: MurderClue[] = [];
  includeTrivia = true;
  includeMassBrawl = true;
  includeMurderer = true;
  disabledMiniGames: MiniGameKind[] = [];
  roundUpClashThisRound = false;
  matchId: string | null = null;
  joinUrl = '';
  lanCandidates: string[] = [];
  lastActivityAt = Date.now();

  constructor(opts: GameRoomOptions) {
    this.presentationPacing = opts.presentationPacing ?? true;
    this.roomCode = opts.roomCode;
    this.hostToken = opts.hostToken ?? randomUUID();
    this.rngSeed = opts.seed ?? Math.floor(Math.random() * 1_000_000_000);
    this.rng = createRng(this.rngSeed);
    this.timerScale = opts.timerScale ?? Number(process.env.HEXPULSION_TIMER_SCALE ?? '1');
    this.lastActivityAt = opts.now ?? Date.now();
    this.startLobbyCountdown(opts.now ?? Date.now());
  }

  touch(now = Date.now()): void {
    this.lastActivityAt = now;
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
    room.lobbyCountdownExpired = Boolean(snap.lobbyCountdownExpired);
    room.paused = Boolean(snap.paused);
    room.pausedAt = snap.pausedAt ?? null;
    room.pausedRemainingMs = snap.pausedRemainingMs ?? null;
    room.allReadyCountdown = Boolean(snap.allReadyCountdown);
    room.readyFallbackEndsAt = snap.readyFallbackEndsAt ?? null;
    if (room.phase === 'LOBBY' && room.phaseEndsAt == null && !room.lobbyCountdownExpired) {
      room.startLobbyCountdown(Date.now());
    }
    room.players = snap.players.map((p) => ({
      ...p,
      onboarded: p.onboarded ?? snap.phase !== 'LOBBY',
      inventory: p.inventory ?? { shield: p.shields ?? 0, extraLife: 0, doubleMove: 0 },
      shieldArmed: p.shieldArmed ?? (p.shields ?? 0) > 0,
      doubleMoveArmed: Boolean(p.doubleMoveArmed),
      cloakedRound: p.cloakedRound ?? null,
      pendingShield: Boolean(p.pendingShield),
      pendingExtraLives: p.pendingExtraLives ?? 0,
      prevQ: p.prevQ ?? p.q,
      prevR: p.prevR ?? p.r,
      duelTargetId: p.duelTargetId ?? null,
      duelSkipped: Boolean(p.duelSkipped),
      duelResponded: Boolean(p.duelResponded),
      poisonCooldownUntilRound: p.poisonCooldownUntilRound ?? snap.poisonCooldownUntilRound ?? 1,
      recruitedById: p.recruitedById ?? null,
      recruitmentNotice: p.recruitmentNotice ?? null,
      matchStats: normalizeMatchStatCounters(p.matchStats),
    }));
    room.usedEstimateIds = new Set(snap.usedEstimateIds ?? []);
    room.usedGuessNearestIds = new Set(snap.usedGuessNearestIds ?? []);
    room.usedWordleSecrets = new Set(snap.usedWordleSecrets ?? []);
    room.usedPointlessIds = new Set(snap.usedPointlessIds ?? []);
    room.usedHigherLowerIds = new Set(snap.usedHigherLowerIds ?? []);
    room.recentMiniGameKinds = [...(snap.recentMiniGameKinds ?? [])];
    room.miniGamePlayCounts = snap.miniGamePlayCounts ? structuredClone(snap.miniGamePlayCounts) : {};
    room.map = (snap.map ?? []).map((h) => ({
      q: h.q,
      r: h.r,
      ring: h.ring,
      tile: isPlayableTile(h.tile) ? h.tile : 'food',
      revealed: Boolean(h.revealed),
      collapsed: Boolean(h.collapsed),
      cracking: Boolean(h.cracking),
    }));
    room.startingPlayerCount = snap.startingPlayerCount ?? snap.players.length;
    room.showdown = Boolean(snap.showdown);
    room.showdownStarted = Boolean(snap.showdownStarted);
    room.clues = [...(snap.clues ?? [])];
    room.includeTrivia = snap.includeTrivia ?? true;
    room.includeMassBrawl = snap.includeMassBrawl !== false;
    room.includeMurderer = snap.includeMurderer !== false;
    room.disabledMiniGames = sanitizeDisabledMiniGames(snap.disabledMiniGames);
    room.roundUpClashThisRound = Boolean(snap.roundUpClashThisRound);
    room.matchId = snap.matchId ?? null;
    room.murdererId = snap.murdererId;
    room.pendingPoisons = snap.pendingPoisons;
    room.poisonCooldownUntilRound = snap.poisonCooldownUntilRound;
    room.pendingAccusations = snap.pendingAccusations;
    room.recruitUsed = Boolean(snap.recruitUsed);
    room.roundUpSpawnRounds = [...(snap.roundUpSpawnRounds ?? [])];
    room.roundUpSpawnedCount = snap.roundUpSpawnedCount ?? 0;
    room.roundUpTriggeredCount = snap.roundUpTriggeredCount ?? 0;
    room.activeRoundUp = snap.activeRoundUp ? { ...snap.activeRoundUp } : null;
    room.roundUpBanner = rewriteMassBrawlCopy(snap.roundUpBanner ?? null);
    room.roundUpRetry = Boolean(snap.roundUpRetry);
    if (!room.includeMassBrawl) {
      room.activeRoundUp = null;
      room.roundUpBanner = null;
      room.roundUpRetry = false;
    }
    if (!room.includeMurderer) {
      room.murdererId = null;
      for (const player of room.players) player.role = 'SURVIVOR';
    }
    room.miniGames = (snap.miniGames ?? []).map((game) => ({
      ...game,
      hexTap: game.hexTap
        ? {
            ...game.hexTap,
            finished: Boolean(game.hexTap.finished),
            winnerId: game.hexTap.winnerId ?? null,
            draw: Boolean(game.hexTap.draw),
            revealUntil: game.hexTap.revealUntil ?? null,
          }
        : null,
      quickDraw: game.quickDraw
        ? {
            delayMs: game.quickDraw.delayMs ?? 2000,
            goAt: game.quickDraw.goAt ?? (game.quickDraw as { drawAt?: number }).drawAt ?? game.playStartsAt ?? game.startedAt,
            endsAt: game.quickDraw.endsAt
              ?? ((game.quickDraw.goAt ?? (game.quickDraw as { drawAt?: number }).drawAt ?? game.startedAt) + QUICK_DRAW_SPRINT_MS),
            taps: Object.fromEntries(game.playerIds.map((id) => {
              const value = game.quickDraw!.taps?.[id];
              return [id, typeof value === 'number' ? value : 0];
            })),
            penalties: Object.fromEntries(game.playerIds.map((id) => [
              id,
              Number(game.quickDraw!.penalties?.[id] ?? ((game.quickDraw as { fouls?: Record<string, boolean> }).fouls?.[id] ? 1 : 0)) || 0,
            ])),
            finished: Boolean(game.quickDraw.finished ?? (game.quickDraw as { revealed?: boolean }).revealed),
            winnerId: game.quickDraw.winnerId ?? null,
            draw: Boolean(game.quickDraw.draw),
            revealUntil: game.quickDraw.revealUntil ?? null,
          }
        : null,
      blindClock: game.blindClock ?? (game.kind === 'blind' ? room.createBlindClockState(game.playerIds, game.playStartsAt ?? game.startedAt, game.durationMs) : null),
      hotPotato: game.hotPotato ?? null,
      speedTap: game.speedTap ?? null,
      cardHigherLower: game.cardHigherLower
        ? {
            ...game.cardHigherLower,
            flipIndex: game.cardHigherLower.flipIndex ?? 0,
            flipCount: game.cardHigherLower.flipCount ?? CARD_HL_FLIPS,
            phase: game.cardHigherLower.phase ?? 'answer',
            guesses: game.cardHigherLower.guesses ?? {},
            guessAt: game.cardHigherLower.guessAt ?? {},
            scores: game.cardHigherLower.scores ?? {},
            answerMs: game.cardHigherLower.answerMs ?? {},
            lastResults: game.cardHigherLower.lastResults ?? {},
            botGuessAt: game.cardHigherLower.botGuessAt ?? {},
          }
        : null,
      cutTheWire: game.cutTheWire ?? null,
      hexSnipe: game.hexSnipe ?? null,
      wordle: game.wordle ?? null,
      guessNearest: game.guessNearest ?? null,
      guessNearestBotAt: game.guessNearestBotAt ?? {},
      pointless: game.pointless ?? null,
      readyMs: game.readyMs ?? 0,
      readyEndsAt: game.readyEndsAt ?? game.startedAt,
      playStartsAt: game.playStartsAt ?? game.startedAt,
      playStarted: game.playStarted ?? ((game.readyMs ?? 0) === 0 || (game.playStartsAt ?? 0) < (game.readyEndsAt ?? 0)),
      ready: game.ready ?? {},
      answerFeedback: game.answerFeedback ?? {},
      answerRevealUntil: game.answerRevealUntil ?? null,
    }));
    room.pendingDuels = [...(snap.pendingDuels ?? [])];
    room.tradeOffers = (snap.tradeOffers ?? []).map((offer) => ({
      ...offer,
      groupId: offer.groupId ?? offer.id,
      toPlayerIds: offer.toPlayerIds?.length ? [...offer.toPlayerIds] : [offer.toPlayerId],
      offer: cloneResources(offer.offer),
      request: cloneResources(offer.request),
      botRespondAt: offer.botRespondAt ?? null,
    }));
    room.damageFeed = (snap.damageFeed ?? []).map((event) => ({
      ...event,
      text: rewriteMassBrawlCopy(event.text) ?? event.text,
    }));
    room.lastSummary = (snap.lastSummary ?? []).map((event) => ({
      ...event,
      text: rewriteMassBrawlCopy(event.text) ?? event.text,
    }));
    room.roundWashup = snap.roundWashup ?? null;
    room.estimateReveals = snap.estimateReveals ?? {};
    room.roundChanges = snap.roundChanges ?? {};
    room.lifeNotices = snap.lifeNotices ?? {};
    room.lastRoundResults = snap.lastRoundResults ?? [];
    room.presentationSkippedFor = snap.presentationSkippedFor ?? null;
    room.centreClash = snap.centreClash ?? 0;
    room.winnerId = snap.winnerId;
    room.usedTriviaIds = new Set(snap.usedTriviaIds);
    room.eventSeq = snap.eventSeq;
    room.lastActivityAt = Date.now();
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
      lobbyCountdownExpired: this.lobbyCountdownExpired,
      paused: this.paused,
      pausedAt: this.pausedAt,
      pausedRemainingMs: this.pausedRemainingMs,
      allReadyCountdown: this.allReadyCountdown,
      readyFallbackEndsAt: this.readyFallbackEndsAt,
      players: this.players,
      map: this.map,
      murdererId: this.murdererId,
      pendingPoisons: this.pendingPoisons,
      poisonCooldownUntilRound: this.poisonCooldownUntilRound,
      pendingAccusations: this.pendingAccusations,
      recruitUsed: this.recruitUsed,
      roundUpSpawnRounds: [...this.roundUpSpawnRounds],
      roundUpSpawnedCount: this.roundUpSpawnedCount,
      roundUpTriggeredCount: this.roundUpTriggeredCount,
      activeRoundUp: this.activeRoundUp ? { ...this.activeRoundUp } : null,
      roundUpBanner: this.roundUpBanner,
      roundUpRetry: this.roundUpRetry,
      miniGames: this.miniGames,
      damageFeed: this.damageFeed,
      lastSummary: this.lastSummary,
      roundWashup: this.roundWashup,
      estimateReveals: this.estimateReveals,
      roundChanges: this.roundChanges,
      lifeNotices: this.lifeNotices,
      lastRoundResults: this.lastRoundResults,
      presentationSkippedFor: this.presentationSkippedFor,
      centreClash: this.centreClash,
      winnerId: this.winnerId,
      usedTriviaIds: [...this.usedTriviaIds],
      usedEstimateIds: [...this.usedEstimateIds],
      usedGuessNearestIds: [...this.usedGuessNearestIds],
      usedWordleSecrets: [...this.usedWordleSecrets],
      usedPointlessIds: [...this.usedPointlessIds],
      usedHigherLowerIds: [...this.usedHigherLowerIds],
      recentMiniGameKinds: [...this.recentMiniGameKinds],
      miniGamePlayCounts: structuredClone(this.miniGamePlayCounts),
      pendingDuels: [...this.pendingDuels],
      tradeOffers: this.tradeOffers.map((offer) => ({
        ...offer,
        offer: cloneResources(offer.offer),
        request: cloneResources(offer.request),
      })),
      rngSeed: this.rngSeed,
      eventSeq: this.eventSeq,
      startingPlayerCount: this.startingPlayerCount,
      showdown: this.showdown,
      showdownStarted: this.showdownStarted,
      clues: this.clues,
      includeTrivia: this.includeTrivia,
      includeMassBrawl: this.includeMassBrawl,
      includeMurderer: this.includeMurderer,
      disabledMiniGames: [...this.disabledMiniGames],
      roundUpClashThisRound: this.roundUpClashThisRound,
      matchId: this.matchId,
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

  humanCount(): number {
    return this.players.filter((p) => !p.isBot).length;
  }

  botCount(): number {
    return this.players.filter((p) => p.isBot).length;
  }

  maxBotCount(): number {
    return Math.max(0, MAX_PLAYERS - this.humanCount());
  }

  private lastBot(): InternalPlayer | undefined {
    for (let i = this.players.length - 1; i >= 0; i--) {
      const player = this.players[i];
      if (player?.isBot) return player;
    }
    return undefined;
  }

  private replaceLastBot(): boolean {
    const bot = this.lastBot();
    if (!bot) return false;
    this.players = this.players.filter((p) => p.id !== bot.id);
    return true;
  }

  addPlayer(name: string, avatar: Avatar, ageBracket: AgeBracket = '19-35', now = Date.now()): InternalPlayer {
    if (this.phase !== 'LOBBY') throw new Error('Match already started');
    if (!isValidAvatar(avatar)) throw new Error('Invalid avatar');
    if (!isAgeBracket(ageBracket)) throw new Error('Pick an age bracket');
    const trimmed = name.trim().slice(0, 16);
    if (!trimmed) throw new Error('Name required');
    if (this.players.length >= MAX_PLAYERS && !this.replaceLastBot()) throw new Error('Room is full');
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
      cloakedRound: null,
      pendingShield: false,
      pendingExtraLives: 0,
      resources: { wood: 1, food: 1, iron: 0 },
      edge: 0,
      role: 'SURVIVOR',
      isAlive: true,
      connected: true,
      disconnectedAt: null,
      q: 0,
      r: 0,
      prevQ: 0,
      prevR: 0,
      accusationUsed: false,
      pendingMove: null,
      encounterChoice: null,
      duelTargetId: null,
      duelSkipped: false,
      duelResponded: false,
      poisonTargetId: null,
      poisonDecided: false,
      poisonCooldownUntilRound: 1,
      recruitedById: null,
      recruitmentNotice: null,
      ready: false,
      miniGameSubmitted: false,
      miniGameScore: null,
      usedEdgeThisGame: false,
      isBot: false,
      ageBracket,
      onboarded: false,
      matchStats: emptyMatchStatCounters(),
    };
    this.players.push(player);
    this.onLobbyRosterChanged(now);
    return player;
  }

  addBot(): InternalPlayer {
    if (this.phase !== 'LOBBY') throw new Error('Bots can only join the lobby');
    if (this.players.length >= MAX_PLAYERS) throw new Error('Room is full');
    const usedNames = new Set(this.players.map((p) => p.name));
    const usedFaces = new Set(this.players.map((p) => (p.avatar.type === 'emoji' ? p.avatar.value : '')));
    const idx = this.botCount();
    let name = BOT_NAMES.find((candidate) => !usedNames.has(candidate)) ?? `Bot${idx + 1}`;
    let suffix = idx + 1;
    while (usedNames.has(name)) {
      suffix += 1;
      name = `Bot${suffix}`;
    }
    const face = BOT_FACES.find((candidate) => !usedFaces.has(candidate)) ?? BOT_FACES[idx % BOT_FACES.length]!;
    const bot = this.addPlayer(name, { type: 'emoji', value: face });
    bot.isBot = true;
    bot.connected = true;
    bot.onboarded = true;
    bot.ageBracket = this.rng.pick(['under18', '19-35', '36-60', '61+'] as AgeBracket[]);
    return bot;
  }

  setBotCount(count: number): void {
    if (this.phase !== 'LOBBY') throw new Error('Bots can only join the lobby');
    if (!Number.isInteger(count) || count < 0) throw new Error('Bot count must be a whole number 0 or higher');
    const target = Math.min(count, this.maxBotCount());
    while (this.botCount() > target) {
      if (!this.replaceLastBot()) break;
    }
    while (this.botCount() < target && this.players.length < MAX_PLAYERS) {
      this.addBot();
    }
  }

  fillBots(target = 6): void {
    if (this.phase !== 'LOBBY') throw new Error('Bots can only join the lobby');
    while (this.players.length < Math.min(target, MAX_PLAYERS) && this.botCount() < 5) {
      this.addBot();
    }
  }

  setIncludeTrivia(includeTrivia: boolean): void {
    if (this.phase !== 'LOBBY') throw new Error('Trivia can only be changed in the lobby');
    if (typeof includeTrivia !== 'boolean') throw new Error('Trivia must be on or off');
    if (!includeTrivia && this.includeTrivia && !canDisableMiniGame(
      'trivia',
      this.disabledMiniGames,
      unfilteredDuelMiniGameKinds(true),
      unfilteredBrawlMiniGameKinds(true),
    )) {
      throw new Error(LAST_POOL_GAME_HINT);
    }
    this.includeTrivia = includeTrivia;
    if (includeTrivia) this.disabledMiniGames = this.disabledMiniGames.filter((kind) => kind !== 'trivia');
  }

  toggleMiniGame(kind: unknown, enabled: boolean): void {
    if (this.phase !== 'LOBBY') throw new Error('Mini-games can only be changed in the lobby');
    if (!isMiniGameKind(kind)) throw new Error('Unknown mini-game');
    if (typeof enabled !== 'boolean') throw new Error('Mini-game must be on or off');
    if (kind === 'trivia') {
      this.setIncludeTrivia(enabled);
      return;
    }
    if (!enabled && !canDisableMiniGame(
      kind,
      this.disabledMiniGames,
      unfilteredDuelMiniGameKinds(this.includeTrivia),
      unfilteredBrawlMiniGameKinds(this.includeTrivia),
    )) {
      throw new Error(LAST_POOL_GAME_HINT);
    }
    if (enabled) {
      this.disabledMiniGames = this.disabledMiniGames.filter((item) => item !== kind);
      return;
    }
    if (!this.disabledMiniGames.includes(kind)) this.disabledMiniGames = [...this.disabledMiniGames, kind];
  }

  enableAllMiniGames(): void {
    if (this.phase !== 'LOBBY') throw new Error('Mini-games can only be changed in the lobby');
    this.disabledMiniGames = [];
    this.includeTrivia = true;
  }

  setIncludeMassBrawl(includeMassBrawl: boolean): void {
    if (this.phase !== 'LOBBY') throw new Error('Mass Brawl can only be changed in the lobby');
    if (typeof includeMassBrawl !== 'boolean') throw new Error('Mass Brawl must be on or off');
    this.includeMassBrawl = includeMassBrawl;
  }

  setIncludeMurderer(includeMurderer: boolean): void {
    if (this.phase !== 'LOBBY') throw new Error('Murderer can only be changed in the lobby');
    if (typeof includeMurderer !== 'boolean') throw new Error('Murderer must be on or off');
    this.includeMurderer = includeMurderer;
  }

  private duelPool(): MiniGameKind[] {
    return duelMiniGameKinds(this.includeTrivia, this.disabledMiniGames);
  }

  private brawlPool(): MiniGameKind[] {
    return brawlMiniGameKinds(this.includeTrivia, this.disabledMiniGames);
  }

  soloPool(): MiniGameKind[] {
    return soloMiniGameKinds(this.includeTrivia, this.disabledMiniGames);
  }

  liveMiniGamePools(): { solo: MiniGameKind[]; duel: MiniGameKind[]; brawl: MiniGameKind[] } {
    return { solo: this.soloPool(), duel: this.duelPool(), brawl: this.brawlPool() };
  }

  completeOnboarding(playerId: string, now = Date.now()): void {
    const player = this.playerById(playerId);
    if (!player) throw new Error('Unknown player');
    player.onboarded = true;
    this.maybeStartLobbyCountdown(now);
  }

  kickPlayer(playerId: string): void {
    const player = this.playerById(playerId);
    if (!player) throw new Error('Unknown player');
    if (this.phase !== 'LOBBY' && this.phase !== 'NEXT_ROUND_READY') {
      throw new Error('Kick only in the lobby or between rounds');
    }
    if (this.phase === 'LOBBY') {
      this.players = this.players.filter((p) => p.id !== playerId);
      this.maybeStartLobbyCountdown();
      return;
    }
    player.isAlive = false;
    player.lives = 0;
    player.connected = false;
    player.matchStats.eliminatedRound = this.round;
    this.pruneTradeOffers();
    this.syncReadyGate(this.liveNow());
  }

  kickAfk(): void {
    const afk = this.players.filter((p) => !p.isBot && !p.connected);
    for (const p of afk) this.kickPlayer(p.id);
  }

  liveNow(now = Date.now()): number {
    if (this.paused && this.pausedAt != null) return this.pausedAt;
    return now;
  }

  pause(now = Date.now()): void {
    if (this.paused) return;
    if (this.phase === 'LOBBY' || this.phase === 'GAME_OVER') return;
    this.paused = true;
    this.pausedAt = now;
    this.pausedRemainingMs = this.phaseEndsAt != null ? Math.max(0, this.phaseEndsAt - now) : null;
  }

  resume(now = Date.now()): void {
    if (!this.paused || this.pausedAt == null) return;
    const delta = Math.max(0, now - this.pausedAt);
    for (const player of this.players) {
      if (player.disconnectedAt != null && player.disconnectedAt > this.pausedAt) {
        player.disconnectedAt = this.pausedAt;
      }
    }
    this.shiftClocks(delta);
    this.paused = false;
    this.pausedAt = null;
    this.pausedRemainingMs = null;
  }

  private shiftClocks(delta: number): void {
    if (!delta) return;
    const bump = (value: number | null | undefined): number | null => (value == null ? null : value + delta);
    this.phaseEndsAt = bump(this.phaseEndsAt);
    this.phaseStartedAt = bump(this.phaseStartedAt);
    this.readyFallbackEndsAt = bump(this.readyFallbackEndsAt);
    this.presentationSkippedFor = bump(this.presentationSkippedFor);
    for (const player of this.players) {
      if (player.disconnectedAt != null) player.disconnectedAt += delta;
    }
    for (const duel of this.pendingDuels) duel.expiresAt += delta;
    for (const offer of this.tradeOffers) {
      offer.createdAt += delta;
      if (offer.botRespondAt != null) offer.botRespondAt += delta;
    }
    for (const game of this.miniGames) {
      game.startedAt += delta;
      game.readyEndsAt += delta;
      game.playStartsAt += delta;
      for (const id of Object.keys(game.submittedAt)) {
        game.submittedAt[id] = (game.submittedAt[id] ?? 0) + delta;
      }
      if (game.ticTacToe?.turnEndsAt != null) game.ticTacToe.turnEndsAt += delta;
      if (game.splitOrSteal) {
        if (game.splitOrSteal.endsAt != null) game.splitOrSteal.endsAt += delta;
        if (game.splitOrSteal.revealUntil != null) game.splitOrSteal.revealUntil += delta;
      }
      if (game.connectFour?.turnEndsAt != null) game.connectFour.turnEndsAt += delta;
      if (game.rps) {
        if (game.rps.endsAt != null) game.rps.endsAt += delta;
        if (game.rps.revealUntil != null) game.rps.revealUntil += delta;
      }
      if (game.hexTap?.revealUntil != null) game.hexTap.revealUntil += delta;
      if (game.quickDraw) {
        game.quickDraw.goAt += delta;
        game.quickDraw.endsAt += delta;
        if (game.quickDraw.revealUntil != null) game.quickDraw.revealUntil += delta;
      }
      if (game.blindClock) {
        game.blindClock.explainUntil += delta;
        game.blindClock.goAt += delta;
      }
      if (game.hotPotato) {
        game.hotPotato.explodeAt += delta;
        game.hotPotato.lastPassAt += delta;
      }
      if (game.speedTap) game.speedTap.endsAt += delta;
      if (game.cardHigherLower) {
        if (game.cardHigherLower.flipEndsAt != null) game.cardHigherLower.flipEndsAt += delta;
        if (game.cardHigherLower.revealUntil != null) game.cardHigherLower.revealUntil += delta;
        for (const id of Object.keys(game.cardHigherLower.guessAt)) {
          game.cardHigherLower.guessAt[id] = (game.cardHigherLower.guessAt[id] ?? 0) + delta;
        }
        for (const id of Object.keys(game.cardHigherLower.botGuessAt)) {
          game.cardHigherLower.botGuessAt[id] = (game.cardHigherLower.botGuessAt[id] ?? 0) + delta;
        }
      }
      if (game.cutTheWire) {
        if (game.cutTheWire.turnEndsAt != null) game.cutTheWire.turnEndsAt += delta;
        if (game.cutTheWire.revealUntil != null) game.cutTheWire.revealUntil += delta;
      }
      if (game.hexSnipe) {
        if (game.hexSnipe.phaseEndsAt != null) game.hexSnipe.phaseEndsAt += delta;
        if (game.hexSnipe.revealUntil != null) game.hexSnipe.revealUntil += delta;
        game.hexSnipe.hideStartedAt += delta;
        if (game.hexSnipe.fireStartedAt != null) game.hexSnipe.fireStartedAt += delta;
      }
      if (game.wordle) {
        if (game.wordle.endsAt != null) game.wordle.endsAt += delta;
        if (game.wordle.revealUntil != null) game.wordle.revealUntil += delta;
        for (const id of Object.keys(game.wordle.solvedAt)) {
          game.wordle.solvedAt[id] = (game.wordle.solvedAt[id] ?? 0) + delta;
        }
        for (const id of Object.keys(game.wordle.botGuessAt)) {
          game.wordle.botGuessAt[id] = (game.wordle.botGuessAt[id] ?? 0) + delta;
        }
        for (const guesses of Object.values(game.wordle.guesses)) {
          for (const guess of guesses) guess.at += delta;
        }
      }
      if (game.pointless) {
        if (game.pointless.revealStartedAt != null) game.pointless.revealStartedAt += delta;
        if (game.pointless.revealUntil != null) game.pointless.revealUntil += delta;
        for (const id of Object.keys(game.pointless.botAt)) {
          game.pointless.botAt[id] = (game.pointless.botAt[id] ?? 0) + delta;
        }
      }
      if (game.answerRevealUntil != null) game.answerRevealUntil += delta;
      for (const id of Object.keys(game.guessNearestBotAt ?? {})) {
        game.guessNearestBotAt[id] = (game.guessNearestBotAt[id] ?? 0) + delta;
      }
    }
  }

  skipTimer(now = Date.now()): void {
    if (this.paused) this.resume(now);
    if (this.phase === 'ROUND_SUMMARY_AND_COLLAPSE' && this.showdown && this.phaseEndsAt !== null) {
      this.expirePhase(now);
      return;
    }
    if (this.phase !== 'ROUND_SUMMARY_AND_COLLAPSE') this.expirePhase(now);
  }

  skipPresentation(now = Date.now()): void {
    if ((this.phase !== 'ROLE_REVEAL' && this.phase !== 'ROUND_SUMMARY_AND_COLLAPSE') || this.phaseStartedAt === null) return;
    this.presentationSkippedFor = this.phaseStartedAt;
    if (this.phase === 'ROUND_SUMMARY_AND_COLLAPSE') {
      const washupUntil = now + this.scaledMs(WASHUP_AUTO_CONTINUE_MS);
      this.phaseEndsAt = this.phaseEndsAt == null ? washupUntil : Math.max(this.phaseEndsAt, washupUntil);
    } else if (this.phaseEndsAt !== null) {
      this.phaseEndsAt = Math.min(this.phaseEndsAt, Math.max(now, this.phaseStartedAt + this.timerMs(this.phase)));
    }
    this.maybeAdvance(now);
  }

  continueRound(round: number, now = Date.now()): void {
    if (this.paused) this.resume(now);
    if (this.phase === 'ROUND_SUMMARY_AND_COLLAPSE' && this.round === round) this.advancePhase(now);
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
    this.lobbyCountdownExpired = false;
    this.paused = false;
    this.pausedAt = null;
    this.pausedRemainingMs = null;
    this.allReadyCountdown = false;
    this.map = [];
    this.murdererId = null;
    this.pendingPoisons = [];
    this.poisonCooldownUntilRound = 1;
    this.pendingAccusations = [];
    this.recruitUsed = false;
    this.roundUpSpawnRounds = [];
    this.roundUpSpawnedCount = 0;
    this.roundUpTriggeredCount = 0;
    this.activeRoundUp = null;
    this.roundUpBanner = null;
    this.roundUpRetry = false;
    this.miniGames = [];
    this.damageFeed = [];
    this.lastSummary = [];
    this.roundWashup = null;
    this.estimateReveals = {};
    this.roundChanges = {};
    this.lifeNotices = {};
    this.lastRoundResults = [];
    this.centreClash = 0;
    this.winnerId = null;
    this.matchId = null;
    this.usedTriviaIds = new Set();
    this.usedEstimateIds = new Set();
    this.usedGuessNearestIds = new Set();
    this.usedWordleSecrets = new Set();
    this.usedPointlessIds = new Set();
    this.usedHigherLowerIds = new Set();
    this.recentMiniGameKinds = [];
    this.miniGamePlayCounts = {};
    this.pendingDuels = [];
    this.tradeOffers = [];
    this.tradeOfferTimes = {};
    this.tradeNotices = [];
    this.startingPlayerCount = 0;
    this.showdown = false;
    this.showdownStarted = false;
    this.clues = [];
    this.rngSeed = Math.floor(Math.random() * 1_000_000_000);
    this.rng = createRng(this.rngSeed);
    this.players = kept.map((p) => ({
      ...p,
      lives: START_LIVES,
      shields: 0,
      inventory: { shield: 0, extraLife: 0, doubleMove: 0 },
      shieldArmed: false,
      doubleMoveArmed: false,
      cloakedRound: null,
      pendingShield: false,
      pendingExtraLives: 0,
      resources: { wood: 1, food: 1, iron: 0 },
      edge: 0,
      role: 'SURVIVOR' as const,
      isAlive: true,
      disconnectedAt: null,
      q: 0,
      r: 0,
      prevQ: 0,
      prevR: 0,
      accusationUsed: false,
      pendingMove: null,
      encounterChoice: null,
      duelTargetId: null,
      duelSkipped: false,
      duelResponded: false,
      poisonTargetId: null,
      poisonDecided: false,
      poisonCooldownUntilRound: 1,
      recruitedById: null,
      recruitmentNotice: null,
      ready: false,
      miniGameSubmitted: false,
      miniGameScore: null,
      usedEdgeThisGame: false,
      ageBracket: p.ageBracket,
      onboarded: true,
      matchStats: emptyMatchStatCounters(),
    }));
    this.startLobbyCountdown(Date.now());
  }

  reconnect(token: string): InternalPlayer {
    const player = this.playerByToken(token);
    if (!player) throw new Error('Unknown player token');
    player.connected = true;
    player.disconnectedAt = null;
    this.syncReadyGate(this.liveNow());
    return player;
  }

  markDisconnected(playerId: string, now = Date.now()): void {
    const player = this.playerById(playerId);
    if (!player) return;
    player.connected = false;
    player.disconnectedAt = this.liveNow(now);
    this.syncReadyGate(this.liveNow(now));
  }

  startGame(now = Date.now()): void {
    if (this.paused) this.resume(now);
    if (this.phase !== 'LOBBY') throw new Error('Already started');
    if (this.players.length < MIN_PLAYERS) throw new Error('Need at least 2 players');
    if (this.players.some((p) => !p.isBot && !p.onboarded)) throw new Error('Everyone must finish the how-to-play guide');
    if (this.players.some((p) => !p.isBot && !p.connected)) throw new Error('Every seat must be connected');
    this.startingPlayerCount = this.players.length;
    this.map = generateMap(this.rng, this.startingPlayerCount);
    const activeKeys = new Set(this.map.filter((hex) => !hex.collapsed).map((hex) => hexKey(hex.q, hex.r)));
    const spawns = spawnPositions(this.players.length, this.rng, activeKeys);
    this.players.forEach((p, i) => {
      const spawn = spawns[i]!;
      p.q = spawn.q;
      p.r = spawn.r;
      p.prevQ = spawn.q;
      p.prevR = spawn.r;
      p.lives = START_LIVES;
      p.shields = 0;
      p.inventory = { shield: 0, extraLife: 0, doubleMove: 0 };
      p.shieldArmed = false;
      p.doubleMoveArmed = false;
      p.cloakedRound = null;
      p.pendingShield = false;
      p.pendingExtraLives = 0;
      p.resources = { wood: 1, food: 1, iron: 0 };
      p.edge = 0;
      p.isAlive = true;
      p.accusationUsed = false;
      p.role = 'SURVIVOR';
      p.ready = false;
      p.poisonCooldownUntilRound = 1;
      p.recruitedById = null;
      p.recruitmentNotice = null;
      p.matchStats = emptyMatchStatCounters();
    });
    this.matchId = randomUUID();
    this.miniGamePlayCounts = {};
    this.recentMiniGameKinds = [];
    this.usedWordleSecrets = new Set();
    this.murdererId = null;
    this.roundUpClashThisRound = false;
    if (this.includeMurderer && this.players.length >= MURDERER_MIN_PLAYERS) {
      const murderer = this.rng.pick(this.players);
      murderer.role = 'MURDERER';
      this.murdererId = murderer.id;
    }
    this.lobbyCountdownExpired = false;
    this.round = 1;
    this.poisonCooldownUntilRound = 1;
    this.pendingPoisons = [];
    this.pendingAccusations = [];
    this.tradeOffers = [];
    this.tradeOfferTimes = {};
    this.showdown = false;
    this.showdownStarted = false;
    this.clues = [];
    this.recruitUsed = false;
    this.roundUpSpawnRounds = this.includeMassBrawl ? scheduleRoundUpRounds(this.rng) : [];
    this.roundUpSpawnedCount = 0;
    this.roundUpTriggeredCount = 0;
    this.activeRoundUp = null;
    this.roundUpBanner = null;
    this.roundUpRetry = false;
    this.enterPhase('ROLE_REVEAL', now);
  }

  markReady(playerId: string, now = Date.now()): void {
    now = this.liveNow(now);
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

  lobbyCountdownMs(): number {
    return Math.max(400, Math.round(LOBBY_COUNTDOWN_MS * this.timerScale));
  }

  lobbyAddTimeMs(): number {
    return Math.max(400, Math.round(LOBBY_ADD_TIME_MS * this.timerScale));
  }

  startLobbyCountdown(now = Date.now()): void {
    if (this.phase !== 'LOBBY') return;
    this.lobbyCountdownExpired = false;
    this.phaseStartedAt = now;
    this.phaseEndsAt = now + this.lobbyCountdownMs();
  }

  addLobbyTime(now = Date.now()): void {
    if (this.phase !== 'LOBBY') throw new Error('Add time only works in the lobby');
    const extra = this.lobbyAddTimeMs();
    if (this.phaseEndsAt == null || this.phaseEndsAt <= now || this.lobbyCountdownExpired) {
      this.lobbyCountdownExpired = false;
      this.phaseStartedAt = now;
      this.phaseEndsAt = now + extra;
      return;
    }
    this.phaseEndsAt += extra;
  }

  canStartLobby(): boolean {
    return (
      this.players.length >= MIN_PLAYERS &&
      this.players.every((p) => p.isBot || p.onboarded) &&
      this.players.every((p) => p.isBot || p.connected)
    );
  }

  tryStartLobby(now = Date.now()): boolean {
    if (this.phase !== 'LOBBY' || !this.canStartLobby()) return false;
    this.startGame(now);
    return true;
  }

  expireLobbyCountdown(now = Date.now()): void {
    if (this.phase !== 'LOBBY') return;
    for (const player of this.players) player.ready = true;
    this.lobbyCountdownExpired = true;
    this.phaseEndsAt = now;
    this.tryStartLobby(now);
  }

  onLobbyRosterChanged(now = Date.now()): void {
    if (this.phase !== 'LOBBY') return;
    if (this.lobbyCountdownExpired || this.phaseEndsAt == null) this.startLobbyCountdown(now);
    this.maybeStartLobbyCountdown(now);
  }

  maybeStartLobbyCountdown(now = Date.now()): void {
    if (this.phase !== 'LOBBY') return;
    if (this.phaseEndsAt == null && !this.lobbyCountdownExpired) this.startLobbyCountdown(now);
    if (this.players.length >= MIN_PLAYERS && this.players.every((p) => p.ready)) this.tryStartLobby(now);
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
    if (this.paused) throw new Error('Crafting is paused');
    const player = this.requireLiving(playerId);
    if (item === 'shield' || item === 'medkit') {
      if (this.phase === 'LOBBY' || this.phase === 'GAME_OVER') throw new Error('Crafting is only available during a match');
    } else if (this.phase !== 'MOVEMENT') {
      throw new Error('Crafting is only allowed during Movement');
    }
    if (item === 'shield') {
      if (player.shields > 0 || player.shieldArmed || player.pendingShield) throw new Error('Already shielded');
      if (!canAfford(player.resources, CRAFT_COSTS.shield)) throw new Error(craftNeedMessage(CRAFT_COSTS.shield));
      spendResources(player.resources, CRAFT_COSTS.shield);
      player.matchStats.itemsCrafted += 1;
      if (this.contestResultPending(player.id)) {
        player.pendingShield = true;
        return;
      }
      player.shields = 1;
      player.shieldArmed = true;
      player.inventory.shield = 1;
      return;
    }
    if (item === 'medkit') {
      if (player.lives + player.pendingExtraLives >= MAX_LIVES) throw new Error('Already at max lives');
      if (!canAfford(player.resources, CRAFT_COSTS.extraLife)) throw new Error(craftNeedMessage(CRAFT_COSTS.extraLife));
      spendResources(player.resources, CRAFT_COSTS.extraLife);
      player.matchStats.itemsCrafted += 1;
      if (this.contestResultPending(player.id)) {
        player.pendingExtraLives += 1;
        return;
      }
      this.restoreLife(player);
      return;
    }
    if (item === 'doubleMove') {
      this.usePower(playerId, 'doubleMove');
      return;
    }
    if (item === 'cloak') {
      if (this.isCloaked(player)) throw new Error('Already cloaked');
      if (!canAfford(player.resources, CRAFT_COSTS.cloak)) throw new Error(craftNeedMessage(CRAFT_COSTS.cloak));
      spendResources(player.resources, CRAFT_COSTS.cloak);
      player.cloakedRound = this.round;
      player.matchStats.itemsCrafted += 1;
      return;
    }
    throw new Error('Unknown item');
  }

  contestResultPending(playerId: string): boolean {
    if (this.phase !== 'MINIGAMES_AND_BOXES' && this.phase !== 'REVEAL_AND_BOX') return false;
    return this.miniGames.some((game) => game.playerIds.includes(playerId));
  }

  bankTrade(playerId: string, giveRaw: unknown, receiveRaw: unknown): void {
    if (this.phase !== 'MOVEMENT') throw new Error('Bank trades are only allowed during Movement');
    const player = this.requireLiving(playerId);
    if (!isResourceKind(giveRaw)) throw new Error('Pick a valid resource to give');
    if (!isResourceKind(receiveRaw)) throw new Error('Pick a valid resource to receive');
    if (giveRaw === receiveRaw) throw new Error('Give and receive must be different resources');
    if (player.resources[giveRaw] < BANK_TRADE_GIVE) throw new Error(bankTradeNeedMessage(giveRaw));
    player.resources[giveRaw] -= BANK_TRADE_GIVE;
    player.resources[receiveRaw] += 1;
    if (player.doubleMoveArmed && !canAfford(player.resources, CRAFT_COSTS.doubleMove)) {
      player.doubleMoveArmed = false;
      if (player.pendingMove) {
        const legal = legalMovesFor({ q: player.q, r: player.r }, this.map, 1);
        if (!legal.some((hex) => sameHex(hex, player.pendingMove!))) player.pendingMove = null;
      }
    }
    this.tradeNotices.push({
      playerIds: [player.id],
      message: `Traded ${BANK_TRADE_GIVE} ${RESOURCE_LABELS[giveRaw]} for 1 ${RESOURCE_LABELS[receiveRaw]}`,
    });
    this.damageFeed.push(this.event('trade', bankTradeFeedText(player.name, giveRaw, receiveRaw)));
  }

  usePower(playerId: string, item: PowerItem): void {
    const player = this.requireLiving(playerId);
    if (item === 'doubleMove') {
      if (this.phase !== 'MOVEMENT') throw new Error('Double Move is used during Movement');
      if (player.doubleMoveArmed) {
        player.doubleMoveArmed = false;
        return;
      }
      if (!canAfford(player.resources, CRAFT_COSTS.doubleMove)) {
        throw new Error(craftNeedMessage(CRAFT_COSTS.doubleMove));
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
    if (!this.hasLivingMurderer()) throw new Error('There is no Murderer to accuse');
    if (accuser.accusationUsed) throw new Error('Accusation already used');
    const target = this.playerById(targetId);
    if (!target || !target.isAlive || target.id === accuser.id) throw new Error('Invalid accusation target');
    accuser.accusationUsed = true;
    accuser.matchStats.accusation = 'pending';
    this.pendingAccusations.push({ accuserId: accuser.id, targetId: target.id });
    this.maybeAdvance(now);
  }

  submitEncounter(playerId: string, choice: EncounterChoice, now = Date.now()): void {
    if (this.phase !== 'ENCOUNTER_DECISION') throw new Error('No encounter decision right now');
    const player = this.requireLiving(playerId);
    if (!this.pairPartners(player)) throw new Error('Not in a 2-player encounter');
    player.encounterChoice = 'fight';
    void choice;
    this.maybeAdvance(now);
  }

  submitPoison(playerId: string, targetId: string, now = Date.now()): void {
    if (this.phase !== 'ENCOUNTER_DECISION') throw new Error('Poison is chosen during Encounters');
    const murderer = this.requireLiving(playerId);
    if (murderer.role !== 'MURDERER') throw new Error('Only the Murderer can poison');
    if (this.round < murderer.poisonCooldownUntilRound) throw new Error('Poison is on cooldown');
    const targets = this.coLocatedOthers(murderer);
    const target = targets.find((p) => p.id === targetId);
    if (!target) throw new Error('Target is not on your hex');
    if (target.role === 'MURDERER') throw new Error('Murderers cannot poison each other');
    if (this.cloakAvoidsFights() && this.isCloaked(target)) throw new Error('That player is cloaked');
    if (target.lives <= 1) throw new Error('Cannot poison a player with 1 life left');
    murderer.poisonTargetId = targetId;
    murderer.poisonDecided = true;
    murderer.matchStats.poisonsPlaced += 1;
    this.maybeAdvance(now);
  }

  skipPoison(playerId: string, now = Date.now()): void {
    if (this.phase !== 'ENCOUNTER_DECISION') throw new Error('Poison is chosen during Encounters');
    const murderer = this.requireLiving(playerId);
    if (murderer.role !== 'MURDERER') throw new Error('Only the Murderer can poison');
    if (murderer.poisonDecided) {
      this.maybeAdvance(now);
      return;
    }
    murderer.poisonTargetId = null;
    murderer.poisonDecided = true;
    this.maybeAdvance(now);
  }

  recruit(playerId: string, targetId: string, now = Date.now()): void {
    if (this.phase !== 'MOVEMENT') throw new Error('Recruit happens during Movement');
    const murderer = this.requireLiving(playerId);
    if (!this.canRecruit(murderer)) throw new Error('Recruit is not available');
    const target = this.playerById(targetId);
    if (!target || !target.isAlive || target.id === murderer.id) throw new Error('Invalid recruit target');
    if (target.role === 'MURDERER') throw new Error('That player is already a Murderer');
    target.role = 'MURDERER';
    target.recruitedById = murderer.id;
    target.recruitmentNotice = `You were recruited. ${murderer.name} is the Murderer.`;
    target.poisonCooldownUntilRound = this.round;
    this.recruitUsed = true;
    this.maybeAdvance(now);
  }

  requestDuel(playerId: string, targetId: string, now = Date.now()): void {
    now = this.liveNow(now);
    if (this.phase !== 'ENCOUNTER_DECISION') throw new Error('Duel requests happen during Encounters');
    const player = this.requireLiving(playerId);
    if (!this.isSolo(player) || this.isSuddenDeath() || this.showdown) throw new Error('Only a lone player can request a duel');
    if (this.cloakAvoidsFights() && this.isCloaked(player)) throw new Error('Cloaked players cannot start a duel');
    if (this.acceptedDuelFor(player.id)) throw new Error('You are already in a duel');
    if (this.incomingDuel(player.id)) throw new Error('Respond to your duel challenge first');
    if (player.duelTargetId || player.duelSkipped) throw new Error('Duel choice already locked');
    const targets = this.duelRequestTargets(player);
    if (!targets.some((other) => other.id === targetId)) throw new Error('That player cannot be challenged');
    player.duelTargetId = targetId;
    player.duelSkipped = false;
    const expiresAt = now + this.scaledMs(DUEL_ACCEPT_MS);
    this.pendingDuels.push({
      fromId: player.id,
      toId: targetId,
      status: 'pending',
      expiresAt,
    });
    if (this.phaseEndsAt !== null) this.phaseEndsAt = Math.max(this.phaseEndsAt, expiresAt);
    this.maybeAdvance(now);
  }

  skipDuelRequest(playerId: string, now = Date.now()): void {
    now = this.liveNow(now);
    if (this.phase !== 'ENCOUNTER_DECISION') throw new Error('Duel requests happen during Encounters');
    const player = this.requireLiving(playerId);
    if (!this.isSolo(player)) throw new Error('Only a lone player can skip a duel request');
    if (this.acceptedDuelFor(player.id)) throw new Error('You are already in a duel');
    if (this.incomingDuel(player.id)) throw new Error('Respond to your duel challenge first');
    const outgoing = this.outgoingDuel(player.id);
    if (outgoing) outgoing.status = 'declined';
    player.duelSkipped = true;
    player.duelTargetId = null;
    this.maybeAdvance(now);
  }

  offerTrade(
    fromPlayerId: string,
    toPlayerIdsRaw: unknown,
    offerRaw: unknown,
    requestRaw: unknown,
    now = Date.now(),
  ): TradeOffer[] {
    this.assertTradingOpen();
    this.pruneTradeOffers();
    const from = this.requireLiving(fromPlayerId);
    const toPlayerIds = normalizeTradeRecipients(toPlayerIdsRaw);
    if (toPlayerIds.includes(from.id)) throw new Error('You cannot trade with yourself');
    const recipients = toPlayerIds.map((id) => {
      const to = this.playerById(id);
      if (!to || !to.isAlive) throw new Error('That player is not available to trade');
      return to;
    });
    const offer = parseTradeBundle(offerRaw, 'You give');
    const request = parseTradeBundle(requestRaw, 'You want');
    if (resourceTotal(offer) < 1) throw new Error('Offer at least 1 resource');
    if (resourceTotal(request) < 1) throw new Error('Ask for at least 1 resource');
    if (!hasResources(from.resources, offer)) throw new Error('You do not have those resources');
    this.assertTradeOfferRate(from.id, now);

    for (const existing of this.tradeOffers) {
      if (existing.fromPlayerId === from.id && existing.status === 'pending') existing.status = 'cancelled';
    }

    const groupId = randomUUID();
    const created: TradeOffer[] = [];
    for (const to of recipients) {
      const trade: InternalTradeOffer = {
        id: randomUUID(),
        groupId,
        fromPlayerId: from.id,
        toPlayerId: to.id,
        toPlayerIds: recipients.map((player) => player.id),
        offer: cloneResources(offer),
        request: cloneResources(request),
        status: 'pending',
        createdAt: now,
        botRespondAt: to.isBot ? now + this.botTradeDelayMs() : null,
      };
      this.tradeOffers.push(trade);
      created.push(publicTradeOffer(trade));
    }
    this.trimTradeHistory();
    return created;
  }

  respondTrade(playerId: string, offerId: string, action: 'accept' | 'decline', now = Date.now()): TradeOffer {
    this.assertTradingOpen();
    this.pruneTradeOffers();
    const player = this.requireLiving(playerId);
    if (action !== 'accept' && action !== 'decline') throw new Error('Choose accept or decline');
    const trade = this.tradeOffers.find((item) => item.id === offerId && item.status === 'pending');
    if (!trade || trade.toPlayerId !== player.id) throw new Error('No trade offer to respond to');
    if (action === 'decline') {
      trade.status = 'declined';
      this.tradeNotices.push({
        playerIds: [trade.fromPlayerId],
        message: `${player.name} declined your trade`,
      });
      this.trimTradeHistory();
      return publicTradeOffer(trade);
    }

    const from = this.playerById(trade.fromPlayerId);
    if (!from?.isAlive || !player.isAlive) {
      trade.status = 'cancelled';
      this.trimTradeHistory();
      throw new Error('Trade cancelled because a player is no longer in the match');
    }
    if (!hasResources(from.resources, trade.offer)) {
      this.closeTradeGroup(trade.groupId, 'cancelled');
      this.tradeNotices.push({
        playerIds: [from.id, player.id],
        message: 'Trade cancelled because the resources are no longer available',
      });
      this.trimTradeHistory();
      throw new Error('Trade cancelled because the resources are no longer available');
    }
    if (!hasResources(player.resources, trade.request)) {
      trade.status = 'declined';
      this.trimTradeHistory();
      throw new Error('You no longer have the resources for this trade');
    }

    subtractResources(from.resources, trade.offer);
    subtractResources(player.resources, trade.request);
    addResources(from.resources, trade.request);
    addResources(player.resources, trade.offer);
    trade.status = 'accepted';
    this.closeTradeGroup(trade.groupId, 'cancelled', trade.id);
    const feedText = playerTradeFeedText(from.name, player.name, trade.offer, trade.request);
    this.damageFeed.push(this.event('trade', feedText));
    this.tradeNotices.push({
      playerIds: [from.id],
      message: `Trade complete with ${player.name}`,
    });
    this.tradeNotices.push({
      playerIds: [player.id],
      message: `Trade complete with ${from.name}`,
    });
    this.tradeNotices.push({
      playerIds: 'room',
      message: feedText,
    });
    void now;
    this.trimTradeHistory();
    return publicTradeOffer(trade);
  }

  cancelTrade(playerId: string, offerId?: string): TradeOffer {
    this.assertTradingOpen();
    this.pruneTradeOffers();
    const player = this.requireLiving(playerId);
    const trade = offerId
      ? this.tradeOffers.find((item) => item.id === offerId)
      : this.tradeOffers.find((item) => item.fromPlayerId === player.id && item.status === 'pending');
    if (!trade || trade.fromPlayerId !== player.id || trade.status !== 'pending') {
      throw new Error('No pending trade to cancel');
    }
    const pendingRecipients = this.tradeOffers
      .filter((item) => item.groupId === trade.groupId && item.status === 'pending')
      .map((item) => item.toPlayerId);
    this.closeTradeGroup(trade.groupId, 'cancelled');
    if (pendingRecipients.length > 0) {
      this.tradeNotices.push({
        playerIds: pendingRecipients,
        message: `${player.name} cancelled a trade offer`,
      });
    }
    this.trimTradeHistory();
    return publicTradeOffer({ ...trade, status: 'cancelled' });
  }

  private closeTradeGroup(groupId: string, status: TradeOfferStatus, exceptId?: string): void {
    for (const item of this.tradeOffers) {
      if (item.groupId !== groupId || item.status !== 'pending' || item.id === exceptId) continue;
      item.status = status;
    }
  }

  takeTradeNotices(): { playerIds: string[] | 'room'; message: string }[] {
    const notices = this.tradeNotices;
    this.tradeNotices = [];
    return notices;
  }

  pendingTradesFor(playerId: string): TradeOffer[] {
    this.pruneTradeOffers();
    return this.tradeOffers
      .filter((offer) => offer.status === 'pending' && (offer.fromPlayerId === playerId || offer.toPlayerId === playerId))
      .map(publicTradeOffer);
  }

  respondDuel(playerId: string, accept: boolean, now = Date.now()): void {
    now = this.liveNow(now);
    if (this.phase !== 'ENCOUNTER_DECISION') throw new Error('No duel challenge right now');
    const player = this.requireLiving(playerId);
    const pending = this.incomingDuel(player.id);
    if (!pending) throw new Error('No duel challenge right now');
    pending.status = accept ? 'accepted' : 'declined';
    player.duelResponded = true;
    player.duelTargetId = null;
    player.duelSkipped = false;
    if (!accept) {
      const challenger = this.playerById(pending.fromId);
      if (challenger) {
        challenger.duelTargetId = null;
        challenger.duelSkipped = true;
      }
    }
    this.maybeAdvance(now);
  }

  tapToStart(playerId: string, gameId: string, now = Date.now()): void {
    if (this.paused) throw new Error('Match is paused');
    now = this.liveNow(now);
    if (this.phase !== 'MINIGAMES_AND_BOXES') throw new Error('No mini-game right now');
    const game = this.miniGames.find((item) => item.id === gameId);
    if (!game || !game.playerIds.includes(playerId)) throw new Error('Unknown mini-game');
    game.ready[playerId] = true;
    if (game.playerIds.every((id) => game.ready[id] || this.playerById(id)?.isBot)) {
      this.beginMiniGamePlay(game, now, true);
    }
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
      guessNearestGuess?: number;
      memoryTap?: number;
      mathIndex?: number;
      higherLowerPick?: 'left' | 'right';
      tttIndex?: number;
      splitChoice?: SplitOrStealChoice;
      connectFourCol?: number;
      rpsThrow?: RpsThrow;
      rpsRound?: number;
      hexTap?: number;
      hexTapDone?: boolean;
      quickDrawTap?: boolean;
      quickDrawDone?: boolean;
      tapToStart?: boolean;
      hotPotatoPass?: string;
      speedTap?: boolean;
      speedTapDone?: boolean;
      cardGuess?: 'higher' | 'lower';
      cutWireIndex?: number;
      hexSnipeHide?: number[];
      hexSnipeFire?: number[];
      wordleGuess?: string;
      pointlessAnswer?: string;
      pointlessAccept?: string;
      pointlessDraft?: string;
    },
    now = Date.now(),
  ): void {
    if (this.paused) throw new Error('Match is paused');
    now = this.liveNow(now);
    if (this.phase !== 'MINIGAMES_AND_BOXES') throw new Error('No mini-game right now');
    const player = this.requireLiving(playerId);
    const game = this.miniGames.find((g) => g.id === payload.gameId);
    if (!game || !game.playerIds.includes(playerId)) throw new Error('Unknown mini-game');
    if (typeof payload.elapsedMs === 'number') payload.elapsedMs = roundMs(payload.elapsedMs);
    if (typeof payload.reactionMs === 'number') payload.reactionMs = roundMs(payload.reactionMs);
    if (payload.tapToStart) {
      this.tapToStart(playerId, payload.gameId, now);
      return;
    }
    if (now < game.playStartsAt) throw new Error('Tap to Start first');
    if (game.kind === 'quick_draw' && game.quickDraw && now >= this.quickDrawDeadline(game.quickDraw)) {
      this.finishQuickDraw(game, now);
      this.maybeAdvance(now);
      if (payload.quickDrawDone) return;
      throw new Error('Time is up');
    }
    if (game.submitted[playerId]) return;
    const quickDrawDeadline = game.quickDraw ? this.quickDrawDeadline(game.quickDraw) : Infinity;
    const deadline = Math.min(this.phaseEndsAt ?? Infinity, quickDrawDeadline,
      game.ticTacToe?.turnEndsAt ?? game.connectFour?.turnEndsAt ??
      game.splitOrSteal?.endsAt ?? game.rps?.endsAt ??
      (game.cardHigherLower?.phase === 'answer' ? game.cardHigherLower.flipEndsAt : null) ??
      game.hotPotato?.explodeAt ?? game.speedTap?.endsAt ??
      game.cutTheWire?.turnEndsAt ?? game.hexSnipe?.phaseEndsAt ?? game.wordle?.endsAt ??
      (game.kind === 'pointless' ? game.playStartsAt + game.durationMs : Infinity));
    if (game.kind === 'hot_potato' && game.hotPotato && now >= game.hotPotato.explodeAt) {
      this.explodeHotPotato(game, now);
      this.maybeAdvance(now);
      throw new Error('The bomb already exploded');
    }
    if (game.kind === 'cut_the_wire' && game.cutTheWire && !game.cutTheWire.exploding && game.cutTheWire.turnEndsAt && now >= game.cutTheWire.turnEndsAt) {
      this.tickCutTheWire(game, now);
      this.maybeAdvance(now);
      return;
    }
    if (game.kind === 'hex_snipe' && game.hexSnipe && game.hexSnipe.phase !== 'reveal' && game.hexSnipe.phaseEndsAt && now >= game.hexSnipe.phaseEndsAt) {
      this.tickHexSnipe(game, now);
      this.maybeAdvance(now);
      return;
    }
    if (game.kind === 'wordle' && game.wordle && !game.wordle.revealed && game.wordle.endsAt && now >= game.wordle.endsAt) {
      this.tickWordle(game, now);
      this.maybeAdvance(now);
      return;
    }
    if (game.kind === 'card_higher_lower' && game.cardHigherLower?.phase === 'answer' && game.cardHigherLower.flipEndsAt && now >= game.cardHigherLower.flipEndsAt) {
      this.revealCardHigherLower(game, now);
      this.maybeAdvance(now);
      throw new Error('Time is up');
    }
    if (now >= deadline) throw new Error('Time is up');
    if (game.kind === 'trivia') {
      this.submitTriviaAnswer(game, player, payload, now);
      this.maybeAdvance(now);
      return;
    }
    if (game.kind === 'memory') {
      this.submitMemoryTap(game, player, payload, now);
      this.maybeAdvance(now);
      return;
    }
    if (game.kind === 'math') {
      this.submitMathAnswer(game, player, payload, now);
      this.maybeAdvance(now);
      return;
    }
    if (game.kind === 'higher_lower') {
      this.submitHigherLowerAnswer(game, player, payload, now);
      this.maybeAdvance(now);
      return;
    }
    if (game.kind === 'tic_tac_toe') {
      this.submitTicTacToeMove(game, player, payload, now);
      this.maybeAdvance(now);
      return;
    }
    if (game.kind === 'split_or_steal') {
      this.submitSplitOrSteal(game, player, payload, now);
      this.maybeAdvance(now);
      return;
    }
    if (game.kind === 'connect_four') {
      this.submitConnectFourMove(game, player, payload, now);
      this.maybeAdvance(now);
      return;
    }
    if (game.kind === 'rps') {
      this.submitRpsThrow(game, player, payload, now);
      this.maybeAdvance(now);
      return;
    }
    if (game.kind === 'hex_tap') {
      this.submitHexTap(game, player, payload, now);
      this.maybeAdvance(now);
      return;
    }
    if (game.kind === 'quick_draw') {
      this.submitQuickDraw(game, player, payload, now);
      this.maybeAdvance(now);
      return;
    }
    if (game.kind === 'hot_potato') {
      this.submitHotPotato(game, player, payload, now);
      this.maybeAdvance(now);
      return;
    }
    if (game.kind === 'speed_tap') {
      this.submitSpeedTap(game, player, payload, now);
      this.maybeAdvance(now);
      return;
    }
    if (game.kind === 'card_higher_lower') {
      this.submitCardHigherLower(game, player, payload, now);
      this.maybeAdvance(now);
      return;
    }
    if (game.kind === 'cut_the_wire') {
      this.submitCutTheWire(game, player, payload, now);
      this.maybeAdvance(now);
      return;
    }
    if (game.kind === 'hex_snipe') {
      this.submitHexSnipe(game, player, payload, now);
      this.maybeAdvance(now);
      return;
    }
    if (game.kind === 'wordle') {
      this.submitWordle(game, player, payload, now);
      this.maybeAdvance(now);
      return;
    }
    if (game.kind === 'pointless') {
      this.submitPointless(game, player, payload, now);
      this.maybeAdvance(now);
      return;
    }
    if (game.kind === 'blind') {
      const goAt = game.blindClock?.goAt ?? game.playStartsAt;
      if (now + BLIND_EARLY_GRACE_MS < goAt) throw new Error('Wait for GO');
    }
    const numericGuess = game.kind === 'guess_nearest'
      ? (payload.guessNearestGuess ?? payload.estimateGuess)
      : payload.estimateGuess;
    if (game.kind === 'guess_nearest') payload.estimateGuess = numericGuess;
    const score = this.scoreMinigame(game, player, payload);
    if ((game.kind === 'estimate' || game.kind === 'guess_nearest') && (!Number.isFinite(numericGuess) || !Number.isFinite(score))) {
      throw new Error(game.kind === 'guess_nearest' ? 'Enter a valid guess' : 'Enter a valid estimate');
    }
    game.results[playerId] = score;
    game.submitted[playerId] = true;
    game.submittedAt[playerId] = now;
    player.miniGameSubmitted = true;
    player.miniGameScore = score;
    if ((game.kind === 'estimate' || game.kind === 'guess_nearest') && typeof numericGuess === 'number') {
      game.estimateGuesses[playerId] = numericGuess;
    }
    if (game.kind === 'blind') {
      this.setBlindFeedback(game, player, payload.elapsedMs ?? 0);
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
    if (!Number.isInteger(payload.triviaIndex) || payload.triviaIndex! < 0 || payload.triviaIndex! >= view.options.length) {
      throw new Error('Invalid quiz answer');
    }
    const elapsed = clamp(roundMs(payload.elapsedMs ?? TRIVIA_MS), 0, TRIVIA_MS);
    game.triviaElapsed[player.id] = (game.triviaElapsed[player.id] ?? 0) + elapsed;
    const correct = payload.triviaIndex === view.answer;
    if (correct) {
      game.triviaCorrect[player.id] = (game.triviaCorrect[player.id] ?? 0) + 1;
    }
    if (game.mode === 'solo') {
      this.setChoiceFeedback(game, player.id, {
        correct,
        prompt: view.prompt,
        options: view.options,
        pickedIndex: payload.triviaIndex,
        correctIndex: view.answer,
      });
    }
    game.triviaProgress[player.id] = progress + 1;
    if ((game.triviaProgress[player.id] ?? 0) < 2) return;
    const totalCorrect = game.triviaCorrect[player.id] ?? 0;
    const totalElapsed = game.triviaElapsed[player.id] ?? 0;
    const score = totalCorrect * 1_000_000 - totalElapsed;
    game.results[player.id] = score;
    game.submitted[player.id] = true;
    game.submittedAt[player.id] = now;
    player.miniGameSubmitted = true;
    player.miniGameScore = score;
    this.maybeStartTriviaReveal(game, now);
  }

  private nextFeedbackSeq(game: MiniGameSession, playerId: string): number {
    return (game.answerFeedback[playerId]?.seq ?? 0) + 1;
  }

  private setChoiceFeedback(
    game: MiniGameSession,
    playerId: string,
    input: { correct: boolean; prompt: string; options: string[]; pickedIndex?: number; correctIndex: number },
  ): void {
    const answer = input.options[input.correctIndex] ?? '';
    game.answerFeedback[playerId] = {
      seq: this.nextFeedbackSeq(game, playerId),
      correct: input.correct,
      tone: input.correct ? 'good' : 'bad',
      message: input.correct ? 'Correct!' : `Wrong - Answer: ${answer}`,
      prompt: input.prompt,
      options: input.options,
      pickedIndex: input.pickedIndex,
      correctIndex: input.correctIndex,
    };
  }

  private setMemoryFeedback(
    game: MiniGameSession,
    playerId: string,
    tap: number,
    expected: number,
    correct: boolean,
    finished: boolean,
  ): void {
    game.answerFeedback[playerId] = {
      seq: this.nextFeedbackSeq(game, playerId),
      correct,
      tone: correct ? 'good' : 'bad',
      message: correct ? (finished ? 'Correct!' : 'Good') : `Wrong - Answer: tile ${expected + 1}`,
      memoryTap: tap,
      expectedTap: expected,
    };
  }

  private setBlindFeedback(game: MiniGameSession, player: InternalPlayer, elapsedMs: number): void {
    const elapsed = clamp(roundMs(elapsedMs), 0, BLIND_DURATION_MS);
    const target = 7000;
    const off = Math.abs(elapsed - target);
    const tone = off <= 400 ? 'good' : off <= 1000 ? 'close' : 'bad';
    game.answerFeedback[player.id] = {
      seq: this.nextFeedbackSeq(game, player.id),
      correct: off <= 400,
      tone,
      message: `Target: 7.0s · You stopped at ${(elapsed / 1000).toFixed(1)}s (off by ${(off / 1000).toFixed(1)}s)`,
    };
  }


  private turnMs(): number {
    return Math.max(800, Math.round(TIC_TAC_TOE_TURN_MS * Math.max(this.timerScale, 0.35)));
  }

  private scaledMs(ms: number): number {
    return Math.max(800, Math.round(ms * Math.max(this.timerScale, 0.35)));
  }

  private revealMs(game?: MiniGameSession): number {
    return game && !this.hasHumanContestant(game) ? 0 : Math.max(900, Math.round(1600 * Math.max(this.timerScale, 0.35)));
  }

  private submitTicTacToeMove(
    game: MiniGameSession,
    player: InternalPlayer,
    payload: { tttIndex?: number },
    now: number,
  ): void {
    const ttt = game.ticTacToe;
    if (!ttt || ttt.winnerId || ttt.draw) throw new Error('Tic-Tac-Toe is over');
    if (ttt.turnPlayerId !== player.id) throw new Error('Not your turn');
    if (typeof payload.tttIndex !== 'number') throw new Error('Invalid square');
    this.applyTicTacToeTurn(game, player.id, payload.tttIndex, now);
  }

  private boardOpponentId(game: MiniGameSession, playerId: string): string | null {
    if (game.vsComputer) return playerId === MYSTERY_COMPUTER_ID ? game.playerIds[0] ?? null : MYSTERY_COMPUTER_ID;
    return game.playerIds.find((id) => id !== playerId) ?? null;
  }

  private applyTicTacToeTurn(game: MiniGameSession, playerId: string, index: number, now: number): void {
    const ttt = game.ticTacToe;
    if (!ttt || ttt.winnerId || ttt.draw) return;
    const mark = ttt.marks[playerId];
    if (!mark) throw new Error('Unknown Tic-Tac-Toe player');
    ttt.board = applyTicTacToeMove(ttt.board, index, mark);
    const winnerMark = ticTacToeWinner(ttt.board);
    if (winnerMark) {
      ttt.winnerId = playerId;
      ttt.turnPlayerId = null;
      ttt.turnEndsAt = null;
      this.finishTicTacToe(game, now);
      return;
    }
    if (ticTacToeDraw(ttt.board)) {
      ttt.draw = true;
      ttt.turnPlayerId = null;
      ttt.turnEndsAt = null;
      this.finishTicTacToe(game, now);
      return;
    }
    const nextId = this.boardOpponentId(game, playerId);
    ttt.turnPlayerId = nextId;
    ttt.turnEndsAt = now + this.turnMs();
    if (game.vsComputer && nextId === MYSTERY_COMPUTER_ID) {
      const mark = ttt.marks[MYSTERY_COMPUTER_ID]!;
      this.applyTicTacToeTurn(game, MYSTERY_COMPUTER_ID, chooseTicTacToeMove(ttt.board, mark, this.rng), now);
    }
  }

  private finishTicTacToe(game: MiniGameSession, now: number): void {
    const ttt = game.ticTacToe;
    if (!ttt) return;
    for (const id of game.playerIds) {
      const score = ttt.draw ? 0 : ttt.winnerId === id ? 1 : -1;
      game.results[id] = score;
      game.submitted[id] = true;
      game.submittedAt[id] = now;
      const player = this.playerById(id);
      if (player) {
        player.miniGameSubmitted = true;
        player.miniGameScore = score;
      }
    }
  }

  private advanceTicTacToeTimeouts(now: number): boolean {
    let changed = false;
    for (const game of this.miniGames) {
      if (now < game.playStartsAt) continue;
      const ttt = game.ticTacToe;
      if (game.kind !== 'tic_tac_toe' || !ttt || ttt.winnerId || ttt.draw || !ttt.turnPlayerId || !ttt.turnEndsAt) continue;
      if (now < ttt.turnEndsAt) continue;
      const index = randomOpenCell(ttt.board, this.rng);
      this.applyTicTacToeTurn(game, ttt.turnPlayerId, index, now);
      changed = true;
    }
    return changed;
  }

  private submitSplitOrSteal(
    game: MiniGameSession,
    player: InternalPlayer,
    payload: { splitChoice?: SplitOrStealChoice },
    now: number,
  ): void {
    const state = game.splitOrSteal;
    if (!state || state.revealed) throw new Error(`${GAME_TITLES.split_or_steal} is over`);
    if (!isSplitOrStealChoice(payload.splitChoice)) throw new Error(`Pick ${GAME_TITLES.split_or_steal}`);
    if (state.choices[player.id]) return;
    state.choices[player.id] = payload.splitChoice;
    this.maybeRevealSplitOrSteal(game, now);
  }

  private maybeRevealSplitOrSteal(game: MiniGameSession, now: number): void {
    const state = game.splitOrSteal;
    if (!state || state.revealed) return;
    const [aId, bId] = game.playerIds;
    if (!aId || !bId) return;
    if (!state.choices[aId] || !state.choices[bId]) return;
    const outcome = resolveSplitOrSteal(state.choices[aId]!, state.choices[bId]!);
    state.revealed = true;
    state.draw = outcome.draw;
    state.bothLose = outcome.bothLose;
    state.winnerId = outcome.winnerIndex === null ? null : game.playerIds[outcome.winnerIndex] ?? null;
    state.endsAt = null;
    state.revealUntil = now + this.revealMs(game);
    for (const id of game.playerIds) {
      const score = outcome.draw ? 0 : outcome.bothLose ? -1 : state.winnerId === id ? 1 : -1;
      const player = this.playerById(id);
      if (player) this.lockMiniGame(game, player, score, now);
      else {
        game.results[id] = score;
        game.submitted[id] = true;
        game.submittedAt[id] = now;
      }
    }
  }

  private submitConnectFourMove(
    game: MiniGameSession,
    player: InternalPlayer,
    payload: { connectFourCol?: number },
    now: number,
  ): void {
    const state = game.connectFour;
    if (!state || state.winnerId || state.draw) throw new Error(`${GAME_TITLES.connect_four} is over`);
    if (state.turnPlayerId !== player.id) throw new Error('Not your turn');
    if (typeof payload.connectFourCol !== 'number') throw new Error('Invalid column');
    this.applyConnectFourTurn(game, player.id, payload.connectFourCol, now);
  }

  private applyConnectFourTurn(game: MiniGameSession, playerId: string, col: number, now: number): void {
    const state = game.connectFour;
    if (!state || state.winnerId || state.draw) return;
    const disc = state.discs[playerId];
    if (!disc) throw new Error(`Unknown ${GAME_TITLES.connect_four} player`);
    state.board = applyConnectFourDrop(state.board, col, disc);
    const winnerDisc = connectFourWinner(state.board);
    if (winnerDisc) {
      state.winnerId = playerId;
      state.turnPlayerId = null;
      state.turnEndsAt = null;
      this.finishConnectFour(game, now);
      return;
    }
    if (connectFourDraw(state.board)) {
      state.draw = true;
      state.turnPlayerId = null;
      state.turnEndsAt = null;
      this.finishConnectFour(game, now);
      return;
    }
    const nextId = this.boardOpponentId(game, playerId);
    state.turnPlayerId = nextId;
    state.turnEndsAt = now + this.scaledMs(CONNECT_FOUR_TURN_MS);
    if (game.vsComputer && nextId === MYSTERY_COMPUTER_ID) {
      const disc = state.discs[MYSTERY_COMPUTER_ID]!;
      this.applyConnectFourTurn(game, MYSTERY_COMPUTER_ID, chooseConnectFourMove(state.board, disc, this.rng), now);
    }
  }

  private finishConnectFour(game: MiniGameSession, now: number): void {
    const state = game.connectFour;
    if (!state) return;
    for (const id of game.playerIds) {
      const score = state.draw ? 0 : state.winnerId === id ? 1 : -1;
      game.results[id] = score;
      game.submitted[id] = true;
      game.submittedAt[id] = now;
      const player = this.playerById(id);
      if (player) {
        player.miniGameSubmitted = true;
        player.miniGameScore = score;
      }
    }
  }

  private submitRpsThrow(
    game: MiniGameSession,
    player: InternalPlayer,
    payload: { rpsThrow?: RpsThrow; rpsRound?: number },
    now: number,
  ): void {
    const state = game.rps;
    if (!state || state.winnerId || state.draw) throw new Error('Rock Paper Scissors is over');
    if (state.revealed) throw new Error('Wait for the next throw');
    if (!isRpsThrow(payload.rpsThrow)) throw new Error('Pick rock, paper, or scissors');
    if (payload.rpsRound !== state.round) {
      throw new Error('That throw is for a previous round');
    }
    if (state.throws[player.id]) return;
    state.throws[player.id] = payload.rpsThrow;
    this.maybeRevealRps(game, now);
  }

  private maybeRevealRps(game: MiniGameSession, now: number): void {
    const state = game.rps;
    if (!state || state.revealed) return;
    const [aId, bId] = game.playerIds;
    if (!aId || !bId || !state.throws[aId] || !state.throws[bId]) return;
    state.revealed = true;
    state.lastThrows = { ...state.throws };
    const winner = rpsRoundWinner(state.throws[aId]!, state.throws[bId]!);
    if (winner === 0) state.scores[aId] = (state.scores[aId] ?? 0) + 1;
    if (winner === 1) state.scores[bId] = (state.scores[bId] ?? 0) + 1;
    state.endsAt = null;
    state.revealUntil = now + this.revealMs(game);
    if (rpsMatchOver(state.scores[aId] ?? 0, state.scores[bId] ?? 0, state.round)) {
      const matchWinner = rpsMatchWinner(state.scores[aId] ?? 0, state.scores[bId] ?? 0);
      state.draw = matchWinner === null;
      state.winnerId = matchWinner === null ? null : game.playerIds[matchWinner] ?? null;
      for (const id of game.playerIds) {
        const score = state.draw ? 0 : state.winnerId === id ? 1 : -1;
        const player = this.playerById(id);
        if (player) this.lockMiniGame(game, player, score, now);
      }
    }
  }

  private submitHexTap(
    game: MiniGameSession,
    player: InternalPlayer,
    payload: { hexTap?: number; hexTapDone?: boolean; elapsedMs?: number },
    now: number,
  ): void {
    const state = game.hexTap;
    if (!state) throw new Error('Hex Tap is not active');
    if (state.finished) return;
    if (payload.hexTapDone) {
      this.lockMiniGame(game, player, state.scores[player.id] ?? 0, now);
      if (game.playerIds.every((id) => game.submitted[id])) {
        this.finishHexTap(game, now);
      }
      return;
    }
    const hex = payload.hexTap;
    if (!Number.isInteger(hex) || hex! < 0 || hex! >= HEX_TAP_COUNT) throw new Error('Tap a hex');
    const elapsed = clamp(roundMs(payload.elapsedMs ?? now - game.startedAt), 0, game.durationMs + 500);
    const tapped = state.tapped[player.id] ?? [];
    const beat = activeHexTapBeat(state.schedule, hex!, elapsed, tapped);
    if (!beat) return;
    if (tapped.includes(beat.id)) return;
    tapped.push(beat.id);
    state.tapped[player.id] = tapped;
    state.scores[player.id] = applyHexTapScore(state.scores[player.id] ?? 0, beat.kind);
    player.miniGameScore = state.scores[player.id]!;
  }

  private finishHexTap(game: MiniGameSession, now: number): void {
    const state = game.hexTap;
    if (!state || state.finished) return;
    state.finished = true;
    for (const id of game.playerIds) {
      if (game.submitted[id]) {
        if (typeof game.results[id] === 'number') state.scores[id] = game.results[id]!;
        continue;
      }
      const seated = this.playerById(id);
      if (!seated) continue;
      const attempted = (state.tapped[id] ?? []).length > 0;
      if (!attempted) this.finalizeMissingScore(game, id, now);
      else this.lockMiniGame(game, seated, state.scores[id] ?? 0, now);
    }
    if (game.mode === 'solo') {
      const soloId = game.playerIds[0]!;
      state.winnerId = hexTapSoloPassed(state.scores[soloId] ?? 0) ? soloId : null;
      state.draw = false;
    } else {
      state.winnerId = hexTapWinner(state.scores, game.playerIds);
      state.draw = state.winnerId === null;
    }
    state.revealUntil = now + this.revealMs(game);
  }

  private submitQuickDraw(
    game: MiniGameSession,
    player: InternalPlayer,
    payload: { quickDrawTap?: boolean; quickDrawDone?: boolean; falseStart?: boolean },
    now: number,
  ): void {
    const state = game.quickDraw;
    if (!state || state.finished) throw new Error('Quick Draw is over');
    if (payload.quickDrawDone) {
      if (now >= state.endsAt) this.finishQuickDraw(game, now);
      return;
    }
    if (!payload.quickDrawTap) return;
    if (quickDrawTapIsEarly(now, state.goAt)) {
      state.penalties[player.id] = (state.penalties[player.id] ?? 0) + 1;
      state.taps[player.id] = (state.taps[player.id] ?? 0) - 1;
      player.miniGameScore = state.taps[player.id]!;
      return;
    }
    const unlockAt = quickDrawUnlockAt(state.goAt, state.penalties[player.id] ?? 0, this.scaledMs(QUICK_DRAW_PENALTY_MS));
    if (!quickDrawTapCounts(now, state.goAt, state.endsAt, unlockAt)) return;
    state.taps[player.id] = (state.taps[player.id] ?? 0) + 1;
    player.miniGameScore = state.taps[player.id]!;
  }

  private quickDrawDeadline(state: NonNullable<MiniGameSession['quickDraw']>): number {
    return Math.min(this.phaseEndsAt ?? Infinity, state.endsAt);
  }

  private finishQuickDraw(game: MiniGameSession, now: number): void {
    const state = game.quickDraw;
    if (!state || state.finished) return;
    state.finished = true;
    const rankedTaps = Object.fromEntries(game.playerIds.map((id) => {
      const taps = state.taps[id] ?? 0;
      const attempted = taps !== 0 || (state.penalties[id] ?? 0) > 0;
      return [id, attempted ? taps : Number.NEGATIVE_INFINITY];
    }));
    const winner = game.mode === 'solo'
      ? (quickDrawSoloPassed(state.taps[game.playerIds[0]!] ?? 0) ? game.playerIds[0]! : null)
      : quickDrawWinner(rankedTaps, game.playerIds);
    state.winnerId = winner;
    state.draw = game.mode !== 'solo' && winner === null;
    state.revealUntil = now + this.revealMs(game);
    for (const id of game.playerIds) {
      if (game.submitted[id]) continue;
      const taps = state.taps[id] ?? 0;
      const attempted = taps !== 0 || (state.penalties[id] ?? 0) > 0;
      if (!attempted) {
        this.finalizeMissingScore(game, id, now);
        continue;
      }
      const seated = this.playerById(id);
      if (seated) this.lockMiniGame(game, seated, taps, now);
    }
  }

  private advanceNewGameTimeouts(now: number): boolean {
    let changed = false;
    for (const game of this.miniGames) {
      if (now < game.playStartsAt) continue;
      if (game.kind === 'split_or_steal' && game.splitOrSteal && !game.splitOrSteal.revealed) {
        const state = game.splitOrSteal;
        if (state.endsAt && now >= state.endsAt) {
          for (const id of game.playerIds) {
            if (!state.choices[id]) state.choices[id] = 'split';
          }
          this.maybeRevealSplitOrSteal(game, now);
          changed = true;
        }
      }
      if (game.kind === 'connect_four' && game.connectFour && !game.connectFour.winnerId && !game.connectFour.draw) {
        const state = game.connectFour;
        if (state.turnPlayerId && state.turnEndsAt && now >= state.turnEndsAt) {
          this.applyConnectFourTurn(game, state.turnPlayerId, randomOpenColumn(state.board, this.rng), now);
          changed = true;
        }
      }
      if (game.kind === 'hex_tap' && game.hexTap && !game.hexTap.finished && now >= game.playStartsAt + game.durationMs) {
        this.finishHexTap(game, now);
        changed = true;
      }
      if (game.kind === 'quick_draw' && game.quickDraw && !game.quickDraw.finished && now >= game.quickDraw.endsAt) {
        this.finishQuickDraw(game, now);
        changed = true;
      }
      if (game.kind === 'hot_potato' && game.hotPotato && !game.hotPotato.exploding && now >= game.playStartsAt && now >= game.hotPotato.explodeAt && !game.playerIds.every((id) => game.submitted[id])) {
        this.explodeHotPotato(game, now);
        changed = true;
      }
      if (game.kind === 'speed_tap' && game.speedTap && now >= game.speedTap.endsAt && !game.playerIds.every((id) => game.submitted[id])) {
        this.finishSpeedTap(game, now);
        changed = true;
      }
      if (game.kind === 'card_higher_lower' && game.cardHigherLower && game.cardHigherLower.phase !== 'done') {
        if (this.tickCardHigherLower(game, now)) changed = true;
      }
      if (game.kind === 'cut_the_wire' && game.cutTheWire && !game.cutTheWire.exploding) {
        if (this.tickCutTheWire(game, now)) changed = true;
      }
      if (game.kind === 'hex_snipe' && game.hexSnipe && game.hexSnipe.phase !== 'reveal') {
        if (this.tickHexSnipe(game, now)) changed = true;
      }
      if (game.kind === 'wordle' && game.wordle && !game.wordle.revealed) {
        if (this.tickWordle(game, now)) changed = true;
      }
      if (game.kind === 'trivia' && now >= game.playStartsAt + game.durationMs && !game.playerIds.every((id) => game.submitted[id])) {
        this.finalizeMissingScores(game, now);
        this.maybeStartTriviaReveal(game, now);
        changed = true;
      }
      if (game.kind === 'pointless' && now >= game.playStartsAt + game.durationMs && !game.playerIds.every((id) => game.submitted[id])) {
        this.finalizeMissingScores(game, now);
        changed = true;
      }
      if (game.kind === 'rps' && game.rps) {
        const state = game.rps;
        if (!state.revealed && state.endsAt && now >= state.endsAt) {
          for (const id of game.playerIds) {
            if (!state.throws[id]) state.throws[id] = this.rng.pick(RPS_THROWS);
          }
          this.maybeRevealRps(game, now);
          changed = true;
        } else if (state.revealed && !state.winnerId && !state.draw && state.revealUntil && now >= state.revealUntil) {
          state.round += 1;
          state.revealed = false;
          state.throws = Object.fromEntries(game.playerIds.map((id) => [id, null]));
          state.endsAt = now + this.scaledMs(RPS_THROW_MS);
          state.revealUntil = null;
          changed = true;
        }
      }
    }
    return changed;
  }

  private contestLineupUntil(game: MiniGameSession): number {
    if (!this.presentationPacing || game.mode === 'solo') return game.startedAt;
    return game.startedAt + this.scaledMs(FIGHTER_LINEUP_MS);
  }

  private beginMiniGamePlay(game: MiniGameSession, now: number, force = false): void {
    if (game.playStarted) return;
    const allReady = game.playerIds.every((id) => game.ready[id] || this.playerById(id)?.isBot);
    if (!force && now < game.readyEndsAt && !allReady) return;
    const lineupUntil = this.contestLineupUntil(game);
    if (now < lineupUntil && !allReady) return;
    const startAt = allReady
      ? Math.max(now, game.startedAt)
      : Math.min(Math.max(now, game.startedAt, lineupUntil), game.readyEndsAt);
    game.playStarted = true;
    game.playStartsAt = startAt;
    if (game.ticTacToe) game.ticTacToe.turnEndsAt = startAt + this.turnMs();
    if (game.connectFour) game.connectFour.turnEndsAt = startAt + this.scaledMs(CONNECT_FOUR_TURN_MS);
    if (game.splitOrSteal) game.splitOrSteal.endsAt = startAt + this.scaledMs(SPLIT_OR_STEAL_MS);
    if (game.rps) game.rps.endsAt = startAt + this.scaledMs(RPS_THROW_MS);
    if (game.quickDraw) {
      game.quickDraw.goAt = startAt + this.scaledMs(game.quickDraw.delayMs);
      game.quickDraw.endsAt = game.quickDraw.goAt + this.scaledMs(QUICK_DRAW_SPRINT_MS);
    }
    if (game.hotPotato) {
      game.hotPotato.explodeAt = startAt + this.scaledMs(game.hotPotato.fuseMs);
      game.hotPotato.lastPassAt = startAt - this.scaledMs(HOT_POTATO_PASS_COOLDOWN_MS);
      game.hotPotato.passUnlockSent = true;
    }
    if (game.speedTap) game.speedTap.endsAt = startAt + this.scaledMs(SPEED_TAP_MS);
    if (game.cardHigherLower) {
      game.cardHigherLower.phase = 'answer';
      game.cardHigherLower.flipEndsAt = startAt + this.scaledMs(CARD_HL_FLIP_MS);
      game.cardHigherLower.revealUntil = null;
    }
    if (game.cutTheWire) {
      game.cutTheWire.turnEndsAt = startAt + this.scaledMs(CUT_THE_WIRE_TURN_MS);
    }
    if (game.hexSnipe) {
      game.hexSnipe.phase = 'hide';
      game.hexSnipe.hideStartedAt = startAt;
      game.hexSnipe.phaseEndsAt = startAt + this.scaledMs(HEX_SNIPE_HIDE_MS);
    }
    if (game.wordle) {
      game.wordle.endsAt = startAt + this.scaledMs(WORDLE_MS);
    }
    if (game.blindClock) {
      const anchored = this.createBlindClockState(game.playerIds, startAt, game.durationMs);
      game.blindClock.explainUntil = anchored.explainUntil;
      game.blindClock.goAt = anchored.goAt;
      game.blindClock.countdownStepMs = anchored.countdownStepMs;
    }
  }

  private advanceTapToStart(now: number): boolean {
    let changed = false;
    for (const game of this.miniGames) {
      if (game.playStarted) continue;
      if (now >= game.readyEndsAt || game.playerIds.every((id) => game.ready[id] || this.playerById(id)?.isBot)) {
        this.beginMiniGamePlay(game, Math.min(now, game.readyEndsAt), true);
        if (game.playStarted) changed = true;
      }
    }
    return changed;
  }

  private submitHotPotato(
    game: MiniGameSession,
    player: InternalPlayer,
    payload: { hotPotatoPass?: string },
    now: number,
  ): void {
    const state = game.hotPotato;
    if (!state || state.exploding) throw new Error('The bomb already exploded');
    if (now >= state.explodeAt) {
      this.explodeHotPotato(game, now);
      throw new Error('The bomb already exploded');
    }
    if (state.holderId !== player.id) throw new Error('You are not holding the bomb');
    if (!payload.hotPotatoPass || !game.playerIds.includes(payload.hotPotatoPass) || payload.hotPotatoPass === player.id) {
      throw new Error('Pass the bomb to another player');
    }
    if (!canPassHotPotato(now, state.lastPassAt, this.scaledMs(HOT_POTATO_PASS_COOLDOWN_MS))) return;
    state.lastPasserId = player.id;
    state.holderId = payload.hotPotatoPass;
    state.lastPassAt = now;
    state.passCount = (state.passCount ?? 0) + 1;
    state.passUnlockSent = false;
  }

  private explodeHotPotato(game: MiniGameSession, now: number): void {
    const state = game.hotPotato;
    if (!state || state.exploding) return;
    state.exploding = true;
    state.loserId = state.holderId;
    for (const id of game.playerIds) {
      const seated = this.playerById(id);
      if (!seated) continue;
      this.lockMiniGame(game, seated, id === state.loserId ? 0 : 1, now);
    }
  }

  private submitSpeedTap(
    game: MiniGameSession,
    player: InternalPlayer,
    payload: { speedTap?: boolean; speedTapDone?: boolean },
    now: number,
  ): void {
    const state = game.speedTap;
    if (!state) throw new Error('No tap race');
    if (payload.speedTap && now < state.endsAt) {
      state.taps[player.id] = (state.taps[player.id] ?? 0) + 1;
    }
    if (payload.speedTapDone || now >= state.endsAt) {
      this.lockMiniGame(game, player, speedTapScore(state.taps[player.id] ?? 0), now);
    }
  }

  private finishSpeedTap(game: MiniGameSession, now: number): void {
    const state = game.speedTap;
    if (!state) return;
    for (const id of game.playerIds) {
      if (game.submitted[id]) continue;
      const seated = this.playerById(id);
      if (seated) this.lockMiniGame(game, seated, speedTapScore(state.taps[id] ?? 0), now);
    }
  }

  private submitCardHigherLower(
    game: MiniGameSession,
    player: InternalPlayer,
    payload: { cardGuess?: 'higher' | 'lower' },
    now: number,
  ): void {
    const state = game.cardHigherLower;
    if (!state || state.phase === 'done') throw new Error('Higher or Lower is over');
    if (state.phase !== 'answer') throw new Error('Wait for the next card');
    if (state.flipEndsAt && now >= state.flipEndsAt) {
      this.revealCardHigherLower(game, now);
      throw new Error('Time is up');
    }
    if (state.guesses[player.id]) throw new Error('Already locked in');
    if (payload.cardGuess !== 'higher' && payload.cardGuess !== 'lower') throw new Error('Guess Higher or Lower');
    state.guesses[player.id] = payload.cardGuess;
    state.guessAt[player.id] = now;
    const started = (state.flipEndsAt ?? now) - this.scaledMs(CARD_HL_FLIP_MS);
    state.answerMs[player.id] = (state.answerMs[player.id] ?? 0) + Math.max(0, now - started);
    if (game.playerIds.every((id) => state.guesses[id])) this.revealCardHigherLower(game, now);
  }

  private tickCardHigherLower(game: MiniGameSession, now: number): boolean {
    const state = game.cardHigherLower;
    if (!state || state.phase === 'done') return false;
    if (state.phase === 'answer' && state.flipEndsAt && now >= state.flipEndsAt) {
      this.revealCardHigherLower(game, now);
      return true;
    }
    if (state.phase === 'reveal' && state.revealUntil && now >= state.revealUntil) {
      this.advanceCardHigherLower(game, now);
      return true;
    }
    return false;
  }

  private revealCardHigherLower(game: MiniGameSession, now: number): void {
    const state = game.cardHigherLower;
    if (!state || state.phase !== 'answer') return;
    const next = state.deck.shift();
    if (!next) {
      this.finishCardHigherLower(game, now);
      return;
    }
    state.lastCard = next;
    state.lastResults = {};
    for (const id of game.playerIds) {
      const guess = state.guesses[id];
      const result: CardFlipResult = guess ? compareGuess(state.face, next, guess) : 'miss';
      if (!guess) {
        state.answerMs[id] = (state.answerMs[id] ?? 0) + this.scaledMs(CARD_HL_FLIP_MS);
      }
      state.lastResults[id] = result;
      state.scores[id] = (state.scores[id] ?? 0) + cardFlipScore(result);
    }
    state.phase = 'reveal';
    state.flipEndsAt = null;
    state.revealUntil = now + this.scaledMs(CARD_HL_REVEAL_MS);
  }

  private advanceCardHigherLower(game: MiniGameSession, now: number): void {
    const state = game.cardHigherLower;
    if (!state || state.phase !== 'reveal') return;
    if (state.lastCard) state.face = state.lastCard;
    state.flipIndex += 1;
    state.guesses = {};
    state.guessAt = {};
    state.botGuessAt = {};
    state.lastResults = {};
    if (state.flipIndex >= state.flipCount) {
      this.finishCardHigherLower(game, now);
      return;
    }
    state.phase = 'answer';
    state.revealUntil = null;
    state.flipEndsAt = now + this.scaledMs(CARD_HL_FLIP_MS);
  }

  private finishCardHigherLower(game: MiniGameSession, now: number): void {
    const state = game.cardHigherLower;
    if (!state) return;
    state.phase = 'done';
    state.flipEndsAt = null;
    state.revealUntil = null;
    for (const id of game.playerIds) {
      const seated = this.playerById(id);
      if (!seated) continue;
      this.lockMiniGame(game, seated, cardHigherLowerResultScore(state.scores[id] ?? 0, state.answerMs[id] ?? CARD_HL_DURATION_MS), now);
    }
  }

  private submitCutTheWire(
    game: MiniGameSession,
    player: InternalPlayer,
    payload: { cutWireIndex?: number },
    now: number,
  ): void {
    const state = game.cutTheWire;
    if (!state || state.exploding) throw new Error('The bomb already exploded');
    const turnId = currentCutTheWirePlayer(state.turnOrder, state.turnIndex);
    if (turnId !== player.id) throw new Error('Not your turn');
    if (typeof payload.cutWireIndex !== 'number' || !Number.isInteger(payload.cutWireIndex)) {
      throw new Error('Pick a wire');
    }
    this.applyCutTheWire(game, player.id, payload.cutWireIndex, now);
  }

  private tickCutTheWire(game: MiniGameSession, now: number): boolean {
    const state = game.cutTheWire;
    if (!state || state.exploding || !state.turnEndsAt || now < state.turnEndsAt) return false;
    const turnId = currentCutTheWirePlayer(state.turnOrder, state.turnIndex);
    const cut = state.wires.map((wire) => wire.cut);
    const index = pickRandomRemainingWire(cut, this.rng);
    if (!turnId || index == null) return false;
    this.applyCutTheWire(game, turnId, index, now);
    return true;
  }

  private applyCutTheWire(game: MiniGameSession, playerId: string, index: number, now: number): void {
    const state = game.cutTheWire;
    if (!state || state.exploding) return;
    const wire = state.wires[index];
    if (!wire || wire.cut) throw new Error('That wire is already cut');
    wire.cut = true;
    state.lastCutIndex = index;
    state.lastCutById = playerId;
    if (index === state.liveIndex) {
      wire.live = true;
      this.explodeCutTheWire(game, playerId, now);
      return;
    }
    state.turnIndex += 1;
    state.turnEndsAt = now + this.scaledMs(CUT_THE_WIRE_TURN_MS);
  }

  private explodeCutTheWire(game: MiniGameSession, loserId: string, now: number): void {
    const state = game.cutTheWire;
    if (!state || state.exploding) return;
    state.exploding = true;
    state.loserId = loserId;
    state.turnEndsAt = null;
    state.revealUntil = now + this.scaledMs(CUT_THE_WIRE_REVEAL_MS);
    for (const wire of state.wires) {
      if (wire.index === state.liveIndex) wire.live = true;
    }
    for (const id of game.playerIds) {
      const seated = this.playerById(id);
      if (!seated) continue;
      this.lockMiniGame(game, seated, id === loserId ? 0 : 1, now);
    }
  }

  private submitHexSnipe(
    game: MiniGameSession,
    player: InternalPlayer,
    payload: { hexSnipeHide?: number[]; hexSnipeFire?: number[] },
    now: number,
  ): void {
    const state = game.hexSnipe;
    if (!state || state.phase === 'reveal') throw new Error('Hex Snipe is over');
    if (state.phase === 'hide') {
      if (state.hideLocked[player.id]) return;
      const cells = uniqueHexSnipeCells(payload.hexSnipeHide, HEX_SNIPE_TOKEN_COUNT);
      if (!cells) throw new Error('Hide 2 different hexes');
      state.hides[player.id] = cells;
      state.hideLocked[player.id] = true;
      state.hideLockedAt[player.id] = now;
      this.maybeAdvanceHexSnipe(game, now);
      return;
    }
    if (state.fireLocked[player.id]) return;
    const shots = uniqueHexSnipeCells(payload.hexSnipeFire, HEX_SNIPE_SHOT_COUNT);
    if (!shots) throw new Error('Fire 3 different hexes');
    state.shots[player.id] = shots;
    state.fireLocked[player.id] = true;
    state.fireLockedAt[player.id] = now;
    this.maybeAdvanceHexSnipe(game, now);
  }

  private tickHexSnipe(game: MiniGameSession, now: number): boolean {
    const state = game.hexSnipe;
    if (!state || state.phase === 'reveal' || !state.phaseEndsAt || now < state.phaseEndsAt) return false;
    this.autoFillHexSnipe(game, now);
    this.maybeAdvanceHexSnipe(game, now);
    return true;
  }

  private autoFillHexSnipe(game: MiniGameSession, now: number): void {
    const state = game.hexSnipe;
    if (!state) return;
    if (state.phase === 'hide') {
      for (const id of game.playerIds) {
        if (state.hideLocked[id]) continue;
        state.hides[id] = fillHexSnipeCells(state.hides[id] ?? [], HEX_SNIPE_TOKEN_COUNT, this.rng);
        state.hideLocked[id] = true;
        state.hideLockedAt[id] = now;
      }
    }
    if (state.phase === 'fire') {
      for (const id of game.playerIds) {
        if (state.fireLocked[id]) continue;
        state.shots[id] = fillHexSnipeCells(state.shots[id] ?? [], HEX_SNIPE_SHOT_COUNT, this.rng);
        state.fireLocked[id] = true;
        state.fireLockedAt[id] = now;
      }
    }
  }

  private maybeAdvanceHexSnipe(game: MiniGameSession, now: number): void {
    const state = game.hexSnipe;
    if (!state || state.phase === 'reveal') return;
    if (state.phase === 'hide' && game.playerIds.every((id) => state.hideLocked[id])) {
      state.phase = 'fire';
      state.fireStartedAt = now;
      state.phaseEndsAt = now + this.scaledMs(HEX_SNIPE_FIRE_MS);
      return;
    }
    if (state.phase === 'fire' && game.playerIds.every((id) => state.fireLocked[id])) {
      this.revealHexSnipe(game, now);
    }
  }

  private revealHexSnipe(game: MiniGameSession, now: number): void {
    const state = game.hexSnipe;
    if (!state || state.phase === 'reveal') return;
    const [aId, bId] = game.playerIds;
    if (!aId || !bId) return;
    state.phase = 'reveal';
    state.phaseEndsAt = null;
    state.hits[aId] = hexSnipeHits(state.shots[aId] ?? [], state.hides[bId] ?? []);
    state.hits[bId] = hexSnipeHits(state.shots[bId] ?? [], state.hides[aId] ?? []);
    const lockMs: [number, number] = [
      Math.max(0, (state.hideLockedAt[aId] ?? now) - state.hideStartedAt) + Math.max(0, (state.fireLockedAt[aId] ?? now) - (state.fireStartedAt ?? now)),
      Math.max(0, (state.hideLockedAt[bId] ?? now) - state.hideStartedAt) + Math.max(0, (state.fireLockedAt[bId] ?? now) - (state.fireStartedAt ?? now)),
    ];
    const outcome = resolveHexSnipeWinner([state.hits[aId] ?? 0, state.hits[bId] ?? 0], lockMs);
    state.draw = outcome.draw;
    state.winnerId = outcome.winnerIndex === null ? null : game.playerIds[outcome.winnerIndex] ?? null;
    state.revealUntil = now + this.scaledMs(HEX_SNIPE_REVEAL_MS);
    for (const id of game.playerIds) {
      const score = state.draw ? 0 : state.winnerId === id ? 1 : -1;
      const seated = this.playerById(id);
      if (seated) this.lockMiniGame(game, seated, score, now);
    }
  }

  private submitWordle(
    game: MiniGameSession,
    player: InternalPlayer,
    payload: { wordleGuess?: string },
    now: number,
  ): void {
    const state = game.wordle;
    if (!state || state.revealed) throw new Error(`${GAME_TITLES.wordle} is over`);
    if (state.solved[player.id]) return;
    const guesses = state.guesses[player.id] ?? [];
    if (guesses.length >= WORDLE_MAX_GUESSES) throw new Error('No guesses left');
    const record = applyWordleGuess(state.secret, payload.wordleGuess, now);
    if (!record) throw new Error('Enter a 4-letter word');
    guesses.push(record);
    state.guesses[player.id] = guesses;
    if (wordleSolved(guesses)) {
      state.solved[player.id] = true;
      state.solvedAt[player.id] = now;
    }
    this.maybeFinishWordle(game, now);
  }

  private tickWordle(game: MiniGameSession, now: number): boolean {
    const state = game.wordle;
    if (!state || state.revealed) return false;
    if (state.endsAt && now >= state.endsAt) {
      this.finishWordle(game, now);
      return true;
    }
    return false;
  }

  private maybeFinishWordle(game: MiniGameSession, now: number): void {
    const state = game.wordle;
    if (!state || state.revealed) return;
    const solvedIds = game.playerIds.filter((id) => state.solved[id]);
    const allDone = game.playerIds.every((id) => state.solved[id] || (state.guesses[id]?.length ?? 0) >= WORDLE_MAX_GUESSES);
    if (allDone) {
      this.finishWordle(game, now);
      return;
    }
    if (game.mode === '1v1' && solvedIds.length >= 1) {
      this.finishWordle(game, now);
      return;
    }
    if ((game.mode === 'brawl' || game.mode === 'ffa') && solvedIds.length >= Math.max(1, game.playerIds.length - 1)) {
      this.finishWordle(game, now);
    }
  }

  private finishWordle(game: MiniGameSession, now: number): void {
    const state = game.wordle;
    if (!state || state.revealed) return;
    state.revealed = true;
    state.endsAt = null;
    state.revealUntil = now + this.scaledMs(WORDLE_REVEAL_MS);
    if (this.phaseEndsAt !== null) this.phaseEndsAt = Math.max(this.phaseEndsAt, state.revealUntil);
    const ranked = [...game.playerIds].sort((a, b) => compareWordleProgress(
      { solved: Boolean(state.solved[a]), guesses: state.guesses[a] ?? [] },
      { solved: Boolean(state.solved[b]), guesses: state.guesses[b] ?? [] },
    ));
    if (game.mode === '1v1') {
      const [aId, bId] = game.playerIds;
      if (aId && bId) {
        const cmp = compareWordleProgress(
          { solved: Boolean(state.solved[aId]), guesses: state.guesses[aId] ?? [] },
          { solved: Boolean(state.solved[bId]), guesses: state.guesses[bId] ?? [] },
        );
        state.draw = cmp === 0;
        state.winnerId = cmp === 0 ? null : cmp < 0 ? aId : bId;
        state.loserId = state.draw ? null : state.winnerId === aId ? bId : aId;
      }
    } else {
      const unsolved = ranked.filter((id) => !state.solved[id]);
      if (unsolved.length === 0) {
        state.draw = true;
        state.loserId = null;
      } else if (unsolved.length === 1) {
        state.loserId = unsolved[0]!;
        state.draw = false;
      } else {
        const last = unsolved[unsolved.length - 1]!;
        const tied = unsolved.filter((id) => compareWordleProgress(
          { solved: false, guesses: state.guesses[id] ?? [] },
          { solved: false, guesses: state.guesses[last] ?? [] },
        ) === 0);
        state.loserId = tied.length === 1 ? last : null;
        state.draw = false;
      }
    }
    for (const id of game.playerIds) {
      const seated = this.playerById(id);
      if (!seated) continue;
      const score = game.mode === '1v1'
        ? (state.draw ? 0 : state.winnerId === id ? 1 : -1)
        : (state.loserId === id ? 0 : 1);
      this.lockMiniGame(game, seated, score, now);
    }
  }

  private expireDuelChallenges(now: number): boolean {
    let changed = false;
    for (const duel of this.pendingDuels) {
      if (duel.status !== 'pending' || now < duel.expiresAt) continue;
      duel.status = 'declined';
      const challenger = this.playerById(duel.fromId);
      const target = this.playerById(duel.toId);
      if (challenger) {
        challenger.duelTargetId = null;
        challenger.duelSkipped = true;
      }
      if (target) target.duelResponded = true;
      changed = true;
    }
    if (changed) this.maybeAdvance(now);
    return changed;
  }

  private incomingDuel(playerId: string): PendingDuel | undefined {
    return this.pendingDuels.find((duel) => duel.toId === playerId && duel.status === 'pending');
  }

  private outgoingDuel(playerId: string): PendingDuel | undefined {
    return this.pendingDuels.find((duel) => duel.fromId === playerId && duel.status === 'pending');
  }

  private acceptedDuelFor(playerId: string): PendingDuel | undefined {
    return this.pendingDuels.find((duel) => duel.status === 'accepted' && (duel.fromId === playerId || duel.toId === playerId));
  }

  private duelRequestTargets(player: InternalPlayer): InternalPlayer[] {
    return this.living().filter((other) => {
      if (other.id === player.id) return false;
      if (other.q === player.q && other.r === player.r) return false;
      if (!this.isSolo(other)) return false;
      if (this.acceptedDuelFor(other.id) || this.incomingDuel(other.id)) return false;
      if (other.duelTargetId) return false;
      if (this.cloakAvoidsFights() && this.isCloaked(other)) return false;
      return true;
    });
  }

  private playerAnswerReceived(player: InternalPlayer): boolean {
    if (!player.miniGameSubmitted) return false;
    const game = this.miniGames.find((item) => item.playerIds.includes(player.id));
    if (!game) return true;
    if (game.noShows?.includes(player.id)) return false;
    if (game.kind === 'rps' && game.rps && !game.rps.lastThrows[player.id] && !game.rps.throws[player.id]) return false;
    if (game.kind === 'quick_draw' && game.quickDraw && (game.quickDraw.taps[player.id] ?? 0) === 0 && (game.quickDraw.penalties[player.id] ?? 0) === 0) return false;
    if (game.kind === 'split_or_steal' && game.splitOrSteal && !game.splitOrSteal.choices[player.id]) return false;
    return Boolean(game.submitted[player.id] || game.results[player.id] !== undefined);
  }

  private lockMiniGame(game: MiniGameSession, player: InternalPlayer, score: number, now: number): void {
    game.results[player.id] = score;
    game.submitted[player.id] = true;
    game.submittedAt[player.id] = now;
    player.miniGameSubmitted = true;
    player.miniGameScore = score;
  }

  private submitMemoryTap(
    game: MiniGameSession,
    player: InternalPlayer,
    payload: { memoryTap?: number; elapsedMs?: number },
    now: number,
  ): void {
    const tap = payload.memoryTap;
    if (typeof tap !== 'number' || !Number.isInteger(tap) || tap < 0 || tap >= MEMORY_TILE_COUNT) {
      throw new Error('Invalid memory tap');
    }
    const taps = game.memoryTaps[player.id] ?? [];
    taps.push(tap);
    game.memoryTaps[player.id] = taps;
    const elapsed = clamp(roundMs(payload.elapsedMs ?? MEMORY_DURATION_MS), 0, MEMORY_DURATION_MS + 4000);
    game.memoryElapsed[player.id] = elapsed;
    const sequence = game.memorySequences[player.id] ?? game.memorySequence;
    const correct = memoryPrefixScore(taps, sequence);
    game.memoryCorrect[player.id] = correct;
    const failed = taps[taps.length - 1] !== sequence[taps.length - 1];
    if (!failed && taps.length < sequence.length) return;
    this.setMemoryFeedback(game, player.id, tap, sequence[taps.length - 1] ?? tap, !failed, !failed && taps.length >= sequence.length);
    this.lockMiniGame(game, player, correct * 1_000_000 - elapsed, now);
  }

  private submitMathAnswer(
    game: MiniGameSession,
    player: InternalPlayer,
    payload: { mathIndex?: number; elapsedMs?: number },
    now: number,
  ): void {
    const progress = game.mathProgress[player.id] ?? 0;
    const view = game.mathViews[player.id]?.[progress];
    if (!view) throw new Error('No math question');
    if (typeof payload.mathIndex !== 'number' || payload.mathIndex < 0 || payload.mathIndex >= view.options.length) {
      throw new Error('Invalid math answer');
    }
    const elapsed = clamp(roundMs(payload.elapsedMs ?? MATH_MS), 0, MATH_EDGE_MS + 4_000);
    game.mathElapsed[player.id] = (game.mathElapsed[player.id] ?? 0) + elapsed;
    const correct = payload.mathIndex === view.answer;
    if (correct) {
      game.mathCorrect[player.id] = (game.mathCorrect[player.id] ?? 0) + 1;
    }
    this.setChoiceFeedback(game, player.id, {
      correct,
      prompt: view.prompt,
      options: view.options,
      pickedIndex: payload.mathIndex,
      correctIndex: view.answer,
    });
    game.mathProgress[player.id] = progress + 1;
    if ((game.mathProgress[player.id] ?? 0) < game.mathQuestions.length) return;
    const totalCorrect = game.mathCorrect[player.id] ?? 0;
    this.lockMiniGame(game, player, totalCorrect * 1_000_000 - (game.mathElapsed[player.id] ?? 0), now);
  }

  private submitHigherLowerAnswer(
    game: MiniGameSession,
    player: InternalPlayer,
    payload: { higherLowerPick?: 'left' | 'right'; elapsedMs?: number },
    now: number,
  ): void {
    const progress = game.higherLowerProgress[player.id] ?? 0;
    const question = game.higherLowerQuestions[progress];
    if (!question) throw new Error('No comparison question');
    if (payload.higherLowerPick !== 'left' && payload.higherLowerPick !== 'right') {
      throw new Error('Invalid comparison answer');
    }
    const elapsed = clamp(roundMs(payload.elapsedMs ?? HIGHER_LOWER_MS), 0, HIGHER_LOWER_MS + 6_000);
    game.higherLowerElapsed[player.id] = (game.higherLowerElapsed[player.id] ?? 0) + elapsed;
    const pickedIndex = payload.higherLowerPick === 'left' ? 0 : 1;
    const correctIndex = question.answer === 'left' ? 0 : 1;
    const correct = payload.higherLowerPick === question.answer;
    if (correct) {
      game.higherLowerCorrect[player.id] = (game.higherLowerCorrect[player.id] ?? 0) + 1;
    }
    this.setChoiceFeedback(game, player.id, {
      correct,
      prompt: question.prompt,
      options: [question.left, question.right],
      pickedIndex,
      correctIndex,
    });
    game.higherLowerProgress[player.id] = progress + 1;
    if ((game.higherLowerProgress[player.id] ?? 0) < game.higherLowerQuestions.length) return;
    const totalCorrect = game.higherLowerCorrect[player.id] ?? 0;
    this.lockMiniGame(game, player, totalCorrect * 1_000_000 - (game.higherLowerElapsed[player.id] ?? 0), now);
  }

  tick(now = Date.now(), skipPresentation = false): boolean {
    if (this.paused) return false;
    now = this.liveNow(now);
    let changed = false;
    if (this.damageFeed.length > 48) this.damageFeed = this.damageFeed.slice(-48);
    if (this.phase === 'ENCOUNTER_DECISION') {
      if (this.expireDuelChallenges(now)) changed = true;
    }
    if (this.resolveDisconnectedInputs(now)) changed = true;
    if (this.phase === 'MINIGAMES_AND_BOXES') {
      if (this.advanceTapToStart(now)) changed = true;
      if (this.advanceTicTacToeTimeouts(now)) changed = true;
      if (this.advanceNewGameTimeouts(now)) changed = true;
      if (this.unlockHotPotatoPasses(now)) changed = true;
    }
    if (this.phase === 'LOBBY' && this.phaseEndsAt && now >= this.phaseEndsAt) {
      if (!this.lobbyCountdownExpired) {
        this.expireLobbyCountdown(now);
        return true;
      }
      if (this.tryStartLobby(now)) return true;
    }
    if (this.phaseEndsAt && now >= this.phaseEndsAt && this.phase !== 'LOBBY' && this.phase !== 'GAME_OVER') {
      this.applyTimeoutDefaults();
      if (this.phase === 'MINIGAMES_AND_BOXES' && this.presentationPacing && !skipPresentation) {
        for (const game of this.miniGames) this.finalizeMissingScores(game, now);
        const holdUntil = this.presentationEndsAt();
        if (now < holdUntil) {
          this.phaseEndsAt = holdUntil;
          return true;
        }
      }
      this.advancePhase(now);
      return true;
    }
    if (this.actBots(now)) changed = true;
    if (this.resolveBotTrades(now)) changed = true;
    if (this.pruneTradeOffers()) changed = true;
    const before = this.phase;
    const countdownBefore = this.allReadyCountdown;
    const endsBefore = this.phaseEndsAt;
    this.maybeAdvance(now);
    if (this.phase === 'GAME_OVER' && this.pruneTradeOffers()) changed = true;
    return changed || this.phase !== before || this.allReadyCountdown !== countdownBefore || this.phaseEndsAt !== endsBefore;
  }

  actBots(now = Date.now()): boolean {
    let acted = false;
    for (const bot of this.players.filter((p) => p.isBot && p.isAlive)) {
      try {
        const botReadyDelay = (this.phaseStartedAt ?? now) + 1000;
        // Lobby start is host-driven (or the lobby countdown). Auto-readying bots here
        // made an all-bot or mixed lobby look fully ready and launched the match.
        if ((this.phase === 'ROLE_REVEAL' || this.phase === 'NEXT_ROUND_READY') && !bot.ready && now >= botReadyDelay) {
          this.markReady(bot.id, now);
          acted = true;
        } else if (this.phase === 'MOVEMENT' && !bot.pendingMove) {
          if (bot.shields <= 0 && canAfford(bot.resources, CRAFT_COSTS.shield) && this.rng.next() < 0.45) this.craft(bot.id, 'shield');
          else if (canAfford(bot.resources, CRAFT_COSTS.extraLife) && bot.lives < MAX_LIVES && this.rng.next() < 0.5) {
            this.craft(bot.id, 'medkit');
          } else if (canAfford(bot.resources, CRAFT_COSTS.doubleMove) && this.rng.next() < 0.35) {
            this.usePower(bot.id, 'doubleMove');
          }
          const legal = legalMovesFor({ q: bot.q, r: bot.r }, this.map, bot.doubleMoveArmed ? 2 : 1);
          if (this.canRecruit(bot) && this.rng.next() < 0.75) {
            const recruits = this.recruitTargets(bot);
            if (recruits.length) this.recruit(bot.id, this.rng.pick(recruits).id, now);
          }
          const dest = this.chooseBotMove(bot, legal);
          this.submitMove(bot.id, dest, now);
          acted = true;
        } else if (this.phase === 'ENCOUNTER_DECISION') {
          const incoming = this.incomingDuel(bot.id);
          if (incoming && !bot.duelResponded) {
            this.respondDuel(bot.id, this.rng.next() < 0.55, now);
            acted = true;
          } else if (this.isSolo(bot) && !bot.duelSkipped && !bot.duelTargetId && !this.incomingDuel(bot.id)) {
            const targets = this.duelRequestTargets(bot);
            if (targets.length > 0 && this.rng.next() < 0.4) this.requestDuel(bot.id, this.rng.pick(targets).id, now);
            else this.skipDuelRequest(bot.id, now);
            acted = true;
          }
          if (bot.role === 'MURDERER' && !bot.poisonDecided) {
            const targets = this.eligiblePoisonTargets(bot);
            if (targets.length && this.round >= bot.poisonCooldownUntilRound && this.rng.next() < 0.6) {
              this.submitPoison(bot.id, this.rng.pick(targets).id, now);
            } else {
              this.skipPoison(bot.id, now);
            }
            acted = true;
          }
        } else if (this.phase === 'MINIGAMES_AND_BOXES' && !bot.miniGameSubmitted) {
          const game = this.miniGames.find((g) => g.playerIds.includes(bot.id));
          if (game && !game.ready[bot.id]) {
            this.tapToStart(bot.id, game.id, now);
            acted = true;
          } else if (game && now < game.playStartsAt) {
            // wait for the shared start
          } else if (game?.kind === 'tic_tac_toe') {
            if (game.ticTacToe?.turnPlayerId === bot.id) {
              this.submitBotMinigame(bot, game, now);
              acted = true;
            }
          } else if (game?.kind === 'connect_four') {
            if (game.connectFour?.turnPlayerId === bot.id) {
              this.submitBotMinigame(bot, game, now);
              acted = true;
            }
          } else if (game?.kind === 'rps') {
            if (game.rps && !game.rps.revealed && !game.rps.throws[bot.id]) {
              this.submitBotMinigame(bot, game, now);
              acted = true;
            }
          } else if (game?.kind === 'quick_draw' || game?.kind === 'hex_tap' || game?.kind === 'hot_potato' || game?.kind === 'speed_tap' || game?.kind === 'card_higher_lower' || game?.kind === 'cut_the_wire' || game?.kind === 'hex_snipe' || game?.kind === 'wordle') {
            if (!game.ready[bot.id]) {
              this.tapToStart(bot.id, game.id, now);
              acted = true;
            } else if (now >= game.playStartsAt) {
              const before = this.botMiniGameMarker(game, bot.id);
              this.submitBotMinigame(bot, game, now);
              if (this.botMiniGameMarker(game, bot.id) !== before) acted = true;
            }
          } else if (game?.kind === 'blind') {
            const goAt = game.blindClock?.goAt ?? game.playStartsAt;
            const stopMs = game.blindClock?.botStopMs[bot.id] ?? BLIND_TARGET_MS;
            if (now >= goAt + stopMs) {
              this.submitBotMinigame(bot, game, now);
              acted = true;
            }
          } else if (game?.kind === 'guess_nearest') {
            const readyAt = game.guessNearestBotAt[bot.id] ?? (game.playStartsAt + 2800);
            if (now >= readyAt) {
              this.submitBotMinigame(bot, game, now);
              acted = true;
            }
          } else if (game?.kind === 'pointless') {
            const readyAt = game.pointless?.botAt[bot.id] ?? (game.playStartsAt + 3200);
            if (now >= readyAt) {
              this.submitBotMinigame(bot, game, now);
              acted = true;
            }
          } else if (game) {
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

  private botMiniGameMarker(game: MiniGameSession, botId: string): string {
    if (game.kind === 'cut_the_wire' && game.cutTheWire) {
      return `${game.cutTheWire.turnIndex}:${game.cutTheWire.exploding}:${game.cutTheWire.wires.filter((wire) => wire.cut).length}`;
    }
    if (game.kind === 'hex_snipe' && game.hexSnipe) {
      return `${game.hexSnipe.phase}:${game.hexSnipe.hideLocked[botId]}:${game.hexSnipe.fireLocked[botId]}`;
    }
    if (game.kind === 'wordle' && game.wordle) {
      return `${game.wordle.revealed}:${game.wordle.guesses[botId]?.length ?? 0}:${game.wordle.solved[botId]}`;
    }
    return `${game.submitted[botId]}:${game.results[botId] ?? ''}:${game.ready[botId]}`;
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
    if (game.kind === 'guess_nearest' && game.guessNearest) {
      const guess = botGuessNearest(this.rng, game.guessNearest);
      this.submitMinigame(bot.id, { gameId: game.id, guessNearestGuess: guess, elapsedMs: Math.max(0, now - game.playStartsAt) }, now);
      return;
    }
    if (game.kind === 'pointless' && game.pointless) {
      const answer = botPointlessAnswer(this.rng, game.pointless.category);
      this.submitMinigame(bot.id, { gameId: game.id, pointlessAnswer: answer }, now);
      return;
    }
    if (game.kind === 'memory') {
      const taps = game.memoryTaps[bot.id] ?? [];
      const sequence = game.memorySequences[bot.id] ?? game.memorySequence;
      const expected = sequence[taps.length];
      if (expected === undefined) return;
      const watchMs = memoryWatchMs(sequence.length);
      const tapAt = game.playStartsAt + watchMs + 550 + taps.length * 480;
      if (now < tapAt) return;
      const correct = this.rng.next() < 0.78;
      const memoryTap = correct ? expected : (expected + 1) % MEMORY_TILE_COUNT;
      this.submitMinigame(bot.id, { gameId: game.id, memoryTap, elapsedMs: Math.max(0, now - game.playStartsAt) }, now);
      return;
    }
    if (game.kind === 'math') {
      const progress = game.mathProgress[bot.id] ?? 0;
      const view = game.mathViews[bot.id]?.[progress];
      if (!view) return;
      const correct = this.rng.next() < 0.7;
      const mathIndex = correct ? view.answer : (view.answer + 1) % view.options.length;
      this.submitMinigame(bot.id, { gameId: game.id, mathIndex, elapsedMs: 700 + this.rng.int(1800) }, now);
      return;
    }
    if (game.kind === 'higher_lower') {
      const progress = game.higherLowerProgress[bot.id] ?? 0;
      const question = game.higherLowerQuestions[progress];
      if (!question) return;
      const correct = this.rng.next() < 0.72;
      const higherLowerPick = correct ? question.answer : question.answer === 'left' ? 'right' : 'left';
      this.submitMinigame(bot.id, { gameId: game.id, higherLowerPick, elapsedMs: 600 + this.rng.int(1600) }, now);
      return;
    }
    if (game.kind === 'tic_tac_toe' && game.ticTacToe?.turnPlayerId === bot.id) {
      const mark = game.ticTacToe.marks[bot.id]!;
      const tttIndex = chooseTicTacToeMove(game.ticTacToe.board, mark, this.rng);
      this.submitMinigame(bot.id, { gameId: game.id, tttIndex }, now);
      return;
    }
    if (game.kind === 'split_or_steal') {
      this.submitMinigame(bot.id, { gameId: game.id, splitChoice: this.rng.next() < 0.55 ? 'split' : 'steal' }, now);
      return;
    }
    if (game.kind === 'connect_four' && game.connectFour?.turnPlayerId === bot.id) {
      const disc = game.connectFour.discs[bot.id]!;
      const connectFourCol = chooseConnectFourMove(game.connectFour.board, disc, this.rng);
      this.submitMinigame(bot.id, { gameId: game.id, connectFourCol }, now);
      return;
    }
    if (game.kind === 'rps') {
      this.submitMinigame(bot.id, { gameId: game.id, rpsThrow: this.rng.pick(RPS_THROWS), rpsRound: game.rps?.round }, now);
      return;
    }
    if (game.kind === 'hex_tap' && game.hexTap) {
      const elapsed = Math.max(0, now - game.playStartsAt);
      const reactionMs = hexTapBotReactionMs(elapsed);
      const open = game.hexTap.schedule.find((beat) => elapsed >= beat.startMs + reactionMs && elapsed <= beat.endMs && !(game.hexTap!.tapped[bot.id] ?? []).includes(beat.id));
      if (open && (open.kind === 'gold' || this.rng.next() < 0.15)) {
        this.submitMinigame(bot.id, { gameId: game.id, hexTap: open.hex, elapsedMs: elapsed }, now);
      }
      if (elapsed >= HEX_TAP_MS - 200) {
        this.submitMinigame(bot.id, { gameId: game.id, hexTapDone: true }, now);
      }
      return;
    }
    if (game.kind === 'quick_draw' && game.quickDraw) {
      const state = game.quickDraw;
      if (state.finished || now >= state.endsAt) {
        this.submitMinigame(bot.id, { gameId: game.id, quickDrawDone: true }, now);
        return;
      }
      if (now < state.goAt) {
        if ((state.penalties[bot.id] ?? 0) === 0 && this.rng.next() < 0.08) {
          this.submitMinigame(bot.id, { gameId: game.id, quickDrawTap: true, falseStart: true }, now);
        }
        return;
      }
      const unlockAt = quickDrawUnlockAt(state.goAt, state.penalties[bot.id] ?? 0, this.scaledMs(QUICK_DRAW_PENALTY_MS));
      if (now < unlockAt) return;
      if (this.rng.next() < 0.74) {
        this.submitMinigame(bot.id, { gameId: game.id, quickDrawTap: true }, now);
      }
      return;
    }
    if (game.kind === 'hot_potato' && game.hotPotato) {
      if (game.hotPotato.holderId !== bot.id || game.hotPotato.exploding) return;
      const others = game.playerIds.filter((id) => id !== bot.id);
      if (others.length === 0) return;
      this.submitMinigame(bot.id, { gameId: game.id, hotPotatoPass: this.rng.pick(others) }, now);
      return;
    }
    if (game.kind === 'speed_tap' && game.speedTap) {
      if (now < game.speedTap.endsAt) {
        this.submitMinigame(bot.id, { gameId: game.id, speedTap: true }, now);
        return;
      }
      this.submitMinigame(bot.id, { gameId: game.id, speedTapDone: true }, now);
      return;
    }
    if (game.kind === 'card_higher_lower' && game.cardHigherLower) {
      const state = game.cardHigherLower;
      if (state.phase !== 'answer' || state.guesses[bot.id]) return;
      const started = (state.flipEndsAt ?? now) - this.scaledMs(CARD_HL_FLIP_MS);
      const due = state.botGuessAt[bot.id] ?? (started + botCardDelayMs(this.rng));
      state.botGuessAt[bot.id] = due;
      if (now < due) return;
      this.submitMinigame(bot.id, { gameId: game.id, cardGuess: botCardGuess(this.rng, state.face) }, now);
      return;
    }
    if (game.kind === 'cut_the_wire' && game.cutTheWire) {
      const state = game.cutTheWire;
      if (state.exploding) return;
      if (currentCutTheWirePlayer(state.turnOrder, state.turnIndex) !== bot.id) return;
      const started = (state.turnEndsAt ?? now) - this.scaledMs(CUT_THE_WIRE_TURN_MS);
      if (now < started + 700 + this.rng.int(1800)) return;
      const index = pickRandomRemainingWire(state.wires.map((wire) => wire.cut), this.rng);
      if (index == null) return;
      this.submitMinigame(bot.id, { gameId: game.id, cutWireIndex: index }, now);
      return;
    }
    if (game.kind === 'hex_snipe' && game.hexSnipe) {
      const state = game.hexSnipe;
      if (state.phase === 'hide' && !state.hideLocked[bot.id]) {
        if (now < state.hideStartedAt + 900 + this.rng.int(2400)) return;
        this.submitMinigame(bot.id, { gameId: game.id, hexSnipeHide: fillHexSnipeCells([], HEX_SNIPE_TOKEN_COUNT, this.rng) }, now);
        return;
      }
      if (state.phase === 'fire' && !state.fireLocked[bot.id]) {
        if (now < (state.fireStartedAt ?? now) + 800 + this.rng.int(2200)) return;
        this.submitMinigame(bot.id, { gameId: game.id, hexSnipeFire: fillHexSnipeCells([], HEX_SNIPE_SHOT_COUNT, this.rng) }, now);
      }
      return;
    }
    if (game.kind === 'wordle' && game.wordle) {
      const state = game.wordle;
      if (state.revealed || state.solved[bot.id]) return;
      const guesses = state.guesses[bot.id] ?? [];
      if (guesses.length >= WORDLE_MAX_GUESSES) return;
      const due = state.botGuessAt[bot.id] ?? (game.playStartsAt + 1800 + this.rng.int(4200));
      state.botGuessAt[bot.id] = due;
      if (now < due) return;
      const wordleGuess = pickBotWordleGuess(this.rng, guesses.map((guess) => guess.word));
      this.submitMinigame(bot.id, { gameId: game.id, wordleGuess }, now);
      state.botGuessAt[bot.id] = now + 2200 + this.rng.int(2800);
      return;
    }
    if (game.kind === 'blind') {
      const elapsedMs = game.blindClock?.botStopMs[bot.id] ?? 6400 + this.rng.int(1200);
      this.submitMinigame(bot.id, { gameId: game.id, elapsedMs }, now);
      return;
    }
    const falseStart = this.rng.next() < 0.08;
    this.submitMinigame(bot.id, { gameId: game.id, falseStart, reactionMs: 180 + this.rng.int(280) }, now);
  }

  expirePhase(now = Date.now()): void {
    if (this.paused) this.resume(now);
    if (this.phase === 'GAME_OVER') return;
    if (this.phase === 'LOBBY') {
      this.expireLobbyCountdown(now);
      return;
    }
    this.phaseEndsAt = now;
    this.tick(now, true);
  }

  setJoinUrlOverride(url: string | null): void {
    this.joinUrlOverride = url && url.trim() ? url.trim().replace(/\/$/, '') : null;
  }

  toPublicState(now = Date.now(), viewerId: string | null = null): PublicRoomState {
    now = this.liveNow(now);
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
      players: this.players.map((p) => {
        const hidden = this.isCloaked(p) && p.id !== viewerId;
        return {
          id: p.id,
          name: p.name,
          avatar: toPublicAvatar(this.roomCode, p.id, p.avatar),
          lives: p.lives,
          shields: p.shields,
          pendingShield: p.pendingShield,
          isAlive: p.isAlive,
          connected: p.connected,
          q: hidden ? null : p.q,
          r: hidden ? null : p.r,
          prevQ: hidden ? null : p.prevQ,
          prevR: hidden ? null : p.prevR,
          isBot: p.isBot,
          ready: p.ready,
          ageBracket: p.ageBracket,
          onboarded: p.onboarded,
          moveLocked: this.phase === 'MOVEMENT' ? Boolean(p.pendingMove) : undefined,
        };
      }),
      map: this.map.map((h) => ({
        q: h.q,
        r: h.r,
        ring: h.ring,
        revealed: true,
        collapsed: h.collapsed,
        warning: Boolean(h.cracking && !h.collapsed),
        cracking: Boolean(h.cracking && !h.collapsed),
        tile: h.tile,
        label: hexBoardLabel(h.q, h.r),
        roundUp: Boolean(
          this.activeRoundUp && this.activeRoundUp.q === h.q && this.activeRoundUp.r === h.r && !h.collapsed,
        ),
      })),
      joinUrl: this.resolvedJoinUrl(),
      joinUrlOverride: this.joinUrlOverride,
      lanCandidates: this.lanCandidates,
      damageFeed: this.damageFeed.slice(-12).map((event) => this.publicDamageEvent(event)),
      lastSummary: this.lastSummary.map((event) => this.publicDamageEvent(event)),
      encounters: this.publicEncounters(),
      roundWashup: this.phase === 'ROUND_SUMMARY_AND_COLLAPSE' ? this.roundWashup : null,
      miniGames: this.miniGames.map((g) => ({
        id: g.id,
        kind: g.kind,
        mode: g.mode,
        playerIds: g.playerIds,
        hex: g.hex,
        status: g.playerIds.every((id) => g.submitted[id]) ? 'done' : g.playStarted ? 'running' : 'waiting',
        playStartsAt: g.playStartsAt,
        playStarted: g.playStarted,
        readyEndsAt: g.readyEndsAt,
        readyCount: g.playerIds.filter((id) => g.ready[id] || this.playerById(id)?.isBot).length,
        lineupUntil: this.contestLineupUntil(g),
        speedNote: speedTieBreakNote(g.kind, g.mode),
        ticTacToe: g.ticTacToe
          ? {
              board: g.ticTacToe.board,
              turn: g.ticTacToe.turnPlayerId ? g.ticTacToe.marks[g.ticTacToe.turnPlayerId] ?? null : null,
              winner: g.ticTacToe.winnerId ? g.ticTacToe.marks[g.ticTacToe.winnerId] ?? null : null,
              draw: g.ticTacToe.draw,
              seats: Object.entries(g.ticTacToe.marks).map(([playerId, mark]) => ({ playerId, mark })),
              turnPlayerId: g.ticTacToe.turnPlayerId,
            }
          : undefined,
        connectFour: g.connectFour
          ? {
              board: g.connectFour.board,
              turnPlayerId: g.connectFour.turnPlayerId,
              winnerId: g.connectFour.winnerId,
              draw: g.connectFour.draw,
            }
          : undefined,
        rps: g.rps
          ? {
              round: g.rps.round,
              scores: { ...g.rps.scores },
              revealed: g.rps.revealed,
              throws: g.rps.revealed ? { ...g.rps.lastThrows } : Object.fromEntries(g.playerIds.map((id) => [id, null])),
              winnerId: g.rps.winnerId,
              draw: g.rps.draw,
            }
          : undefined,
        splitOrSteal: g.splitOrSteal
          ? {
              revealed: g.splitOrSteal.revealed,
              choices: g.splitOrSteal.revealed
                ? { ...g.splitOrSteal.choices }
                : Object.fromEntries(g.playerIds.map((id) => [id, null])),
              winnerId: g.splitOrSteal.winnerId,
              draw: g.splitOrSteal.draw,
              bothLose: g.splitOrSteal.bothLose,
            }
          : undefined,
        hexTap: g.hexTap ? { scores: { ...g.hexTap.scores }, winnerId: g.hexTap.winnerId ?? null, draw: Boolean(g.hexTap.draw) } : undefined,
        blindClock: this.publicBlindClock(g),
        hotPotato: g.hotPotato
          ? {
              holderId: g.hotPotato.holderId,
              holderName: this.playerById(g.hotPotato.holderId)?.name ?? 'Player',
              exploding: g.hotPotato.exploding,
              loserId: g.hotPotato.loserId,
              lastPasserId: g.hotPotato.lastPasserId ?? null,
              lastPasserName: g.hotPotato.lastPasserId ? this.playerById(g.hotPotato.lastPasserId)?.name ?? 'Player' : null,
              passCount: g.hotPotato.passCount ?? 0,
            }
          : undefined,
        speedTap: g.speedTap ? { scores: { ...g.speedTap.taps }, endsAt: g.speedTap.endsAt } : undefined,
        cardHigherLower: g.cardHigherLower
          ? {
              face: publicCard(g.cardHigherLower.face),
              next: g.cardHigherLower.phase === 'reveal' || g.cardHigherLower.phase === 'done'
                ? (g.cardHigherLower.lastCard ? publicCard(g.cardHigherLower.lastCard) : null)
                : null,
              flipNumber: Math.min(g.cardHigherLower.flipIndex + 1, g.cardHigherLower.flipCount),
              flipCount: g.cardHigherLower.flipCount,
              phase: g.cardHigherLower.phase,
              scores: { ...g.cardHigherLower.scores },
              lockedCount: Object.keys(g.cardHigherLower.guesses).length,
              playerCount: g.playerIds.length,
            }
          : undefined,
        guessNearest: this.publicGuessNearest(g),
        cutTheWire: this.publicCutTheWire(g),
        hexSnipe: this.publicHexSnipe(g),
        wordle: this.publicWordle(g),
        pointless: this.publicPointless(g),
        triviaAnswers: this.publicTriviaAnswers(g),
        quickDraw: g.quickDraw
          ? {
              scores: { ...g.quickDraw.taps },
              goAt: g.quickDraw.goAt,
              endsAt: g.quickDraw.endsAt,
              startedAt: g.startedAt,
              phase: g.quickDraw.finished || now >= g.quickDraw.endsAt
                ? 'done'
                : now >= g.quickDraw.goAt
                  ? 'tap'
                  : 'wait',
              winnerId: g.quickDraw.winnerId,
              draw: g.quickDraw.draw,
              target: g.mode === 'solo' ? QUICK_DRAW_SOLO_TARGET : null,
              penalties: { ...g.quickDraw.penalties },
            }
          : undefined,
        prompt: this.publicMiniGamePrompt(g, now),
        progress: this.publicMiniGameProgress(g),
      })),
      winnerId: this.winnerId,
      murdererReveal:
        this.phase === 'GAME_OVER' && this.murdererId
          ? { id: this.murdererId, name: this.playerById(this.murdererId)?.name ?? 'Unknown' }
          : null,
      murdererReveals: this.phase === 'GAME_OVER' ? this.murdererRevealList() : [],
      hasMurderer: Boolean(this.murdererId),
      roundUpBanner: this.roundUpBanner,
      outerWarning,
      activeRing,
      collapseCountdown: crackingNow ? 1 : null,
      suddenDeath: this.isSuddenDeath(),
      showdown: this.showdown,
      maxLives: this.showdown ? SHOWDOWN_MAX_LIVES : MAX_LIVES,
      clues: this.clues.map((clue) => ({ ...clue })),
      centreDamage: this.isSuddenDeath() && !this.showdown && this.phase !== 'GAME_OVER'
        ? this.centreClash + (this.phase === 'NEXT_ROUND_READY' ? 1 : 0)
        : undefined,
      readyCount: this.readyRequired().filter((p) => p.ready).length,
      readyNeeded: this.readyRequired().length,
      playerCount: this.players.length,
      humanCount: this.humanCount(),
      botCount: this.botCount(),
      minPlayers: MIN_PLAYERS,
      maxPlayers: MAX_PLAYERS,
      lobbyWaitingForPlayers: this.phase === 'LOBBY' && this.players.length < MIN_PLAYERS,
      includeTrivia: this.includeTrivia,
      includeMassBrawl: this.includeMassBrawl,
      includeMurderer: this.includeMurderer,
      disabledMiniGames: [...this.disabledMiniGames],
      matchId: this.matchId,
      paused: this.paused,
      pausedRemainingMs: this.paused ? this.pausedRemainingMs : null,
      allReadyCountdown: this.allReadyCountdown,
    };
  }

  toPrivateState(playerId: string, now = Date.now()): PrivatePlayerState | null {
    now = this.liveNow(now);
    const player = this.playerById(playerId);
    if (!player) return null;
    return {
      playerId: player.id,
      role: this.phase === 'LOBBY' ? null : player.role,
      resources: cloneResources(player.resources),
      inventory: { ...player.inventory },
      shieldArmed: player.shieldArmed,
      doubleMoveArmed: player.doubleMoveArmed,
      cloaked: this.isCloaked(player),
      pendingShield: player.pendingShield,
      pendingExtraLives: player.pendingExtraLives,
      craftCountsFromNextGame: this.contestResultPending(player.id),
      canCraftShield: player.isAlive && !this.paused && this.phase !== 'LOBBY' && this.phase !== 'GAME_OVER' && player.shields <= 0 && !player.pendingShield && canAfford(player.resources, CRAFT_COSTS.shield),
      canCraftMedkit: player.isAlive && !this.paused && this.phase !== 'LOBBY' && this.phase !== 'GAME_OVER' && player.lives + player.pendingExtraLives < MAX_LIVES && canAfford(player.resources, CRAFT_COSTS.extraLife),
      edge: player.edge,
      accusationUsed: player.accusationUsed,
      prompt: this.promptFor(player, now),
      submittedMove: Boolean(player.pendingMove),
      pendingMove: player.pendingMove ? { q: player.pendingMove.q, r: player.pendingMove.r } : null,
      lifeNotices: this.lifeNoticesFor(player.id),
      roundResults: this.lastRoundResults,
      submittedEncounter: Boolean(player.encounterChoice),
      submittedPoison: player.poisonDecided,
      submittedMiniGame: player.miniGameSubmitted,
      miniGameAnswerReceived: this.playerAnswerReceived(player),
      trades: this.pendingTradesFor(player.id),
      matchStats: this.toPrivateMatchStats(player),
      ...(player.role === 'MURDERER' && this.phase !== 'LOBBY'
        ? {
            poisonCooldownUntilRound: player.poisonCooldownUntilRound,
            poisonLockedTarget: this.poisonLockedTargetFor(player),
            fellowMurderers: this.fellowMurderersFor(player),
            recruitedBy: player.recruitedById
              ? {
                  id: player.recruitedById,
                  name: this.playerById(player.recruitedById)?.name ?? 'Unknown',
                }
              : null,
            recruitmentNotice: player.recruitmentNotice,
            canRecruit: this.canRecruit(player),
            recruitUsed: this.recruitUsed,
            recruitTargets: this.canRecruit(player)
              ? this.recruitTargets(player).map((target) => ({ id: target.id, name: target.name }))
              : [],
          }
        : {}),
    };
  }

  private poisonLockedTargetFor(player: InternalPlayer): { id: string; name: string } | null {
    const currentId = player.poisonTargetId;
    const pendingId = this.pendingPoisons.find((poison) => poison.murdererId === player.id)?.targetId ?? null;
    const targetId = currentId ?? pendingId;
    if (!targetId) return null;
    const target = this.playerById(targetId);
    return target ? { id: target.id, name: target.name } : { id: targetId, name: 'Unknown' };
  }

  private toPrivateMatchStats(player: InternalPlayer): PlayerMatchStats {
    const counters = normalizeMatchStatCounters(player.matchStats);
    const totals = encounterTotals(counters);
    const won = this.phase === 'GAME_OVER' && this.winnerId === player.id;
    const stats: PlayerMatchStats = {
      roundsSurvived: roundsSurvivedFor({
        phase: this.phase,
        round: this.round,
        isAlive: player.isAlive,
        eliminatedRound: counters.eliminatedRound,
      }),
      lives: player.lives,
      maxLives: this.showdown ? SHOWDOWN_MAX_LIVES : MAX_LIVES,
      isAlive: player.isAlive,
      status: matchStatusFor({ phase: this.phase, isAlive: player.isAlive, won }),
      encountersPlayed: totals.played,
      encountersWon: totals.won,
      duels: { ...counters.duels },
      brawls: { ...counters.brawls },
      resourcesGathered: { ...counters.resourcesGathered },
      itemsCrafted: counters.itemsCrafted,
      accusation: counters.accusation,
      finishPlace: this.finishPlaceFor(player.id),
      won,
    };
    if (player.role === 'MURDERER' && this.phase !== 'LOBBY') {
      stats.poisonsPlaced = counters.poisonsPlaced;
      stats.poisonsLanded = counters.poisonsLanded;
    }
    return stats;
  }

  private finishPlaceFor(playerId: string): number | null {
    if (this.phase !== 'GAME_OVER') return null;
    const ranked = [...this.players].sort((a, b) => {
      if (this.winnerId) {
        if (a.id === this.winnerId) return -1;
        if (b.id === this.winnerId) return 1;
      }
      if (a.isAlive !== b.isAlive) return Number(b.isAlive) - Number(a.isAlive);
      const aRounds = roundsSurvivedFor({
        phase: this.phase,
        round: this.round,
        isAlive: a.isAlive,
        eliminatedRound: a.matchStats?.eliminatedRound ?? null,
      });
      const bRounds = roundsSurvivedFor({
        phase: this.phase,
        round: this.round,
        isAlive: b.isAlive,
        eliminatedRound: b.matchStats?.eliminatedRound ?? null,
      });
      if (bRounds !== aRounds) return bRounds - aRounds;
      if (b.lives !== a.lives) return b.lives - a.lives;
      const aRes = a.resources.wood + a.resources.food + a.resources.iron;
      const bRes = b.resources.wood + b.resources.food + b.resources.iron;
      if (bRes !== aRes) return bRes - aRes;
      return a.name.localeCompare(b.name);
    });
    const index = ranked.findIndex((player) => player.id === playerId);
    return index >= 0 ? index + 1 : null;
  }

  private recordContestStats(
    game: MiniGameSession,
    result: {
      clash: number | null;
      losers: InternalPlayer[];
      drawn: boolean;
      bothLose: boolean;
      duelWinnerId: string | null;
      solo: InternalPlayer | undefined;
      passed: boolean;
      eligible: InternalPlayer[];
      first: InternalPlayer | undefined;
      compare: (a: string, b: string) => number;
      noShow: (id: string) => boolean;
    },
  ): void {
    if (game.mode === 'solo') return;
    const bucket = game.mode === '1v1' ? 'duels' : 'brawls';
    for (const player of result.eligible) {
      player.matchStats[bucket].played += 1;
      if (this.contestWon(player, result)) player.matchStats[bucket].won += 1;
    }
  }

  private contestWon(
    player: InternalPlayer,
    result: {
      clash: number | null;
      losers: InternalPlayer[];
      drawn: boolean;
      bothLose: boolean;
      duelWinnerId: string | null;
      first: InternalPlayer | undefined;
      compare: (a: string, b: string) => number;
      noShow: (id: string) => boolean;
    },
  ): boolean {
    if (result.drawn || result.bothLose) return false;
    if (result.losers.includes(player)) return false;
    if (result.duelWinnerId) return player.id === result.duelWinnerId;
    if (result.clash !== null) return true;
    if (result.noShow(player.id) || !result.first) return false;
    return result.compare(result.first.id, player.id) === 0;
  }

  syncFor(playerId: string | null, youAreHost: boolean, now = Date.now()): StateSyncPayload {
    const state = this.toPublicState(now, playerId);
    return {
      public: youAreHost ? state : { ...state, roundWashup: null },
      private: playerId ? this.toPrivateState(playerId, now) : null,
      youAreHost,
    };
  }

  resolvedJoinUrl(): string {
    if (this.joinUrlOverride) return this.joinUrlOverride;
    return this.joinUrl;
  }

  private publicDamageEvent(event: DamageEvent): DamageEvent {
    if (!event.duel) return event;
    return {
      ...event,
      duel: {
        ...event.duel,
        sides: event.duel.sides.map((side) => ({
          ...side,
          avatar: toPublicAvatar(this.roomCode, side.playerId, side.avatar),
        })),
      },
    };
  }

  /** Test helper: force positions after start. */
  placePlayer(playerId: string, q: number, r: number): void {
    const player = this.playerById(playerId);
    if (!player) throw new Error('Unknown player');
    player.q = q;
    player.r = r;
    player.prevQ = q;
    player.prevR = r;
  }

  private requireLiving(playerId: string): InternalPlayer {
    const player = this.playerById(playerId);
    if (!player || !player.isAlive) throw new Error('Player is not active');
    return player;
  }

  private enterPhase(phase: Phase, now: number): void {
    this.phase = phase;
    if (phase === 'MOVEMENT') this.beginMovement();
    if (phase === 'REVEAL_AND_BOX') {
      this.resolveMovementAndReveal();
      this.resolveRoundUpTrigger();
    }
    if (phase === 'ENCOUNTER_DECISION') this.beginEncounters();
    if (phase === 'MINIGAMES_AND_BOXES') this.beginMinigames(now);
    if (phase === 'ROUND_SUMMARY_AND_COLLAPSE') this.resolveSummary(now);
    if (phase === 'NEXT_ROUND_READY') {
      for (const p of this.players) p.ready = false;
    }
    this.allReadyCountdown = false;
    this.resetPhaseInputs();
    this.phaseStartedAt = now;
    this.presentationSkippedFor = null;
    if (phase === 'GAME_OVER') {
      this.phaseEndsAt = null;
      this.pruneTradeOffers();
    }
    else if (phase === 'LOBBY') this.phaseEndsAt = null;
    else this.phaseEndsAt = now + this.timerMs(phase);

    if (phase === 'REVEAL_AND_BOX') {
      this.phaseEndsAt = now + Math.min(this.timerMs(phase), Math.round(1500 * this.timerScale) || 400);
    }
    if (phase === 'ENCOUNTER_DECISION' && !this.needsEncounterInput()) {
      this.phaseEndsAt = now + Math.min(this.timerMs(phase), Math.round(1500 * this.timerScale) || 400);
    }
    if (phase === 'ENCOUNTER_DECISION' && this.living().some((p) => this.isSolo(p))) {
      this.phaseEndsAt = now + Math.max(this.timerMs(phase), this.scaledMs(DUEL_ACCEPT_MS) + this.scaledMs(4000));
    }
    if (phase === 'MINIGAMES_AND_BOXES' && this.miniGames.length === 0) {
      this.phaseEndsAt = now + Math.min(this.timerMs(phase), Math.round(1200 * this.timerScale) || 400);
    }
    if (phase === 'MOVEMENT' && (this.isSuddenDeath() || this.showdown)) {
      this.phaseEndsAt = now + Math.min(this.timerMs(phase), Math.round(2500 * this.timerScale) || 400);
    }
    if (phase === 'MINIGAMES_AND_BOXES' && this.miniGames.length > 0) {
      const longest = Math.max(...this.miniGames.map((g) => g.readyMs + g.durationMs), this.timerMs(phase));
      this.phaseEndsAt = now + longest + Math.round(5000 * Math.max(this.timerScale, 0.35));
    }
    if (phase === 'MINIGAMES_AND_BOXES' && this.miniGames.some((g) => g.kind === 'tic_tac_toe' || g.kind === 'connect_four')) {
      this.phaseEndsAt = Math.max(this.phaseEndsAt ?? now, now + Math.max(this.timerMs(phase), Math.round(BOARD_GAME_MS * Math.max(this.timerScale, 0.35))));
    }
    if (phase === 'MINIGAMES_AND_BOXES' && this.miniGames.some((g) => g.kind === 'split_or_steal')) {
      this.phaseEndsAt = Math.max(this.phaseEndsAt ?? now, now + Math.max(this.timerMs(phase), this.scaledMs(SPLIT_OR_STEAL_MS) + this.revealMs()));
    }
    if (phase === 'MINIGAMES_AND_BOXES' && this.miniGames.some((g) => g.kind === 'rps')) {
      const readyMs = Math.max(0, ...this.miniGames.map((g) => g.readyMs));
      const rpsBudget = readyMs + (this.scaledMs(RPS_THROW_MS) + this.revealMs()) * RPS_MAX_ROUNDS;
      this.phaseEndsAt = Math.max(this.phaseEndsAt ?? now, now + Math.max(this.timerMs(phase), rpsBudget));
    }
    if (phase === 'MINIGAMES_AND_BOXES' && this.miniGames.some((g) => g.kind === 'cut_the_wire' || g.kind === 'hex_snipe' || g.kind === 'wordle')) {
      const longest = Math.max(...this.miniGames.map((g) => g.readyMs + g.durationMs), this.timerMs(phase));
      this.phaseEndsAt = Math.max(this.phaseEndsAt ?? now, now + longest + Math.round(5000 * Math.max(this.timerScale, 0.35)));
    }
    if (phase === 'ROUND_SUMMARY_AND_COLLAPSE' && (this.roundWashup?.contests.length || this.winnerId)) {
      if (this.showdown && !this.winnerId && this.living().length === 2) {
        this.phaseEndsAt = now + this.scaledMs(SHOWDOWN_RESULT_MS);
      } else {
        this.phaseEndsAt = now + this.scaledMs(WASHUP_AUTO_CONTINUE_MS);
      }
    }
    if (this.phaseEndsAt !== null) this.phaseEndsAt = Math.max(this.phaseEndsAt, this.presentationEndsAt());
    this.readyFallbackEndsAt = (phase === 'ROLE_REVEAL' || phase === 'NEXT_ROUND_READY') ? this.phaseEndsAt : null;
  }

  private resetPhaseInputs(): void {
    for (const p of this.players) {
      if (this.phase !== 'MOVEMENT') p.pendingMove = null;
      p.encounterChoice = null;
      p.duelTargetId = null;
      p.duelSkipped = this.phase === 'ENCOUNTER_DECISION' && this.cloakAvoidsFights() && this.isCloaked(p);
      p.duelResponded = false;
      p.poisonTargetId = null;
      p.poisonDecided = false;
      p.ready = this.phase === 'ROLE_REVEAL' || this.phase === 'NEXT_ROUND_READY' || this.phase === 'LOBBY' ? p.ready : false;
      p.miniGameSubmitted = false;
      p.miniGameScore = null;
      if (this.phase !== 'MINIGAMES_AND_BOXES') p.usedEdgeThisGame = false;
    }
    if (this.phase !== 'MINIGAMES_AND_BOXES') this.miniGames = [];
    if (this.phase !== 'ENCOUNTER_DECISION') this.pendingDuels = [];
  }

  isSuddenDeath(): boolean {
    return this.round > 0 && this.map.length > 0 && onlyOneHexRemains(this.map);
  }

  private lifeCap(): number {
    return this.showdown ? SHOWDOWN_MAX_LIVES : MAX_LIVES;
  }


  private beginRound(now: number): void {
    this.roundChanges = {};
    this.lifeNotices = {};
    this.lastRoundResults = [];
    this.estimateReveals = {};
    this.roundUpClashThisRound = false;
    for (const p of this.players) {
      if (p.cloakedRound !== null && p.cloakedRound !== this.round) p.cloakedRound = null;
    }
    if (onlyOneHexRemains(this.map) && this.living().length === 2) {
      this.maybeStartShowdown([]);
      for (const p of this.living()) {
        p.prevQ = p.q;
        p.prevR = p.r;
        p.q = 0;
        p.r = 0;
        p.doubleMoveArmed = false;
      }
      this.enterPhase('MINIGAMES_AND_BOXES', now);
      return;
    }
    if (!this.isSuddenDeath()) {
      this.enterPhase('MOVEMENT', now);
      return;
    }

    this.centreClash += 1;
    this.pendingAccusations = [];
    this.pendingPoisons = [];
    for (const p of this.living()) {
      p.prevQ = p.q;
      p.prevR = p.r;
      p.q = 0;
      p.r = 0;
      p.doubleMoveArmed = false;
    }
    this.enterPhase('MINIGAMES_AND_BOXES', now);
  }

  private beginMovement(): void {
    for (const p of this.players) {
      p.prevQ = p.q;
      p.prevR = p.r;
    }
    this.markCrackingTiles();
    if (!this.includeMassBrawl) {
      this.clearActiveRoundUp(false);
    } else if (this.activeRoundUp) {
      const hex = this.map.find((item) => item.q === this.activeRoundUp!.q && item.r === this.activeRoundUp!.r);
      this.roundUpBanner = hex && !hex.collapsed
        ? `Mass Brawl box on hex ${hexBoardLabel(hex.q, hex.r)}. Step on it to pull everyone else to the centre.`
        : null;
    } else {
      this.roundUpBanner = null;
    }
    this.maybeSpawnRoundUp();
  }

  private markCrackingTiles(): void {
    for (const hex of this.map) hex.cracking = false;
    const count = crackingDropCount(this.startingPlayerCount || this.players.length, this.round, this.living().length);
    if (count <= 0) return;
    const chosen = selectCrackingTiles(this.map, count, this.rng);
    for (const hex of chosen) hex.cracking = true;
  }

  private resolveMovementAndReveal(): void {
    this.freshlyRevealedKeys = new Set(
      this.map.filter((hex) => !hex.revealed).map((hex) => hexKey(hex.q, hex.r)),
    );
    for (const p of this.living()) {
      const dest = p.pendingMove ?? { q: p.q, r: p.r };
      const legal = legalMovesFor({ q: p.q, r: p.r }, this.map, p.doubleMoveArmed ? 2 : 1);
      const chosen = legal.some((h) => sameHex(h, dest)) ? dest : { q: p.q, r: p.r };
      if (p.doubleMoveArmed && hexDistance({ q: p.q, r: p.r }, chosen) === 2) {
        if (canAfford(p.resources, CRAFT_COSTS.doubleMove)) {
          spendResources(p.resources, CRAFT_COSTS.doubleMove);
          p.matchStats.itemsCrafted += 1;
        }
      }
      p.doubleMoveArmed = false;
      p.prevQ = p.q;
      p.prevR = p.r;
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
        if (hex.tile === 'wood') {
          p.resources.wood += 1;
          p.matchStats.resourcesGathered.wood += 1;
        }
        if (hex.tile === 'food') {
          p.resources.food += 1;
          p.matchStats.resourcesGathered.food += 1;
        }
        if (hex.tile === 'iron') {
          p.resources.iron += 1;
          p.matchStats.resourcesGathered.iron += 1;
        }
      }
    }
  }

  private beginEncounters(): void {
    this.pendingDuels = [];
    for (const p of this.living()) {
      p.duelTargetId = null;
      p.duelSkipped = this.cloakAvoidsFights() && this.isCloaked(p);
      p.duelResponded = false;
    }
  }

  private beginMinigames(now: number): void {
    this.miniGames = [];
    const living = this.living();
    if (this.showdown && living.length === 2) {
      const hex = { q: living[0]!.q, r: living[0]!.r };
      this.miniGames.push(this.createMiniGame(this.pickDuelKind(living.map((p) => p.id)), '1v1', living.map((p) => p.id), hex, now));
      return;
    }
    const sudden = this.isSuddenDeath();
    const groups = groupLivingByHex(this.encounterLiving());
    for (const group of groups) {
      const finalePair = sudden && group.playerIds.length === 2 && living.length === 2;
      const kind = classifyGroup(group.playerIds.length, sudden && group.playerIds.length >= 2 && !finalePair);
      if (finalePair) {
        this.miniGames.push(this.createMiniGame(this.pickDuelKind(group.playerIds), '1v1', group.playerIds, group.hex, now));
      } else if (kind === 'brawl' && group.playerIds.length >= 2) {
        this.miniGames.push(this.createMiniGame(this.pickBrawlKind(group.playerIds, sudden && !this.showdown), 'brawl', group.playerIds, group.hex, now));
      } else if (kind === 'pair' && group.playerIds.length === 2) {
        this.miniGames.push(this.createMiniGame(this.pickDuelKind(group.playerIds), '1v1', group.playerIds, group.hex, now));
      }
    }
    const paired = new Set<string>();
    for (const duel of this.pendingDuels.filter((item) => item.status === 'accepted')) {
      if (paired.has(duel.fromId) || paired.has(duel.toId)) continue;
      const a = this.playerById(duel.fromId);
      const b = this.playerById(duel.toId);
      if (!a?.isAlive || !b?.isAlive) continue;
      paired.add(a.id);
      paired.add(b.id);
      this.miniGames.push(this.createMiniGame(this.pickDuelKind([a.id, b.id]), '1v1', [a.id, b.id], { q: a.q, r: a.r }, now));
    }
    for (const murderer of this.livingMurderers()) {
      if (murderer.poisonTargetId && this.round >= murderer.poisonCooldownUntilRound) {
        this.pendingPoisons.push({
          murdererId: murderer.id,
          targetId: murderer.poisonTargetId,
          triggerRound: this.round + 1,
          q: murderer.q,
          r: murderer.r,
        });
        murderer.poisonCooldownUntilRound = this.round + 2;
        if (murderer.id === this.murdererId) this.poisonCooldownUntilRound = murderer.poisonCooldownUntilRound;
      }
    }
  }

  private resolveSummary(now: number): void {
    const feed: DamageEvent[] = [];
    this.lastSummary = feed;
    const aliveBefore = this.living();
    const clash = this.centreClash > 0 && this.isSuddenDeath() && !this.showdown ? this.centreClash : null;
    const collapsed = this.map.filter((h) => h.cracking && !h.collapsed).map((h) => hexBoardLabel(h.q, h.r));

    const contests = this.miniGames.map((game) => {
      this.finalizeMissingScores(game, now);
      if (game.estimate || game.guessNearest) {
        for (const id of game.playerIds) {
          const reveal = this.estimateRevealFor(game, id);
          if (reveal) this.estimateReveals[id] = reveal;
        }
      }
      return this.resolveContest(game, clash, feed);
    });

    for (const accusation of this.pendingAccusations) {
      const accuser = this.playerById(accusation.accuserId);
      const target = this.playerById(accusation.targetId);
      if (!accuser || !target) continue;
      if (target.role === 'MURDERER') {
        accuser.matchStats.accusation = 'correct';
        if (accuser.isAlive) this.restoreLife(accuser);
        if (target.isAlive) {
          this.applyLifeLoss(target, 'accusation', null, false, feed, 1, 'Accused');
        }
      } else {
        accuser.matchStats.accusation = 'wrong';
        if (accuser.isAlive) {
          this.applyLifeLoss(accuser, 'accusation', null, false, feed, 1, 'Wrong accusation');
        }
      }
    }
    this.pendingAccusations = [];

    this.collapseCrackingTiles(feed);
    this.clearRoundUpIfCollapsed();

    const triggering = this.pendingPoisons.filter((p) => p.triggerRound === this.round);
    this.pendingPoisons = this.pendingPoisons.filter((p) => p.triggerRound !== this.round);
    for (const poison of triggering) {
      const target = this.playerById(poison.targetId);
      if (!target?.isAlive) continue;
      const landed = this.applyMurder(target, poison.q, poison.r, feed);
      const murderer = this.playerById(poison.murdererId);
      if (landed && murderer) murderer.matchStats.poisonsLanded += 1;
    }

    const resourceGains = this.grantRoundEndHexResources(feed);
    this.releaseDeferredCrafts();
    this.damageFeed.push(...feed);
    this.checkWinner(aliveBefore.filter((p) => !p.isAlive));
    this.maybeStartShowdown(feed);
    this.lastRoundResults = contests;
    this.roundWashup = { clash, contests, collapsed, changes: Object.values(this.roundChanges), resourceGains };
  }

  private grantRoundEndHexResources(feed: DamageEvent[]): ResourceGain[] {
    const gains: ResourceGain[] = [];
    for (const player of this.living()) {
      const hex = this.map.find((item) => item.q === player.q && item.r === player.r);
      if (!hex || hex.collapsed || !isHexActive(hex) || !isPlayableTile(hex.tile)) continue;
      player.resources[hex.tile] += 1;
      player.matchStats.resourcesGathered[hex.tile] += 1;
      gains.push({ id: player.id, kind: hex.tile });
      const label = rewardLabel(hex.tile);
      feed.push(this.event('info', `${player.name} finished the round on ${label} and earned +1 ${label}.`));
    }
    return gains;
  }

  private maybeStartShowdown(feed: DamageEvent[]): void {
    if (this.showdownStarted || this.winnerId) return;
    if (!onlyOneHexRemains(this.map) || this.living().length !== 2) return;
    this.showdown = true;
    this.showdownStarted = true;
    for (const player of this.living()) {
      const before = player.lives;
      player.lives = Math.min(SHOWDOWN_MAX_LIVES, player.lives + SHOWDOWN_BONUS_LIVES);
      this.changeFor(player.id).livesGained += player.lives - before;
    }
    const event = this.event('info', 'Showdown! Both finalists gain 2 lives.');
    feed.push(event);
    this.damageFeed.push(event);
    this.lastSummary = feed;
  }

  private resolveContest(game: MiniGameSession, clash: number | null, feed: DamageEvent[]): ContestResult {
    const noShow = (id: string) => game.noShows?.includes(id) ?? false;
    const invalidReaction = (id: string) => noShow(id) || game.results[id] === -1;
    const compare = (a: string, b: string) => {
      if (game.kind === 'reaction' && (invalidReaction(a) || invalidReaction(b))) {
        return Number(invalidReaction(a)) - Number(invalidReaction(b));
      }
      const attendance = Number(noShow(a)) - Number(noShow(b));
      if (attendance || noShow(a)) return attendance;
      if (game.kind === 'trivia') {
        const correctness = (game.triviaCorrect[b] ?? 0) - (game.triviaCorrect[a] ?? 0);
        const complete = (id: string) => (game.triviaProgress[id] ?? 0) >= game.triviaQuestions.length;
        const completion = Number(complete(b)) - Number(complete(a));
        if (correctness || completion) return correctness || completion;
      }
      const scoreDiff = (game.results[b] ?? 0) - (game.results[a] ?? 0);
      if (scoreDiff || (game.kind !== 'guess_nearest' && game.kind !== 'estimate' && game.kind !== 'pointless')) return scoreDiff;
      const aAt = game.submittedAt[a] ?? Number.POSITIVE_INFINITY;
      const bAt = game.submittedAt[b] ?? Number.POSITIVE_INFINITY;
      if (aAt === bAt) return 0;
      return aAt - bAt;
    };
    const order = clash === null ? this.players.map((p) => p.id) :
      createRng(this.rngSeed).shuffle(this.players.map((p) => p.id));
    const ranked = game.playerIds.map((id) => this.playerById(id))
      .filter((p): p is InternalPlayer => Boolean(p))
      .sort((a, b) => Number(b.isAlive) - Number(a.isAlive) || compare(a.id, b.id) || order.indexOf(a.id) - order.indexOf(b.id));
    const eligible = ranked.filter((p) => p.isAlive);
    const first = eligible[0];
    const last = eligible.at(-1);
    const tied = !first || !last || compare(first.id, last.id) === 0;
    const bottom = last ? eligible.filter((p) => compare(last.id, p.id) === 0) : [];
    const bothLose = game.kind === 'split_or_steal' && Boolean(game.splitOrSteal?.bothLose);
    const duelWinnerId =
      game.kind === 'tic_tac_toe' ? game.ticTacToe?.winnerId ?? null
        : game.kind === 'connect_four' ? game.connectFour?.winnerId ?? null
          : game.kind === 'split_or_steal' ? game.splitOrSteal?.winnerId ?? null
            : game.kind === 'rps' ? game.rps?.winnerId ?? null
              : game.kind === 'quick_draw' ? game.quickDraw?.winnerId ?? null
                : game.kind === 'hex_tap' && game.mode === '1v1' ? game.hexTap?.winnerId ?? null
                  : game.kind === 'hex_snipe' ? game.hexSnipe?.winnerId ?? null
                    : game.kind === 'wordle' && game.mode === '1v1' ? game.wordle?.winnerId ?? null
                      : game.mode === '1v1' && game.kind === 'hot_potato' && game.hotPotato?.loserId
                        ? game.playerIds.find((id) => id !== game.hotPotato!.loserId) ?? null
                          : null;
    const drawn =
      (game.kind === 'tic_tac_toe' && game.ticTacToe?.draw) ||
      (game.kind === 'connect_four' && game.connectFour?.draw) ||
      (game.kind === 'split_or_steal' && game.splitOrSteal?.draw) ||
      (game.kind === 'rps' && game.rps?.draw) ||
      (game.kind === 'quick_draw' && game.quickDraw?.draw) ||
      (game.kind === 'hex_tap' && game.mode === '1v1' && Boolean(game.hexTap?.draw)) ||
      (game.kind === 'hex_snipe' && Boolean(game.hexSnipe?.draw)) ||
      (game.kind === 'wordle' && game.mode === '1v1' && Boolean(game.wordle?.draw)) ||
      (clash === null && game.mode === '1v1' && eligible.length === 2 && tied && !bothLose && !duelWinnerId && !this.showdown);
    const showdownTieBreak = this.showdown && clash === null && game.mode === '1v1' && eligible.length === 2 && tied && !drawn && !bothLose && !duelWinnerId;
    const brawlContest = clash === null && (game.mode === 'brawl' || game.mode === 'ffa');
    const brawlLosers = brawlContest
      ? this.brawlContestLosers(game, eligible, compare, noShow, last)
      : null;
    const losers = clash !== null
      ? eligible.slice(Math.ceil(eligible.length / 2))
      : bothLose ? eligible
        : drawn ? []
          : duelWinnerId ? eligible.filter((p) => p.id !== duelWinnerId)
            : showdownTieBreak ? [eligible[1]!]
              : brawlLosers ?? (game.mode === 'solo' || eligible.length < 2 || bottom.length !== 1 ? [] : bottom);
    const solo = game.mode === 'solo' ? ranked[0] : undefined;
    const passed = solo ? this.soloPassed(game, solo) : false;

    if (game.mode !== 'solo') {
      if (clash !== null) {
        feed.push(this.event('brawl', `Centre clash ${clash}: the bottom half take ${clash} damage.`));
      } else if (drawn) {
        if (game.mode === '1v1' && eligible.length === 2) {
          feed.push(this.duelEvent(game, eligible[0]!, eligible[1]!, { draw: true, winnerId: null, loserIds: [], shielded: {} }));
        } else {
          feed.push(this.event('info', 'Draw! Both survive'));
        }
      } else if (tied && losers.length === 0 && !bothLose && !duelWinnerId && !showdownTieBreak) {
        feed.push(this.event('info', 'The contest ended in a tie.'));
      }
      const shielded: Record<string, boolean> = {};
      for (const player of losers) {
        const kind = game.mode === '1v1' ? 'duel' : 'brawl';
        const missed = noShow(player.id);
        const cause: LifeLossCause = clash !== null ? 'Centre Brawl' : missed ? 'Missed game' : kind === 'duel' ? 'Duel loss' : 'Brawl loss';
        const text = clash === null
          ? missed
            ? `${player.name} missed the ${kind === 'duel' ? 'duel' : 'Brawl'}. -1 life`
            : `${player.name} lost the ${kind === 'duel' ? 'duel' : 'Brawl'}. -1 life`
          : `${player.name} took damage in the Centre Brawl.`;
        shielded[player.id] = player.shields > 0;
        this.applyLifeLoss(player, kind, text, true, feed, clash ?? 1, cause);
      }
      if (clash === null && game.mode === '1v1' && eligible.length === 2 && !drawn) {
        const winner = duelWinnerId ? eligible.find((p) => p.id === duelWinnerId) ?? first : first;
        const loser = eligible.find((p) => p.id !== winner?.id) ?? last;
        if (winner && loser) {
          feed.push(this.duelEvent(game, winner, loser, {
            draw: false,
            winnerId: bothLose ? null : winner.id,
            loserIds: bothLose ? eligible.map((p) => p.id) : [loser.id],
            shielded,
          }));
        }
      }
    }

    this.recordContestStats(game, {
      clash,
      losers,
      drawn,
      bothLose,
      duelWinnerId,
      solo,
      passed,
      eligible,
      first,
      compare,
      noShow,
    });

    let rank = 0;
    return {
      id: game.id,
      kind: game.kind,
      mode: game.mode,
      hex: game.hex ? hexBoardLabel(game.hex.q, game.hex.r) : null,
      answers: contestAnswers(game),
      players: ranked.map((player, index) => {
        const { id, usedEdgeThisGame: edge } = player;
        if (index === 0 || compare(id, ranked[index - 1]!.id) !== 0) rank = index + 1;
        const missed = noShow(id);
        const out = !eligible.includes(player);
        const fieldSize = ranked.filter((entry) => eligible.includes(entry) && !noShow(entry.id)).length;
        const outcome = out ? 'out' as const : solo ? (passed ? 'passed' as const : 'failed' as const) :
            losers.includes(player) ? 'loser' as const : clash === null && bottom.length > 1 && bottom.includes(player) ? 'tie' as const :
              first && !missed && compare(first.id, id) === 0 ? 'winner' as const : 'safe' as const;
        const resolvedRank = missed || out ? null : rank;
        return {
          id,
          rank: resolvedRank,
          score: missed ? null : contestScore(game, id, edge),
          noShow: missed,
          edge,
          outcome,
          fieldSize,
          rankLabel: contestRankLabel(resolvedRank, fieldSize, outcome, game.mode),
          margin: missed ? 'No-show' : contestMargin(game, id, ranked.map((entry) => entry.id), edge, outcome),
        };
      }),
    };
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
      this.applyLifeLoss(p, 'collapse', `${p.name} was stranded as a tile fell. -1 life`, true, feed, 1, 'Hex fell');
      if (!p.isAlive) continue;
      const dest = inwardPushTarget({ q: p.q, r: p.r }, this.map);
      p.prevQ = p.q;
      p.prevR = p.r;
      p.q = dest.q;
      p.r = dest.r;
      feed.push(this.event('info', `${p.name} was pushed to safe ground.`));
    }
    if (onlyOneHexRemains(this.map)) {
      const last = this.map.find((h) => !h.collapsed);
      if (last) {
        for (const p of this.living()) {
          p.prevQ = p.q;
          p.prevR = p.r;
          p.q = last.q;
          p.r = last.r;
        }
      }
      feed.push(this.event('info', 'Only one hex remains.'));
    }
    if (this.isSuddenDeath() || this.showdown) this.clearActiveRoundUp(false);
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

  private maybeAdvance(now: number): void {
    if (this.paused) return;
    if (this.phase === 'LOBBY' || this.phase === 'GAME_OVER') return;
    if (!this.allInputsIn(now)) return;
    if (this.phase === 'ROLE_REVEAL' || this.phase === 'NEXT_ROUND_READY') {
      this.presentationSkippedFor = this.phaseStartedAt;
      const countdown = this.scaledMs(ALL_READY_COUNTDOWN_MS);
      if (!this.allReadyCountdown) {
        this.allReadyCountdown = true;
        this.phaseStartedAt = now;
        this.phaseEndsAt = now + countdown;
        return;
      }
      if (this.phaseEndsAt != null && now < this.phaseEndsAt) return;
      this.advancePhase(now);
      return;
    }
    const earliest = this.presentationEndsAt();
    if (now >= earliest) {
      this.advancePhase(now);
    } else if (this.phase === 'MINIGAMES_AND_BOXES') {
      this.phaseEndsAt = earliest;
    }
  }

  private readyRequired(): InternalPlayer[] {
    if (this.phase === 'LOBBY') return this.players.filter((p) => p.isBot || p.connected);
    if (this.phase === 'ROLE_REVEAL') return this.players.filter((p) => p.isBot || p.connected);
    if (this.phase === 'NEXT_ROUND_READY') return this.living().filter((p) => p.isBot || p.connected);
    return this.living();
  }

  private syncReadyGate(now: number): void {
    if (this.paused) return;
    if (this.phase !== 'ROLE_REVEAL' && this.phase !== 'NEXT_ROUND_READY') return;
    if (this.allInputsIn(now)) {
      this.maybeAdvance(now);
      return;
    }
    if (this.allReadyCountdown) {
      this.allReadyCountdown = false;
      this.phaseEndsAt = this.readyFallbackEndsAt ?? now + this.timerMs(this.phase);
    }
  }

  private hasHumanContestant(game: MiniGameSession): boolean {
    return game.playerIds.some((id) => this.playerById(id)?.isBot === false);
  }

  private presentationEndsAt(): number {
    if (!this.presentationPacing || this.phaseStartedAt === null || this.presentationSkippedFor === this.phaseStartedAt) return 0;
    const start = this.phaseStartedAt;
    if (this.phase === 'MINIGAMES_AND_BOXES') {
      return this.miniGames.reduce((end, game) => {
        if (!this.hasHumanContestant(game)) return end;
        const lockedAt = Math.max(game.startedAt, ...Object.values(game.submittedAt));
        return Math.max(end, game.playStartsAt + 2500, lockedAt + 1200,
          game.rps?.revealUntil ?? 0, game.splitOrSteal?.revealUntil ?? 0, game.quickDraw?.revealUntil ?? 0,
          game.hexTap?.revealUntil ?? 0, game.cutTheWire?.revealUntil ?? 0, game.hexSnipe?.revealUntil ?? 0,
          game.wordle?.revealUntil ?? 0, game.pointless?.revealUntil ?? 0, game.answerRevealUntil ?? 0);
      }, 0);
    }
    if (this.phase === 'ROUND_SUMMARY_AND_COLLAPSE') {
      const fallen = this.players.filter((p) => !p.isAlive && this.roundChanges[p.id]?.livesLost);
      return fallen.length && (fallen.some((p) => !p.isBot) || this.living().some((p) => !p.isBot))
        ? start + fallenPresentationMs(fallen.length) + FALLEN_RECAP_MS + 200 : 0;
    }
    if (!this.living().some((p) => !p.isBot)) return 0;
    if (this.phase === 'ROLE_REVEAL') return start + castPresentationMs(this.players.length) + 200;
    if (this.phase === 'REVEAL_AND_BOX') return start + 1800;
    if (this.phase === 'ENCOUNTER_DECISION') return start + 1200;
    return 0;
  }

  private allInputsIn(now: number): boolean {
    const living = this.living();
    if (this.phase === 'ROLE_REVEAL' || this.phase === 'NEXT_ROUND_READY') {
      const required = this.readyRequired();
      return required.length > 0 && required.every((p) => p.ready);
    }
    if (this.phase === 'MOVEMENT') {
      if (this.isSuddenDeath() || this.showdown) return true;
      return living.every((p) => p.pendingMove);
    }
    if (this.phase === 'REVEAL_AND_BOX') return false;
    if (this.phase === 'ENCOUNTER_DECISION') {
      // Shared hexes always wait out the encounter clock so timing cannot reveal the Murderer.
      if (this.hasSharedHex()) return false;
      const murderers = this.livingMurderers();
      const poisonNeeded = murderers.some((murderer) =>
        this.round >= murderer.poisonCooldownUntilRound && this.eligiblePoisonTargets(murderer).length > 0,
      );
      const poisonReady = murderers.every((murderer) => {
        const needed = this.round >= murderer.poisonCooldownUntilRound && this.eligiblePoisonTargets(murderer).length > 0;
        return !needed || murderer.poisonDecided;
      });
      const solosReady = living.every((p) => {
        if (this.cloakAvoidsFights() && this.isCloaked(p)) return true;
        if (!this.isSolo(p) || this.isSuddenDeath() || this.showdown) return true;
        if (this.incomingDuel(p.id)) return p.duelResponded;
        if (this.acceptedDuelFor(p.id)) return true;
        return Boolean(p.duelSkipped || p.duelTargetId);
      });
      const challengesReady = this.pendingDuels.every((duel) => duel.status !== 'pending');
      return poisonReady && solosReady && challengesReady;
    }
    if (this.phase === 'MINIGAMES_AND_BOXES') {
      return this.miniGames.every((g) => {
        if (g.kind === 'split_or_steal' && g.splitOrSteal?.revealUntil && now < g.splitOrSteal.revealUntil) return false;
        if (g.kind === 'rps' && g.rps && !g.rps.winnerId && !g.rps.draw) return false;
        if (g.kind === 'rps' && g.rps?.revealUntil && now < g.rps.revealUntil) return false;
        if (g.kind === 'quick_draw' && g.quickDraw && !g.quickDraw.finished) return false;
        if (g.kind === 'quick_draw' && g.quickDraw?.revealUntil && now < g.quickDraw.revealUntil) return false;
        if (g.kind === 'hex_tap' && g.hexTap && !g.hexTap.finished) return false;
        if (g.kind === 'hex_tap' && g.hexTap?.revealUntil && now < g.hexTap.revealUntil) return false;
        if (g.kind === 'card_higher_lower' && g.cardHigherLower && g.cardHigherLower.phase !== 'done') return false;
        if (g.kind === 'cut_the_wire' && g.cutTheWire && !g.cutTheWire.exploding) return false;
        if (g.kind === 'cut_the_wire' && g.cutTheWire?.revealUntil && now < g.cutTheWire.revealUntil) return false;
        if (g.kind === 'hex_snipe' && g.hexSnipe && g.hexSnipe.phase !== 'reveal') return false;
        if (g.kind === 'hex_snipe' && g.hexSnipe?.revealUntil && now < g.hexSnipe.revealUntil) return false;
        if (g.kind === 'wordle' && g.wordle && !g.wordle.revealed) return false;
        if (g.kind === 'wordle' && g.wordle?.revealUntil && now < g.wordle.revealUntil) return false;
        if (g.kind === 'pointless' && g.pointless?.revealUntil && now < g.pointless.revealUntil && this.presentationPacing) return false;
        if (g.kind === 'trivia' && g.answerRevealUntil && now < g.answerRevealUntil) return false;
        return g.playerIds.every((id) => g.submitted[id]);
      });
    }
    return false;
  }

  private disconnectedPastGrace(player: InternalPlayer, now: number): boolean {
    return Boolean(!player.isBot && !player.connected && player.disconnectedAt && now - player.disconnectedAt >= DISCONNECT_GRACE_MS);
  }

  private defaultMoveFor(player: InternalPlayer): Axial {
    const legal = legalMovesFor({ q: player.q, r: player.r }, this.map, player.doubleMoveArmed ? 2 : 1);
    const here = this.map.find((hex) => hex.q === player.q && hex.r === player.r);
    const stay = legal.find((hex) => hex.q === player.q && hex.r === player.r);
    if (here?.cracking) {
      const safe = legal.find((hex) => {
        if (hex.q === player.q && hex.r === player.r) return false;
        const tile = this.map.find((entry) => entry.q === hex.q && entry.r === hex.r);
        return Boolean(tile && !tile.collapsed && !tile.cracking);
      });
      if (safe) return safe;
    }
    return stay ?? legal[0] ?? { q: player.q, r: player.r };
  }

  private resolveDisconnectedInputs(now: number): boolean {
    let changed = false;
    for (const player of this.living()) {
      if (!this.disconnectedPastGrace(player, now)) continue;
      try {
        if ((this.phase === 'ROLE_REVEAL' || this.phase === 'NEXT_ROUND_READY') && !player.ready) {
          this.markReady(player.id, now);
          changed = true;
        } else if (this.phase === 'MOVEMENT' && !player.pendingMove) {
          this.submitMove(player.id, this.defaultMoveFor(player), now);
          changed = true;
        } else if (this.phase === 'ENCOUNTER_DECISION') {
          if (this.pairPartners(player) && !player.encounterChoice) {
            this.submitEncounter(player.id, 'fight', now);
            changed = true;
          }
          const incoming = this.incomingDuel(player.id);
          if (incoming && !player.duelResponded) {
            this.respondDuel(player.id, false, now);
            changed = true;
          } else if (
            this.isSolo(player)
            && !this.isSuddenDeath()
            && !this.showdown
            && !player.duelSkipped
            && !player.duelTargetId
            && !this.incomingDuel(player.id)
            && !this.acceptedDuelFor(player.id)
          ) {
            this.skipDuelRequest(player.id, now);
            changed = true;
          }
          if (player.role === 'MURDERER' && !player.poisonDecided) {
            this.skipPoison(player.id, now);
            changed = true;
          }
        } else if (this.phase === 'MINIGAMES_AND_BOXES') {
          if (this.resolveDisconnectedMinigame(player, now)) changed = true;
        }
      } catch {
        // A reconnect or phase change can race the auto-resolve.
      }
    }
    return changed;
  }

  private resolveDisconnectedMinigame(player: InternalPlayer, now: number): boolean {
    const game = this.miniGames.find((entry) => entry.playerIds.includes(player.id));
    if (!game) return false;
    let changed = false;
    if (!game.playStarted && !game.ready[player.id]) {
      this.tapToStart(player.id, game.id, now);
      changed = true;
    }
    if (!game.playStarted) return changed;
    if (game.kind === 'tic_tac_toe' && game.ticTacToe && !game.ticTacToe.winnerId && !game.ticTacToe.draw) {
      if (game.ticTacToe.turnPlayerId === player.id) {
        this.applyTicTacToeTurn(game, player.id, randomOpenCell(game.ticTacToe.board, this.rng), now);
        return true;
      }
      return changed;
    }
    if (game.kind === 'connect_four' && game.connectFour && !game.connectFour.winnerId && !game.connectFour.draw) {
      if (game.connectFour.turnPlayerId === player.id) {
        this.applyConnectFourTurn(game, player.id, randomOpenColumn(game.connectFour.board, this.rng), now);
        return true;
      }
      return changed;
    }
    if (game.kind === 'cut_the_wire' || game.kind === 'hex_snipe' || game.kind === 'wordle') {
      return changed;
    }
    if (!player.miniGameSubmitted && !game.submitted[player.id]) {
      this.finalizeMissingScore(game, player.id, now);
      return true;
    }
    return changed;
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
    if (this.phase === 'ENCOUNTER_DECISION') {
      for (const p of this.living()) {
        if (this.pairPartners(p) && !p.encounterChoice) p.encounterChoice = 'fight';
        if (this.isSolo(p) && !p.duelSkipped && !p.duelTargetId && !this.incomingDuel(p.id) && !this.acceptedDuelFor(p.id)) {
          p.duelSkipped = true;
        }
      }
      for (const duel of this.pendingDuels) {
        if (duel.status !== 'pending') continue;
        duel.status = 'declined';
        const challenger = this.playerById(duel.fromId);
        const target = this.playerById(duel.toId);
        if (challenger) {
          challenger.duelTargetId = null;
          challenger.duelSkipped = true;
        }
        if (target) target.duelResponded = true;
      }
      for (const murderer of this.livingMurderers()) {
        if (!murderer.poisonDecided) murderer.poisonDecided = true;
      }
    }
  }

  private advancePhase(now: number): void {
    if (this.phase === 'ROLE_REVEAL') {
      this.beginRound(now);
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
      if (this.showdown && (this.winnerId || this.living().length <= 1)) {
        this.winnerId = this.winnerId ?? this.living()[0]?.id ?? null;
        this.enterPhase('GAME_OVER', now);
      }
      return;
    }
    if (this.phase === 'ROUND_SUMMARY_AND_COLLAPSE') {
      if (this.winnerId || this.living().length <= 1) {
        this.winnerId = this.winnerId ?? this.living()[0]?.id ?? null;
        this.enterPhase('GAME_OVER', now);
        return;
      }
      this.round += 1;
      if (this.showdown && this.living().length === 2) {
        this.beginRound(now);
        return;
      }
      this.enterPhase('NEXT_ROUND_READY', now);
      return;
    }
    if (this.phase === 'NEXT_ROUND_READY') {
      this.beginRound(now);
    }
  }

  private unlockHotPotatoPasses(now: number): boolean {
    let changed = false;
    for (const game of this.miniGames) {
      const state = game.hotPotato;
      if (!state || state.exploding || !game.playStarted) continue;
      const readyAt = hotPotatoPassReadyAt(state.lastPassAt, this.scaledMs(HOT_POTATO_PASS_COOLDOWN_MS));
      if (!state.passUnlockSent && now >= readyAt) {
        state.passUnlockSent = true;
        changed = true;
      }
    }
    return changed;
  }

  private chooseBotMove(bot: InternalPlayer, legal: Axial[]): Axial {
    const fallback = legal.length ? legal : [{ q: bot.q, r: bot.r }];
    if (this.rng.next() >= 0.6) return this.rng.pick(fallback);
    const others = this.living().filter((p) => p.id !== bot.id);
    const occupied = new Set(others.map((p) => `${p.q},${p.r}`));
    const hunt = fallback.filter((hex) => {
      if (occupied.has(`${hex.q},${hex.r}`)) return true;
      return others.some((p) => hexDistance(hex, { q: p.q, r: p.r }) <= 1);
    });
    if (hunt.length > 0) {
      hunt.sort((a, b) => {
        const aHit = occupied.has(`${a.q},${a.r}`) ? 0 : 1;
        const bHit = occupied.has(`${b.q},${b.r}`) ? 0 : 1;
        return aHit - bHit;
      });
      const best = hunt[0]!;
      const tied = hunt.filter((hex) => (occupied.has(`${hex.q},${hex.r}`) ? 0 : 1) === (occupied.has(`${best.q},${best.r}`) ? 0 : 1));
      return this.rng.pick(tied);
    }
    const shrinking = activeHexes(this.map).length < this.map.filter((h) => h.ring <= 2).length || this.map.some((h) => h.collapsed || h.cracking);
    if (shrinking) {
      const ranked = [...fallback].sort((a, b) => hexDistance(a, { q: 0, r: 0 }) - hexDistance(b, { q: 0, r: 0 }));
      const closest = hexDistance(ranked[0]!, { q: 0, r: 0 });
      return this.rng.pick(ranked.filter((hex) => hexDistance(hex, { q: 0, r: 0 }) === closest));
    }
    return this.rng.pick(fallback);
  }

  private isCloaked(player: InternalPlayer): boolean {
    return Boolean(player.isAlive && player.cloakedRound === this.round);
  }

  private cloakAvoidsFights(): boolean {
    return !this.showdown && !this.isSuddenDeath() && !this.roundUpClashThisRound;
  }

  private encounterLiving(): InternalPlayer[] {
    const living = this.living();
    if (!this.cloakAvoidsFights()) return living;
    return living.filter((player) => !this.isCloaked(player));
  }

  private isSolo(player: InternalPlayer): boolean {
    if (!player.isAlive) return false;
    if (this.cloakAvoidsFights() && this.isCloaked(player)) return false;
    return this.encounterLiving().filter((p) => p.q === player.q && p.r === player.r).length === 1;
  }

  private pairPartners(player: InternalPlayer): InternalPlayer[] | null {
    if (this.isSuddenDeath() || this.showdown) return null;
    if (this.cloakAvoidsFights() && this.isCloaked(player)) return null;
    const group = this.encounterLiving().filter((p) => p.q === player.q && p.r === player.r);
    return group.length === 2 ? group.filter((p) => p.id !== player.id) : null;
  }

  private coLocatedOthers(player: InternalPlayer): InternalPlayer[] {
    return this.living().filter((p) => p.id !== player.id && p.q === player.q && p.r === player.r);
  }

  private eligiblePoisonTargets(player: InternalPlayer): InternalPlayer[] {
    return this.coLocatedOthers(player).filter((p) => {
      if (p.lives <= 1 || p.role === 'MURDERER') return false;
      if (this.cloakAvoidsFights() && this.isCloaked(p)) return false;
      return true;
    });
  }

  private livingMurderers(): InternalPlayer[] {
    return this.living().filter((player) => player.role === 'MURDERER');
  }

  private hasLivingMurderer(): boolean {
    return this.livingMurderers().length > 0;
  }

  private murdererRevealList(): { id: string; name: string }[] {
    return this.players
      .filter((player) => player.role === 'MURDERER')
      .map((player) => ({ id: player.id, name: player.name }));
  }

  private fellowMurderersFor(player: InternalPlayer): { id: string; name: string }[] {
    return this.players
      .filter((other) => other.role === 'MURDERER' && other.id !== player.id)
      .map((other) => ({ id: other.id, name: other.name }));
  }

  private recruitTargets(player: InternalPlayer): InternalPlayer[] {
    return this.living().filter((other) => other.id !== player.id && other.role === 'SURVIVOR');
  }

  private canRecruit(player: InternalPlayer): boolean {
    return Boolean(
      this.murdererId &&
        player.id === this.murdererId &&
        player.isAlive &&
        player.role === 'MURDERER' &&
        this.startingPlayerCount >= RECRUIT_MIN_PLAYERS &&
        player.lives >= RECRUIT_LIVES &&
        !this.recruitUsed &&
        this.recruitTargets(player).length > 0 &&
        this.phase === 'MOVEMENT' &&
        !this.isSuddenDeath() &&
        !this.showdown,
    );
  }

  private maybeSpawnRoundUp(): void {
    if (!this.includeMassBrawl) {
      this.clearActiveRoundUp(false);
      return;
    }
    if (this.isSuddenDeath() || this.showdown) {
      this.clearActiveRoundUp(false);
      return;
    }
    if (this.activeRoundUp) {
      const hex = this.map.find((item) => item.q === this.activeRoundUp!.q && item.r === this.activeRoundUp!.r);
      if (hex && !hex.collapsed && isHexActive(hex)) return;
      this.clearActiveRoundUp(this.roundUpTriggeredCount < this.roundUpSpawnedCount);
    }
    if (this.living().length < 3) return;
    const retrying = this.roundUpSpawnedCount > this.roundUpTriggeredCount;
    if (!retrying && this.roundUpSpawnedCount >= ROUND_UP_COUNT) return;
    const slot = retrying ? this.roundUpTriggeredCount : this.roundUpSpawnedCount;
    const dueRound = this.roundUpSpawnRounds[slot] ?? Number.POSITIVE_INFINITY;
    if (!retrying && this.round < dueRound) return;
    if (!canSpawnRoundUp({
      suddenDeath: this.isSuddenDeath(),
      showdown: this.showdown,
      livingCount: this.living().length,
      activeBox: this.activeRoundUp,
      spawnedCount: this.roundUpSpawnedCount,
      triggeredCount: this.roundUpTriggeredCount,
    }) && !retrying) {
      return;
    }
    const occupied = this.living().map((player) => ({ q: player.q, r: player.r }));
    const hex = pickRoundUpHex(this.map, occupied, this.rng);
    if (!hex) {
      this.roundUpRetry = true;
      return;
    }
    this.activeRoundUp = { q: hex.q, r: hex.r, spawnIndex: slot };
    if (!retrying) this.roundUpSpawnedCount += 1;
    this.roundUpRetry = false;
    const label = hexBoardLabel(hex.q, hex.r);
    const text = `A Mass Brawl box appeared on hex ${label}.`;
    this.roundUpBanner = `Mass Brawl box on hex ${label}. Step on it to pull everyone else to the centre.`;
    this.damageFeed.push(this.event('mystery', text));
  }

  private resolveRoundUpTrigger(): void {
    if (!this.includeMassBrawl) {
      this.clearActiveRoundUp(false);
      return;
    }
    if (!this.activeRoundUp) return;
    const { q, r } = this.activeRoundUp;
    const landers = this.living().filter((player) => player.q === q && player.r === r);
    if (landers.length === 0) return;
    const triggerer = landers.length === 1 ? landers[0]! : this.rng.pick(landers);
    this.activeRoundUp = null;
    this.roundUpTriggeredCount += 1;
    this.roundUpClashThisRound = true;
    this.roundUpRetry = false;
    for (const player of this.living()) {
      if (player.id === triggerer.id) continue;
      player.prevQ = player.q;
      player.prevR = player.r;
      player.q = 0;
      player.r = 0;
    }
    const others = this.living().length - 1;
    const clash = others >= 3 ? 'Centre Brawl' : others === 2 ? 'centre Duel' : 'the centre';
    const text = `Mass Brawl! ${triggerer.name} stayed out. Everyone else was pulled to the centre for a ${clash}.`;
    this.roundUpBanner = text;
    this.damageFeed.push(this.event('mystery', text));
  }

  private clearRoundUpIfCollapsed(): void {
    if (!this.activeRoundUp) return;
    const hex = this.map.find((item) => item.q === this.activeRoundUp!.q && item.r === this.activeRoundUp!.r);
    if (hex && !hex.collapsed && isHexActive(hex)) return;
    const untriggered = this.roundUpTriggeredCount < this.roundUpSpawnedCount;
    this.clearActiveRoundUp(untriggered);
    if (untriggered) {
      this.damageFeed.push(this.event('info', 'The Mass Brawl box vanished when its hex fell.'));
    }
  }

  private clearActiveRoundUp(retry: boolean): void {
    this.activeRoundUp = null;
    this.roundUpBanner = null;
    this.roundUpRetry = retry;
  }

  private poisonTargetViews(player: InternalPlayer): { id: string; name: string; lives: number; protected: boolean }[] {
    return this.coLocatedOthers(player)
      .filter((p) => p.role !== 'MURDERER' && !(this.cloakAvoidsFights() && this.isCloaked(p)))
      .map((p) => ({
        id: p.id,
        name: p.name,
        lives: p.lives,
        protected: p.lives <= 1,
      }));
  }

  private hasSharedHex(): boolean {
    return groupLivingByHex(this.encounterLiving()).some((group) => group.playerIds.length >= 2);
  }

  private needsEncounterInput(): boolean {
    const living = this.living();
    if (this.hasSharedHex()) return true;
    if (!this.isSuddenDeath() && !this.showdown && living.some((p) => this.isSolo(p) && this.duelRequestTargets(p).length > 0)) return true;
    return this.livingMurderers().some((murderer) =>
      this.round >= murderer.poisonCooldownUntilRound && this.eligiblePoisonTargets(murderer).length > 0,
    );
  }

  private publicEncounters() {
    if (!['REVEAL_AND_BOX', 'ENCOUNTER_DECISION', 'MINIGAMES_AND_BOXES'].includes(this.phase)) return [];
    return groupLivingByHex(this.encounterLiving()).map((g) => ({
      hex: g.hex,
      playerIds: g.playerIds,
      kind: classifyGroup(g.playerIds.length, this.isSuddenDeath() && g.playerIds.length >= 2 && !(this.living().length === 2)),
    }));
  }

  private promptFor(player: InternalPlayer, now = this.liveNow()): PlayerPrompt {
    if (this.phase === 'ROUND_SUMMARY_AND_COLLAPSE' && (player.isAlive || this.estimateReveals[player.id])) {
      return { type: 'summary', message: 'Round over', estimateReveal: this.estimateReveals[player.id] };
    }
    if (!player.isAlive && this.phase !== 'LOBBY' && this.phase !== 'GAME_OVER') {
      return { type: 'spectate', message: 'Eliminated' };
    }
    if (this.phase === 'LOBBY') return { type: 'lobby', message: player.ready ? 'Ready' : 'Tap ready' };
    if (this.phase === 'NEXT_ROUND_READY') return { type: 'ready', message: player.ready ? 'Ready' : 'Ready for next round' };
    if (this.phase === 'ROLE_REVEAL') {
      return {
        type: 'role',
        message: player.role === 'MURDERER'
          ? 'You are the Murderer. Share a hex, then poison in secret. Nothing is announced now - the hit lands next round. You cannot poison a player with 1 life left.'
          : this.murdererId
            ? 'You are a Survivor. One player is the secret Murderer. Watch Clues and use Accuse.'
            : 'You are a Survivor. There is no Murderer this match. Last player standing wins.',
      };
    }
    if (this.phase === 'MOVEMENT') {
      const legal = legalMovesFor({ q: player.q, r: player.r }, this.map, player.doubleMoveArmed ? 2 : 1);
      return {
        type: 'move',
        legalMoves: legal,
        canStay: legal.some((h) => h.q === player.q && h.r === player.r),
        canCraftShield: !this.paused && player.shields <= 0 && !player.pendingShield && canAfford(player.resources, CRAFT_COSTS.shield),
        canCraftMedkit: !this.paused && player.lives + player.pendingExtraLives < MAX_LIVES && canAfford(player.resources, CRAFT_COSTS.extraLife),
        canCraftDoubleMove: player.doubleMoveArmed || canAfford(player.resources, CRAFT_COSTS.doubleMove),
        canCraftCloak: !this.isCloaked(player) && canAfford(player.resources, CRAFT_COSTS.cloak),
        doubleMoveArmed: player.doubleMoveArmed,
        canAccuse: player.role === 'SURVIVOR' && !player.accusationUsed && this.hasLivingMurderer(),
        accusationTargets: this.living()
          .filter((p) => p.id !== player.id)
          .map((p) => ({ id: p.id, name: p.name })),
        canRecruit: this.canRecruit(player),
        recruitTargets: this.canRecruit(player)
          ? this.recruitTargets(player).map((target) => ({ id: target.id, name: target.name }))
          : undefined,
      };
    }
    if (this.phase === 'REVEAL_AND_BOX') {
      return { type: 'wait', message: 'Revealing the board' };
    }
    if (this.phase === 'ENCOUNTER_DECISION') {
      const partners = this.pairPartners(player);
      const poisonReady =
        player.role === 'MURDERER' &&
        this.round >= player.poisonCooldownUntilRound &&
        this.eligiblePoisonTargets(player).length > 0;
      const poisonTargets =
        player.role === 'MURDERER' && this.round >= player.poisonCooldownUntilRound
          ? this.poisonTargetViews(player)
          : undefined;
      if (partners) {
        return {
          type: poisonReady ? 'poison' : 'wait',
          message: poisonReady ? 'Poison in secret, then the duel starts. The hit is announced next round.' : 'Duel starting',
          encounterPartners: partners.map((p) => ({ id: p.id, name: p.name })),
          poisonReady,
          poisonTargets: poisonTargets?.length ? poisonTargets : undefined,
        };
      }
      if (poisonReady) {
        return {
          type: 'poison',
          poisonReady: true,
          poisonTargets,
        };
      }
      const incoming = this.incomingDuel(player.id);
      if (incoming) {
        const from = this.playerById(incoming.fromId);
        return {
          type: 'duel_challenge',
          message: `${from?.name ?? 'A player'} challenged you to a duel`,
          duelFrom: from ? { id: from.id, name: from.name } : undefined,
          duelEndsAt: incoming.expiresAt,
        };
      }
      if (this.acceptedDuelFor(player.id)) {
        return { type: 'wait', message: 'Duel starting' };
      }
      if (this.cloakAvoidsFights() && this.isCloaked(player)) {
        return { type: 'wait', message: 'Cloaked - you skip duels this round' };
      }
      if (this.isSolo(player) && !this.isSuddenDeath() && !this.showdown) {
        if (player.duelSkipped) return { type: 'wait', message: 'Waiting' };
        if (player.duelTargetId) {
          return { type: 'wait', message: 'Waiting for a duel answer' };
        }
        const duelTargets = this.duelRequestTargets(player).map((p) => ({ id: p.id, name: p.name }));
        if (duelTargets.length === 0) {
          return {
            type: 'duel_request',
            message: 'No one left to challenge',
            duelTargets,
          };
        }
        return {
          type: 'duel_request',
          message: 'Challenge another player or skip',
          duelTargets,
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
      const guessNearestReveal = game.kind === 'guess_nearest' && game.playerIds.every((id) => game.submitted[id])
        ? this.estimateRevealFor(game, player.id)
        : undefined;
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
                tolerance: game.mode === 'solo'
                  ? (game.kind === 'guess_nearest' && game.guessNearest
                    ? guessNearestSoloTolerance(game.guessNearest, player.usedEdgeThisGame)
                    : estimateSoloTolerance(estimate, player.usedEdgeThisGame))
                  : estimate.tolerance,
                hint: player.usedEdgeThisGame
                  ? (game.kind === 'guess_nearest' && game.guessNearest ? guessNearestHint(game.guessNearest) : estimateHint(estimate))
                  : undefined,
                integer: game.guessNearest?.integer,
              }
            : undefined,
          estimateReveal: game.kind === 'guess_nearest'
            ? guessNearestReveal
            : game.playerIds.every((id) => game.submitted[id]) ? this.estimateRevealFor(game, player.id) : undefined,
          guessNearestLocked: game.kind === 'guess_nearest' ? submitted : undefined,
          guessNearestGuess: game.kind === 'guess_nearest' ? game.estimateGuesses[player.id] : undefined,
          pointless: game.kind === 'pointless' ? this.privatePointless(game, player.id) : undefined,
          triviaAnswers: this.publicTriviaAnswers(game),
          memory: game.kind === 'memory'
            ? {
                sequence: game.memorySequences[player.id] ?? game.memorySequence,
                flashMs: MEMORY_FLASH_MS,
                tileCount: MEMORY_TILE_COUNT,
                introMs: MEMORY_INTRO_MS,
                stepOnMs: MEMORY_STEP_ON_MS,
                stepOffMs: MEMORY_STEP_OFF_MS,
              }
            : undefined,
          math: (() => {
            if (game.kind !== 'math') return undefined;
            const mathProgress = game.mathProgress[player.id] ?? 0;
            const view = game.mathViews[player.id]?.[Math.min(mathProgress, game.mathQuestions.length - 1)];
            const question = game.mathQuestions[Math.min(mathProgress, game.mathQuestions.length - 1)];
            if (!view || !question) return undefined;
            return {
              id: question.id,
              prompt: view.prompt,
              options: view.options,
              questionNumber: Math.min(mathProgress + 1, game.mathQuestions.length),
              questionCount: game.mathQuestions.length,
            };
          })(),
          answerFeedback: game.answerFeedback?.[player.id],
          locked: submitted,
          ticTacToe: game.ticTacToe
            ? {
                board: game.ticTacToe.board,
                you: game.ticTacToe.marks[player.id] ?? 'X',
                turn: game.ticTacToe.turnPlayerId ? game.ticTacToe.marks[game.ticTacToe.turnPlayerId] ?? null : null,
                yourTurn: game.ticTacToe.turnPlayerId === player.id,
                turnEndsAt: game.ticTacToe.turnEndsAt,
                winner: game.ticTacToe.winnerId ? game.ticTacToe.marks[game.ticTacToe.winnerId] ?? null : null,
                draw: game.ticTacToe.draw,
                resultMessage: game.ticTacToe.draw
                  ? 'Draw! Both survive'
                  : game.ticTacToe.winnerId
                    ? game.ticTacToe.winnerId === player.id
                      ? 'You win!'
                      : 'You lose'
                    : undefined,
              }
            : undefined,
          splitOrSteal: game.splitOrSteal
            ? {
                youChose: game.splitOrSteal.choices[player.id] ?? null,
                opponentChose: game.splitOrSteal.revealed
                  ? game.splitOrSteal.choices[game.playerIds.find((id) => id !== player.id) ?? ''] ?? null
                  : null,
                revealed: game.splitOrSteal.revealed,
                endsAt: game.splitOrSteal.endsAt,
                draw: game.splitOrSteal.draw,
                bothLose: game.splitOrSteal.bothLose,
                winnerId: game.splitOrSteal.winnerId,
                resultMessage: !game.splitOrSteal.revealed
                  ? undefined
                  : game.splitOrSteal.draw
                    ? 'Both Trust! You both survive.'
                    : game.splitOrSteal.bothLose
                      ? 'Both Trick! You both lose a life.'
                      : game.splitOrSteal.winnerId === player.id
                        ? 'You Trick! Opponent loses a life.'
                        : 'They Tricked! You lose a life.',
              }
            : undefined,
          connectFour: game.connectFour
            ? {
                board: game.connectFour.board,
                you: game.connectFour.discs[player.id] ?? 'R',
                turnPlayerId: game.connectFour.turnPlayerId,
                yourTurn: game.connectFour.turnPlayerId === player.id,
                turnEndsAt: game.connectFour.turnEndsAt,
                winnerId: game.connectFour.winnerId,
                draw: game.connectFour.draw,
                resultMessage: game.connectFour.draw
                  ? 'Draw! Both survive'
                  : game.connectFour.winnerId
                    ? game.connectFour.winnerId === player.id
                      ? 'You win!'
                      : 'You lose'
                    : undefined,
              }
            : undefined,
          rps: game.rps
            ? {
                round: game.rps.round,
                maxRounds: RPS_MAX_ROUNDS,
                scores: { ...game.rps.scores },
                youScore: game.rps.scores[player.id] ?? 0,
                opponentScore: game.rps.scores[game.playerIds.find((id) => id !== player.id) ?? ''] ?? 0,
                youThrow: game.rps.revealed ? game.rps.lastThrows[player.id] ?? null : game.rps.throws[player.id] ?? null,
                opponentThrow: game.rps.revealed
                  ? game.rps.lastThrows[game.playerIds.find((id) => id !== player.id) ?? ''] ?? null
                  : null,
                revealed: game.rps.revealed,
                endsAt: game.rps.endsAt,
                winnerId: game.rps.winnerId,
                draw: game.rps.draw,
                resultMessage: game.rps.draw
                  ? 'Draw! Both survive'
                  : game.rps.winnerId
                    ? game.rps.winnerId === player.id
                      ? 'You win!'
                      : 'You lose'
                    : game.rps.revealed
                      ? 'Reveal!'
                      : undefined,
              }
            : undefined,
          higherLower: (() => {
            if (game.kind !== 'higher_lower') return undefined;
            const hlProgress = game.higherLowerProgress[player.id] ?? 0;
            const question = game.higherLowerQuestions[Math.min(hlProgress, game.higherLowerQuestions.length - 1)];
            if (!question) return undefined;
            return {
              id: question.id,
              prompt: question.prompt,
              left: question.left,
              right: question.right,
              questionNumber: Math.min(hlProgress + 1, game.higherLowerQuestions.length),
              questionCount: game.higherLowerQuestions.length,
              hint: player.usedEdgeThisGame ? question.hint : undefined,
            };
          })(),
          hexTap: game.hexTap
            ? {
                schedule: game.hexTap.schedule,
                score: game.hexTap.scores[player.id] ?? 0,
                durationMs: game.durationMs,
                startedAt: game.playStartsAt,
                locked: Boolean(game.submitted[player.id] || game.hexTap.finished),
                winnerId: game.hexTap.winnerId ?? null,
                draw: Boolean(game.hexTap.draw),
                resultMessage: game.hexTap.finished
                  ? game.mode === 'solo'
                    ? hexTapSoloPassed(game.hexTap.scores[player.id] ?? 0)
                      ? `You hit ${game.hexTap.scores[player.id] ?? 0}!`
                      : `Need ${HEX_TAP_SOLO_PASS} taps`
                    : game.mode === 'brawl' || game.mode === 'ffa'
                      ? hexTapBrawlMessage(game.hexTap.scores, game.playerIds, player.id)
                      : game.hexTap.draw
                        ? 'Draw! Both survive'
                        : game.hexTap.winnerId === player.id
                          ? 'You won!'
                          : 'You lose'
                  : undefined,
              }
            : undefined,
          hotPotato: game.hotPotato
            ? {
                holderId: game.hotPotato.holderId,
                holderName: this.playerById(game.hotPotato.holderId)?.name ?? 'Player',
                youHold: game.hotPotato.holderId === player.id,
                targets: game.playerIds
                  .filter((id) => id !== player.id)
                  .map((id) => ({ id, name: this.playerById(id)?.name ?? 'Player' })),
                players: game.playerIds.map((id) => ({ id, name: this.playerById(id)?.name ?? 'Player' })),
                canPass: game.hotPotato.holderId === player.id && !game.hotPotato.exploding && canPassHotPotato(now, game.hotPotato.lastPassAt, this.scaledMs(HOT_POTATO_PASS_COOLDOWN_MS)),
                passReadyAt: hotPotatoPassReadyAt(game.hotPotato.lastPassAt, this.scaledMs(HOT_POTATO_PASS_COOLDOWN_MS)),
                exploding: game.hotPotato.exploding,
                loserId: game.hotPotato.loserId,
                endsAt: game.hotPotato.explodeAt,
                lastPasserId: game.hotPotato.lastPasserId ?? null,
                lastPasserName: game.hotPotato.lastPasserId ? this.playerById(game.hotPotato.lastPasserId)?.name ?? 'Player' : null,
                passCount: game.hotPotato.passCount ?? 0,
              }
            : undefined,
          speedTap: game.speedTap
            ? {
                taps: game.speedTap.taps[player.id] ?? 0,
                endsAt: game.speedTap.endsAt,
                durationMs: this.scaledMs(SPEED_TAP_MS),
                locked: Boolean(game.submitted[player.id]),
              }
            : undefined,
          cutTheWire: this.privateCutTheWire(game, player.id),
          hexSnipe: this.privateHexSnipe(game, player.id),
          wordle: this.privateWordle(game, player.id),
          cardHigherLower: game.cardHigherLower
            ? {
                face: publicCard(game.cardHigherLower.face),
                next: game.cardHigherLower.phase === 'reveal' || game.cardHigherLower.phase === 'done'
                  ? (game.cardHigherLower.lastCard ? publicCard(game.cardHigherLower.lastCard) : null)
                  : null,
                flipNumber: Math.min(game.cardHigherLower.flipIndex + 1, game.cardHigherLower.flipCount),
                flipCount: game.cardHigherLower.flipCount,
                phase: game.cardHigherLower.phase,
                flipEndsAt: game.cardHigherLower.flipEndsAt,
                revealUntil: game.cardHigherLower.revealUntil,
                youGuess: game.cardHigherLower.guesses[player.id] ?? null,
                locked: Boolean(game.cardHigherLower.guesses[player.id]) || game.cardHigherLower.phase !== 'answer',
                scores: { ...game.cardHigherLower.scores },
                yourScore: game.cardHigherLower.scores[player.id] ?? 0,
                lastResult: game.cardHigherLower.lastResults[player.id] ?? null,
                resultMessage: this.cardHigherLowerMessage(game, player.id),
                rankHint: '2 low · Ace high',
              }
            : undefined,
          blindClock: this.publicBlindClock(game),
          quickDraw: game.quickDraw
            ? {
                scores: { ...game.quickDraw.taps },
                youScore: game.quickDraw.taps[player.id] ?? 0,
                taps: game.quickDraw.taps[player.id] ?? 0,
                goAt: game.quickDraw.goAt,
                endsAt: game.quickDraw.endsAt,
                unlockAt: quickDrawUnlockAt(
                  game.quickDraw.goAt,
                  game.quickDraw.penalties[player.id] ?? 0,
                  this.scaledMs(QUICK_DRAW_PENALTY_MS),
                ),
                penaltyMs: this.scaledMs(QUICK_DRAW_PENALTY_MS),
                startedAt: game.startedAt,
                phase: game.quickDraw.finished || now >= game.quickDraw.endsAt
                  ? 'done'
                  : now >= game.quickDraw.goAt
                    ? 'tap'
                    : 'wait',
                penaltyCount: game.quickDraw.penalties[player.id] ?? 0,
                target: game.mode === 'solo' ? QUICK_DRAW_SOLO_TARGET : null,
                locked: Boolean(game.submitted[player.id]),
                winnerId: game.quickDraw.winnerId,
                draw: game.quickDraw.draw,
                resultMessage: game.quickDraw.finished
                  ? game.mode === 'solo'
                    ? quickDrawSoloPassed(game.quickDraw.taps[player.id] ?? 0)
                      ? `You hit ${game.quickDraw.taps[player.id] ?? 0} taps!`
                      : `Need ${QUICK_DRAW_SOLO_TARGET} taps`
                    : game.quickDraw.draw
                      ? 'Tie!'
                      : game.quickDraw.winnerId === player.id
                        ? 'You won the sprint!'
                        : 'Sprint over'
                  : (game.quickDraw.penalties[player.id] ?? 0) > 0
                    && now < quickDrawUnlockAt(
                      game.quickDraw.goAt,
                      game.quickDraw.penalties[player.id] ?? 0,
                      this.scaledMs(QUICK_DRAW_PENALTY_MS),
                    )
                    ? 'False start! -1 per early tap, +2s delay'
                    : undefined,
              }
            : undefined,
          reactionDelayMs: game.kind === 'reaction' ? game.reactionDelayMs : undefined,
          edgeActive: player.usedEdgeThisGame,
          durationMs: game.durationMs,
          remainingMs: Math.max(0, game.playStartsAt + game.durationMs - now),
          readyMs: game.readyMs,
          readyEndsAt: game.readyEndsAt,
          playStartsAt: game.playStartsAt,
          rules: GAME_RULES[game.kind],
          title: GAME_TITLES[game.kind],
          speedNote: speedTieBreakNote(game.kind, game.mode),
        },
      };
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
    const guessNearest = kind === 'guess_nearest' ? pickGuessNearest(this.rng, this.usedGuessNearestIds) : null;
    if (guessNearest) this.usedGuessNearestIds.add(guessNearest.id);
    const pointlessCategory = kind === 'pointless' ? pickPointless(this.rng, this.usedPointlessIds) : null;
    if (pointlessCategory) this.usedPointlessIds.add(pointlessCategory.id);
    const mathQuestions = kind === 'math' ? generateMathSprint(this.rng, 3) : [];
    const higherLowerQuestions: HigherLowerQuestion[] = [];
    if (kind === 'higher_lower') {
      for (let i = 0; i < 4; i++) {
        const question = pickHigherLower(this.rng, this.usedHigherLowerIds);
        this.usedHigherLowerIds.add(question.id);
        higherLowerQuestions.push(question);
      }
    }
    const memorySequence = kind === 'memory' ? generateMemorySequence(this.rng, MEMORY_SEQUENCE_LENGTH) : [];
    const triviaView: MiniGameSession['triviaView'] = {};
    const triviaViews: MiniGameSession['triviaViews'] = {};
    const mathViews: MiniGameSession['mathViews'] = {};
    const memorySequences: MiniGameSession['memorySequences'] = {};
    let anyEdge = false;
    for (const id of playerIds) {
      const player = this.playerById(id)!;
      const edgeActive = !this.isSuddenDeath() && player.edge > 0;
      if (edgeActive) {
        player.edge = 0;
        player.usedEdgeThisGame = true;
        anyEdge = true;
      }
      triviaViews[id] = triviaQuestions.map((question) =>
        edgeActive
          ? applyEdgeToTrivia(question, this.rng)
          : { prompt: question.prompt, options: [...question.options], answer: question.answer },
      );
      if (triviaViews[id][0]) triviaView[id] = triviaViews[id][0]!;
      mathViews[id] = mathQuestions.map((question) =>
        edgeActive
          ? applyEdgeToMath(question, this.rng)
          : { prompt: question.prompt, options: [...question.options], answer: question.answer },
      );
      if (kind === 'memory') {
        const length = memorySequenceLength({
          edgeActive,
          round: this.round,
          suddenDeath: this.isSuddenDeath(),
        });
        memorySequences[id] = memorySequence.slice(0, length);
      }
    }
    this.recentMiniGameKinds = rememberMiniGameKind(
      this.recentMiniGameKinds,
      kind,
      mode === 'brawl' || mode === 'ffa' ? this.brawlPool().length : this.duelPool().length,
    );
    incrementMiniGamePlayCounts(this.miniGamePlayCounts, playerIds, kind);
    const durationMs =
      kind === 'precision' ? PRECISION_MS
        : kind === 'trivia' ? TRIVIA_MS
          : kind === 'estimate' ? ESTIMATE_MS
            : kind === 'guess_nearest' ? GUESS_NEAREST_MS
            : kind === 'pointless' ? POINTLESS_MS
            : kind === 'blind' ? BLIND_DURATION_MS
              : kind === 'memory' ? MEMORY_DURATION_MS
                : kind === 'math' ? (anyEdge ? MATH_EDGE_MS : MATH_MS)
                  : kind === 'higher_lower' ? HIGHER_LOWER_MS
                    : kind === 'card_higher_lower' ? CARD_HL_DURATION_MS
                    : kind === 'tic_tac_toe' || kind === 'connect_four' ? BOARD_GAME_MS
                      : kind === 'split_or_steal' ? SPLIT_OR_STEAL_MS
                        : kind === 'rps' ? (RPS_THROW_MS + 1600) * RPS_MAX_ROUNDS
                          : kind === 'reaction' ? REACTION_MS
                            : kind === 'hex_tap' ? HEX_TAP_MS + 2500
                              : kind === 'quick_draw' ? QUICK_DRAW_DURATION_MS
                                : kind === 'hot_potato' ? HOT_POTATO_MS
                                  : kind === 'speed_tap' ? SPEED_TAP_MS + 1500
                                    : kind === 'cut_the_wire' ? CUT_THE_WIRE_MS
                                      : kind === 'hex_snipe' ? HEX_SNIPE_MS
                                        : kind === 'wordle' ? WORDLE_MS + WORDLE_REVEAL_MS
                                          : FALLBACK_MINIGAME_MS;
    const readyMs = this.presentationPacing ? this.scaledMs(TAP_TO_START_MS) : 0;
    const readyEndsAt = now + readyMs;
    const seatedIds = [...playerIds].sort();
    return {
      id: randomUUID(),
      kind,
      mode,
      playerIds: seatedIds,
      vsComputer: mode === 'solo' && (kind === 'tic_tac_toe' || kind === 'connect_four'),
      hex,
      trivia: triviaQuestions[0] ?? null,
      triviaQuestions,
      triviaView,
      triviaViews,
      triviaProgress: {},
      triviaCorrect: {},
      triviaElapsed: {},
      estimate: estimate ?? (guessNearest
        ? { id: guessNearest.id, prompt: guessNearest.prompt, answer: guessNearest.answer, unit: guessNearest.unit, tolerance: guessNearest.tolerance }
        : null),
      estimateGuesses: {},
      guessNearest,
      guessNearestBotAt: Object.fromEntries(
        playerIds
          .filter((id) => this.playerById(id)?.isBot)
          .map((id) => [id, readyEndsAt + 2400 + this.rng.int(5200)]),
      ),
      pointless: pointlessCategory
        ? {
            category: pointlessCategory,
            drafts: {},
            answers: {},
            botAt: Object.fromEntries(
              playerIds
                .filter((id) => this.playerById(id)?.isBot)
                .map((id) => [id, readyEndsAt + 2800 + this.rng.int(6400)]),
            ),
            revealStartedAt: null,
            revealUntil: null,
          }
        : null,
      memorySequence,
      memorySequences,
      memoryTaps: {},
      memoryCorrect: {},
      memoryElapsed: {},
      mathQuestions,
      mathViews,
      mathProgress: {},
      mathCorrect: {},
      mathElapsed: {},
      higherLowerQuestions,
      higherLowerProgress: {},
      higherLowerCorrect: {},
      higherLowerElapsed: {},
      ticTacToe: kind === 'tic_tac_toe' ? this.createTicTacToeState(mode === 'solo' ? [...seatedIds, MYSTERY_COMPUTER_ID] : seatedIds, readyEndsAt) : null,
      splitOrSteal: kind === 'split_or_steal' ? this.createSplitOrStealState(seatedIds, readyEndsAt) : null,
      connectFour: kind === 'connect_four' ? this.createConnectFourState(mode === 'solo' ? [...seatedIds, MYSTERY_COMPUTER_ID] : seatedIds, readyEndsAt) : null,
      rps: kind === 'rps' ? this.createRpsState(seatedIds, readyEndsAt) : null,
      hexTap: kind === 'hex_tap' ? this.createHexTapState(seatedIds) : null,
      quickDraw: kind === 'quick_draw' ? this.createQuickDrawState(seatedIds, readyEndsAt) : null,
      blindClock: kind === 'blind' ? this.createBlindClockState(seatedIds, readyEndsAt, Math.max(1500, Math.round(durationMs * Math.max(this.timerScale, 0.35)))) : null,
      hotPotato: kind === 'hot_potato' ? this.createHotPotatoState(seatedIds, readyEndsAt) : null,
      speedTap: kind === 'speed_tap' ? this.createSpeedTapState(seatedIds, readyEndsAt) : null,
      cardHigherLower: kind === 'card_higher_lower' ? this.createCardHigherLowerState(seatedIds, readyEndsAt, mode) : null,
      cutTheWire: kind === 'cut_the_wire' ? this.createCutTheWireState(seatedIds, readyEndsAt) : null,
      hexSnipe: kind === 'hex_snipe' ? this.createHexSnipeState(seatedIds, readyEndsAt) : null,
      wordle: kind === 'wordle' ? this.createWordleState(seatedIds, readyEndsAt) : null,
      reactionDelayMs: 2000 + this.rng.int(3000),
      startedAt: now,
      durationMs: Math.max(1500, Math.round(durationMs * Math.max(this.timerScale, 0.35))),
      readyMs,
      readyEndsAt,
      playStartsAt: readyEndsAt,
      playStarted: readyMs === 0,
      ready: Object.fromEntries(playerIds.map((id) => [id, Boolean(this.playerById(id)?.isBot)])),
      results: {},
      submitted: {},
      submittedAt: {},
      answerFeedback: {},
      answerRevealUntil: null,
    };
  }

  private createHotPotatoState(playerIds: string[], now: number): NonNullable<MiniGameSession['hotPotato']> {
    const fuseMs = hotPotatoFuseMs(this.rng);
    return {
      holderId: this.rng.pick(playerIds),
      fuseMs,
      explodeAt: now + this.scaledMs(fuseMs),
      lastPassAt: 0,
      exploding: false,
      loserId: null,
      passUnlockSent: true,
      lastPasserId: null,
      passCount: 0,
    };
  }

  private createSpeedTapState(playerIds: string[], now: number): NonNullable<MiniGameSession['speedTap']> {
    return {
      taps: Object.fromEntries(playerIds.map((id) => [id, 0])),
      endsAt: now + this.scaledMs(SPEED_TAP_MS),
    };
  }

  private cardHigherLowerMessage(game: MiniGameSession, playerId: string): string | undefined {
    const state = game.cardHigherLower;
    if (!state) return undefined;
    if (state.phase === 'done') return `Final score ${state.scores[playerId] ?? 0} / ${state.flipCount}`;
    if (state.phase !== 'reveal') {
      return state.guesses[playerId] ? 'Locked in. Waiting for the others…' : 'Will the next card be higher or lower?';
    }
    const result = state.lastResults[playerId];
    if (result === 'push') return 'Same rank. Push - everyone who answered scores.';
    if (result === 'win') return 'Correct! +1';
    if (result === 'miss') return 'No guess. No point this flip.';
    return 'Wrong guess.';
  }

  private createCardHigherLowerState(playerIds: string[], now: number, _mode: MiniGameMode = '1v1'): NonNullable<MiniGameSession['cardHigherLower']> {
    const deck = shuffleDeck(this.rng);
    const face = deck.shift()!;
    return {
      deck,
      face,
      flipIndex: 0,
      flipCount: CARD_HL_FLIPS,
      phase: 'answer',
      flipEndsAt: now + this.scaledMs(CARD_HL_FLIP_MS),
      revealUntil: null,
      guesses: {},
      guessAt: {},
      scores: Object.fromEntries(playerIds.map((id) => [id, 0])),
      answerMs: Object.fromEntries(playerIds.map((id) => [id, 0])),
      lastCard: null,
      lastResults: {},
      botGuessAt: {},
    };
  }

  private createTicTacToeState(playerIds: string[], now: number): NonNullable<MiniGameSession['ticTacToe']> {
    const computer = playerIds.includes(MYSTERY_COMPUTER_ID);
    const human = playerIds.find((id) => id !== MYSTERY_COMPUTER_ID) ?? playerIds[0]!;
    const edged = playerIds.filter((id) => this.playerById(id)?.usedEdgeThisGame);
    const firstId = computer ? human : edged.length === 1 ? edged[0]! : this.rng.pick(playerIds);
    const secondId = playerIds.find((id) => id !== firstId)!;
    return {
      board: emptyTicTacToeBoard(),
      marks: { [firstId]: 'X', [secondId]: 'O' },
      turnPlayerId: firstId,
      turnEndsAt: now + this.turnMs(),
      winnerId: null,
      draw: false,
    };
  }

  private createSplitOrStealState(playerIds: string[], now: number): NonNullable<MiniGameSession['splitOrSteal']> {
    return {
      choices: Object.fromEntries(playerIds.map((id) => [id, null])),
      endsAt: now + this.scaledMs(SPLIT_OR_STEAL_MS),
      revealed: false,
      winnerId: null,
      draw: false,
      bothLose: false,
      revealUntil: null,
    };
  }

  private createConnectFourState(playerIds: string[], now: number): NonNullable<MiniGameSession['connectFour']> {
    const computer = playerIds.includes(MYSTERY_COMPUTER_ID);
    const human = playerIds.find((id) => id !== MYSTERY_COMPUTER_ID) ?? playerIds[0]!;
    const edged = playerIds.filter((id) => this.playerById(id)?.usedEdgeThisGame);
    const firstId = computer ? human : edged.length === 1 ? edged[0]! : this.rng.pick(playerIds);
    const secondId = playerIds.find((id) => id !== firstId)!;
    return {
      board: emptyConnectFourBoard(),
      discs: { [firstId]: 'R', [secondId]: 'Y' },
      turnPlayerId: firstId,
      turnEndsAt: now + this.scaledMs(CONNECT_FOUR_TURN_MS),
      winnerId: null,
      draw: false,
    };
  }

  private createHexTapState(playerIds: string[]): NonNullable<MiniGameSession['hexTap']> {
    return {
      schedule: generateHexTapSchedule(this.rng),
      scores: Object.fromEntries(playerIds.map((id) => [id, 0])),
      tapped: Object.fromEntries(playerIds.map((id) => [id, []])),
      finished: false,
      winnerId: null,
      draw: false,
      revealUntil: null,
    };
  }

  private publicBlindClock(game: MiniGameSession) {
    if (game.kind !== 'blind' || !game.blindClock) return undefined;
    return {
      targetMs: game.blindClock.targetMs,
      startedAt: game.playStartsAt,
      explainUntil: game.blindClock.explainUntil,
      goAt: game.blindClock.goAt,
      countdownStepMs: game.blindClock.countdownStepMs,
      endsAt: game.playStartsAt + game.durationMs,
    };
  }

  private createBlindClockState(
    playerIds: string[],
    now: number,
    durationMs: number,
  ): NonNullable<MiniGameSession['blindClock']> {
    const explainMs = Math.max(400, Math.round(durationMs * (BLIND_EXPLAIN_MS / BLIND_DURATION_MS)));
    const countdownMs = Math.max(300, Math.round(durationMs * (BLIND_COUNTDOWN_MS / BLIND_DURATION_MS)));
    const explainUntil = now + explainMs;
    const goAt = explainUntil + countdownMs;
    return {
      targetMs: BLIND_TARGET_MS,
      explainUntil,
      goAt,
      countdownStepMs: Math.max(100, Math.round(countdownMs / 3)),
      botStopMs: Object.fromEntries(
        playerIds
          .filter((id) => this.playerById(id)?.isBot)
          .map((id) => [id, 6400 + this.rng.int(1200)]),
      ),
    };
  }

  private createQuickDrawState(playerIds: string[], now: number): NonNullable<MiniGameSession['quickDraw']> {
    const delayMs = quickDrawDelayMs(this.rng);
    const goAt = now + this.scaledMs(delayMs);
    return {
      delayMs,
      goAt,
      endsAt: goAt + this.scaledMs(QUICK_DRAW_SPRINT_MS),
      taps: Object.fromEntries(playerIds.map((id) => [id, 0])),
      penalties: Object.fromEntries(playerIds.map((id) => [id, 0])),
      finished: false,
      winnerId: null,
      draw: false,
      revealUntil: null,
    };
  }

  private createRpsState(playerIds: string[], now: number): NonNullable<MiniGameSession['rps']> {
    return {
      throws: Object.fromEntries(playerIds.map((id) => [id, null])),
      scores: Object.fromEntries(playerIds.map((id) => [id, 0])),
      round: 1,
      endsAt: now + this.scaledMs(RPS_THROW_MS),
      revealed: false,
      winnerId: null,
      draw: false,
      revealUntil: null,
      lastThrows: Object.fromEntries(playerIds.map((id) => [id, null])),
    };
  }

  private createCutTheWireState(playerIds: string[], now: number): NonNullable<MiniGameSession['cutTheWire']> {
    const round = createCutTheWireRound(playerIds, this.rng);
    return {
      wires: round.wires,
      liveIndex: round.liveIndex,
      turnOrder: round.turnOrder,
      turnIndex: 0,
      turnEndsAt: now + this.scaledMs(CUT_THE_WIRE_TURN_MS),
      exploding: false,
      loserId: null,
      lastCutIndex: null,
      lastCutById: null,
      revealUntil: null,
    };
  }

  private createHexSnipeState(playerIds: string[], now: number): NonNullable<MiniGameSession['hexSnipe']> {
    return {
      phase: 'hide',
      phaseEndsAt: now + this.scaledMs(HEX_SNIPE_HIDE_MS),
      hides: Object.fromEntries(playerIds.map((id) => [id, []])),
      hideLocked: Object.fromEntries(playerIds.map((id) => [id, false])),
      hideLockedAt: {},
      shots: Object.fromEntries(playerIds.map((id) => [id, []])),
      fireLocked: Object.fromEntries(playerIds.map((id) => [id, false])),
      fireLockedAt: {},
      hits: Object.fromEntries(playerIds.map((id) => [id, 0])),
      winnerId: null,
      draw: false,
      revealUntil: null,
      hideStartedAt: now,
      fireStartedAt: null,
    };
  }

  private createWordleState(playerIds: string[], now: number): NonNullable<MiniGameSession['wordle']> {
    return {
      secret: (() => {
        const secret = createWordleSecret(this.rng, [...this.usedWordleSecrets]);
        this.usedWordleSecrets.add(secret);
        return secret;
      })(),
      endsAt: now + this.scaledMs(WORDLE_MS),
      guesses: Object.fromEntries(playerIds.map((id) => [id, []])),
      solved: Object.fromEntries(playerIds.map((id) => [id, false])),
      solvedAt: {},
      revealed: false,
      winnerId: null,
      loserId: null,
      draw: false,
      revealUntil: null,
      botGuessAt: {},
    };
  }

  private publicCutTheWire(game: MiniGameSession) {
    const state = game.cutTheWire;
    if (!state) return undefined;
    const turnPlayerId = state.exploding ? null : currentCutTheWirePlayer(state.turnOrder, state.turnIndex);
    return {
      wires: state.wires.map((wire) => ({
        index: wire.index,
        colorId: wire.colorId,
        name: wire.name,
        fill: wire.fill,
        ink: wire.ink,
        cut: wire.cut,
        sparking: Boolean(state.exploding && wire.index === state.liveIndex),
      })),
      turnPlayerId,
      turnPlayerName: turnPlayerId ? this.playerById(turnPlayerId)?.name ?? 'Player' : null,
      turnEndsAt: state.turnEndsAt,
      exploding: state.exploding,
      loserId: state.loserId,
      lastCutIndex: state.lastCutIndex,
      lastCutByName: state.lastCutById ? this.playerById(state.lastCutById)?.name ?? 'Player' : null,
    };
  }

  private publicHexSnipe(game: MiniGameSession) {
    const state = game.hexSnipe;
    if (!state) return undefined;
    const revealed = state.phase === 'reveal';
    return {
      phase: state.phase,
      endsAt: state.phaseEndsAt,
      locked: Object.fromEntries(game.playerIds.map((id) => [
        id,
        state.phase === 'hide' ? Boolean(state.hideLocked[id]) : Boolean(state.fireLocked[id]),
      ])),
      revealed,
      boards: revealed
        ? Object.fromEntries(game.playerIds.map((id) => {
            const opponentId = game.playerIds.find((other) => other !== id) ?? id;
            return [id, {
              tokens: [...(state.hides[id] ?? [])],
              shots: [...(state.shots[opponentId] ?? [])],
              hits: state.hits[opponentId] ?? 0,
            }];
          }))
        : undefined,
      hits: revealed ? { ...state.hits } : undefined,
      winnerId: state.winnerId,
      draw: state.draw,
    };
  }

  private publicWordle(game: MiniGameSession) {
    const state = game.wordle;
    if (!state) return undefined;
    return {
      endsAt: state.endsAt,
      revealed: state.revealed,
      secret: state.revealed ? state.secret : null,
      playerCount: game.playerIds.length,
      solvedCount: game.playerIds.filter((id) => state.solved[id]).length,
      boards: Object.fromEntries(game.playerIds.map((id) => {
        const guesses = state.guesses[id] ?? [];
        const tiles: Array<Array<WordleTile | null>> = Array.from({ length: WORDLE_MAX_GUESSES }, (_, row) => {
          const guess = guesses[row];
          return guess ? [...guess.tiles] : [null, null, null, null];
        });
        return [id, {
          tiles,
          solved: Boolean(state.solved[id]),
          guessCount: guesses.length,
        }];
      })),
      winnerId: state.winnerId,
      loserId: state.loserId,
      draw: state.draw,
    };
  }

  private privateCutTheWire(game: MiniGameSession, playerId: string) {
    const pub = this.publicCutTheWire(game);
    if (!pub) return undefined;
    return {
      wires: pub.wires,
      yourTurn: pub.turnPlayerId === playerId && !pub.exploding,
      turnPlayerId: pub.turnPlayerId,
      turnPlayerName: pub.turnPlayerName,
      turnEndsAt: pub.turnEndsAt,
      exploding: pub.exploding,
      loserId: pub.loserId,
      lastCutName: pub.lastCutByName,
      resultMessage: pub.exploding
        ? pub.loserId === playerId
          ? 'You cut the live wire!'
          : `${this.playerById(pub.loserId ?? '')?.name ?? 'Someone'} cut the live wire.`
        : undefined,
    };
  }

  private privateHexSnipe(game: MiniGameSession, playerId: string) {
    const state = game.hexSnipe;
    if (!state) return undefined;
    const opponentId = game.playerIds.find((id) => id !== playerId) ?? playerId;
    const revealed = state.phase === 'reveal';
    return {
      phase: state.phase,
      endsAt: state.phaseEndsAt,
      yourTokens: [...(state.hides[playerId] ?? [])],
      yourShots: [...(state.shots[playerId] ?? [])],
      hideLocked: Boolean(state.hideLocked[playerId]),
      fireLocked: Boolean(state.fireLocked[playerId]),
      opponentHideLocked: Boolean(state.hideLocked[opponentId]),
      opponentFireLocked: Boolean(state.fireLocked[opponentId]),
      revealed,
      yourBoard: revealed
        ? {
            tokens: [...(state.hides[playerId] ?? [])],
            incomingShots: [...(state.shots[opponentId] ?? [])],
            hitsTaken: state.hits[opponentId] ?? 0,
          }
        : undefined,
      opponentBoard: revealed
        ? {
            tokens: [...(state.hides[opponentId] ?? [])],
            yourShots: [...(state.shots[playerId] ?? [])],
            hits: state.hits[playerId] ?? 0,
          }
        : undefined,
      yourHits: revealed ? state.hits[playerId] ?? 0 : 0,
      opponentHits: revealed ? state.hits[opponentId] ?? 0 : 0,
      winnerId: state.winnerId,
      draw: state.draw,
      resultMessage: !revealed
        ? undefined
        : state.draw
          ? 'Draw! Both survive'
          : state.winnerId === playerId
            ? 'You win!'
            : 'You lose',
    };
  }

  private privateWordle(game: MiniGameSession, playerId: string) {
    const state = game.wordle;
    if (!state) return undefined;
    const guesses = state.guesses[playerId] ?? [];
    return {
      guesses: guesses.map((guess) => ({ word: guess.word, tiles: [...guess.tiles] })),
      current: '',
      solved: Boolean(state.solved[playerId]),
      locked: Boolean(state.solved[playerId] || guesses.length >= WORDLE_MAX_GUESSES || state.revealed),
      endsAt: state.endsAt,
      revealed: state.revealed,
      secret: state.revealed ? state.secret : null,
      keys: wordleKeyboardState(guesses),
      solvedCount: game.playerIds.filter((id) => state.solved[id]).length,
      playerCount: game.playerIds.length,
      resultMessage: !state.revealed
        ? state.solved[playerId]
          ? 'SOLVED! Waiting for the others…'
          : undefined
        : game.mode === '1v1'
          ? state.draw
            ? 'Draw! Both survive'
            : state.winnerId === playerId
              ? 'You win!'
              : 'You lose'
          : state.loserId === playerId
            ? 'Last to solve. You lose a life.'
            : 'Safe!',
    };
  }

  private publicMiniGamePrompt(game: MiniGameSession, now = this.liveNow()): string | undefined {
    if (game.kind === 'trivia') return game.triviaQuestions[0]?.prompt;
    if (game.kind === 'estimate' || game.kind === 'guess_nearest') return game.estimate?.prompt ?? game.guessNearest?.prompt;
    if (game.kind === 'pointless') return game.pointless?.category.prompt;
    if (game.kind === 'math') return game.mathQuestions[0]?.prompt;
    if (game.kind === 'higher_lower') return game.higherLowerQuestions[0]?.prompt;
    if (game.kind === 'split_or_steal') return game.splitOrSteal?.revealed ? `${GAME_TITLES.split_or_steal} reveal` : GAME_TITLES.split_or_steal;
    if (game.kind === 'rps') return `Rock Paper Scissors · Round ${game.rps?.round ?? 1}`;
    if (game.kind === 'connect_four') return GAME_TITLES.connect_four;
    if (game.kind === 'tic_tac_toe') return 'Tic-Tac-Toe';
    if (game.kind === 'hex_tap') return 'Hex Tap';
    if (game.kind === 'quick_draw') return game.quickDraw && now >= game.quickDraw.goAt ? 'TAP!' : 'WAIT...';
    if (game.kind === 'hot_potato') {
      const holder = game.hotPotato ? this.playerById(game.hotPotato.holderId)?.name : null;
      return holder ? `Hot Potato · ${holder} holds the bomb` : 'Hot Potato Bomb';
    }
    if (game.kind === 'speed_tap') return 'Speed Tap Race';
    if (game.kind === 'card_higher_lower') return game.cardHigherLower ? `Higher or Lower · ${cardLabel(game.cardHigherLower.face)}` : 'Higher or Lower';
    if (game.kind === 'cut_the_wire') {
      if (game.cutTheWire?.exploding) return 'BOOM!';
      const turnId = game.cutTheWire ? currentCutTheWirePlayer(game.cutTheWire.turnOrder, game.cutTheWire.turnIndex) : null;
      const name = turnId ? this.playerById(turnId)?.name : null;
      return name ? `Cut the Wire · ${name} to cut` : 'Cut the Wire';
    }
    if (game.kind === 'hex_snipe') {
      if (game.hexSnipe?.phase === 'reveal') return 'Hex Snipe reveal';
      if (game.hexSnipe?.phase === 'fire') return 'Hex Snipe · Fire';
      return 'Hex Snipe · Hide';
    }
    if (game.kind === 'wordle') return game.wordle?.revealed ? `${GAME_TITLES.wordle} · ${game.wordle.secret}` : GAME_TITLES.wordle;
    if (game.kind === 'blind') {
      const clock = this.publicBlindClock(game);
      if (!clock) return 'Blind Clock';
      if (now < game.playStartsAt || now < clock.explainUntil) return 'Blind Clock';
      if (now < clock.goAt) {
        const span = Math.max(1, clock.goAt - clock.explainUntil);
        const step = span / 3;
        const index = Math.min(2, Math.floor((now - clock.explainUntil) / step));
        return String(3 - index);
      }
      return now < clock.goAt + 800 ? 'GO!' : 'Clock running';
    }
    return GAME_TITLES[game.kind];
  }

  private publicMiniGameProgress(game: MiniGameSession): string | undefined {
    if (game.kind === 'trivia') {
      const done = game.playerIds.filter((id) => game.submitted[id]).length;
      return `${done}/${game.playerIds.length} answered`;
    }
    if (game.kind === 'tic_tac_toe' && game.ticTacToe) {
      if (game.ticTacToe.draw) return 'Draw';
      if (game.ticTacToe.winnerId) return `${this.playerById(game.ticTacToe.winnerId)?.name ?? 'Player'} wins`;
      const turnName = game.ticTacToe.turnPlayerId ? this.playerById(game.ticTacToe.turnPlayerId)?.name : null;
      return turnName ? `${turnName} to move` : `${game.playerIds.filter((id) => game.submitted[id]).length}/${game.playerIds.length} ready`;
    }
    if (game.kind === 'connect_four' && game.connectFour) {
      if (game.connectFour.draw) return 'Draw';
      if (game.connectFour.winnerId) return `${this.playerById(game.connectFour.winnerId)?.name ?? 'Player'} wins`;
      const turnName = game.connectFour.turnPlayerId ? this.playerById(game.connectFour.turnPlayerId)?.name : null;
      return turnName ? `${turnName} to move` : `${game.playerIds.filter((id) => game.submitted[id]).length}/${game.playerIds.length} ready`;
    }
    if (game.kind === 'rps' && game.rps) {
      return game.playerIds.map((id) => `${this.playerById(id)?.name ?? 'Player'} ${game.rps!.scores[id] ?? 0}`).join(' · ');
    }
    if (game.kind === 'quick_draw' && game.quickDraw) {
      return game.playerIds.map((id) => `${this.playerById(id)?.name ?? 'Player'} ${game.quickDraw!.taps[id] ?? 0}`).join(' · ');
    }
    if (game.kind === 'hex_tap' && game.hexTap) {
      const scores = game.playerIds.map((id) => `${this.playerById(id)?.name ?? 'Player'} ${game.hexTap!.scores[id] ?? 0}`).join(' · ');
      if (!game.hexTap.finished) return scores;
      return game.hexTap.draw ? `${scores} · Draw` : scores;
    }
    if (game.kind === 'split_or_steal' && game.splitOrSteal?.revealed) {
      return game.playerIds
        .map((id) => `${this.playerById(id)?.name ?? 'Player'}: ${trustOrTrickChoiceLabel(game.splitOrSteal!.choices[id])}`)
        .join(' · ');
    }
    if (game.kind === 'cut_the_wire' && game.cutTheWire) {
      if (game.cutTheWire.exploding) {
        return `${this.playerById(game.cutTheWire.loserId ?? '')?.name ?? 'Player'} cut the live wire`;
      }
      const turnId = currentCutTheWirePlayer(game.cutTheWire.turnOrder, game.cutTheWire.turnIndex);
      return `${this.playerById(turnId ?? '')?.name ?? 'Player'} to cut`;
    }
    if (game.kind === 'hex_snipe' && game.hexSnipe) {
      if (game.hexSnipe.phase === 'reveal') {
        return game.playerIds.map((id) => `${this.playerById(id)?.name ?? 'Player'} ${game.hexSnipe!.hits[id] ?? 0} hits`).join(' · ');
      }
      const locked = game.playerIds.filter((id) => game.hexSnipe!.phase === 'hide' ? game.hexSnipe!.hideLocked[id] : game.hexSnipe!.fireLocked[id]).length;
      return `${locked}/${game.playerIds.length} locked in`;
    }
    if (game.kind === 'wordle' && game.wordle) {
      if (game.wordle.revealed) return `Word was ${game.wordle.secret}`;
      return `${game.playerIds.filter((id) => game.wordle!.solved[id]).length}/${game.playerIds.length} solved`;
    }
    const locked = game.playerIds.filter((id) => game.submitted[id] || (game.kind === 'rps' && game.rps?.throws[id]) || (game.kind === 'split_or_steal' && game.splitOrSteal?.choices[id])).length;
    return `${locked}/${game.playerIds.length} ready`;
  }

  private duelEvent(
    game: MiniGameSession,
    a: InternalPlayer,
    b: InternalPlayer,
    result: { draw: boolean; winnerId: string | null; loserIds: string[]; shielded: Record<string, boolean> },
  ): DamageEvent {
    const sides = [a, b].map((player) => {
      const lost = result.loserIds.includes(player.id);
      const shielded = Boolean(result.shielded[player.id]);
      return {
        playerId: player.id,
        name: player.name,
        avatar: player.avatar,
        outcome: result.draw ? 'draw' as const : result.winnerId === player.id ? 'win' as const : shielded ? 'shielded' as const : lost ? 'lose' as const : 'draw' as const,
        livesLost: lost && !shielded ? 1 : 0,
      };
    });
    const duel: DuelCard = { gameKind: game.kind, draw: result.draw, sides };
    const text = result.draw
      ? `${a.name} and ${b.name} drew.`
      : result.winnerId
        ? `${this.playerById(result.winnerId)?.name ?? 'Winner'} won the duel.`
        : `${a.name} and ${b.name} both lost a life.`;
    return { ...this.event('duel', text), duel };
  }

  private pickDuelKind(participantIds: string[]): MiniGameKind {
    return pickRotatingKind(
      this.rng,
      this.duelPool(),
      this.recentMiniGameKinds,
      effectiveMiniGameWeights('duel', participantIds, this.miniGamePlayCounts),
    );
  }

  private pickBrawlKind(participantIds: string[], centreClash = false): MiniGameKind {
    const pool = centreClash
      ? this.brawlPool().filter((kind) => kind !== 'cut_the_wire' && kind !== 'wordle')
      : this.brawlPool();
    return pickRotatingKind(
      this.rng,
      pool.length > 0 ? pool : this.brawlPool(),
      this.recentMiniGameKinds,
      effectiveMiniGameWeights('brawl', participantIds, this.miniGamePlayCounts),
    );
  }

  private pickSoloKind(): MiniGameKind {
    return pickRotatingKind(this.rng, this.soloPool(), this.recentMiniGameKinds, miniGameWeightsFor('solo'));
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
      guessNearestGuess?: number;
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
    if (game.kind === 'guess_nearest') {
      const guess = payload.guessNearestGuess ?? payload.estimateGuess;
      if (!game.guessNearest || typeof guess !== 'number' || !Number.isFinite(guess)) return -9999;
      const error = guessNearestEffectiveError(guess, game.guessNearest.answer, player.usedEdgeThisGame);
      return 1_000_000 - error * 1000;
    }
    if (game.kind === 'trivia') {
      const view = game.triviaView[player.id];
      const elapsed = clamp(roundMs(payload.elapsedMs ?? TRIVIA_MS), 0, TRIVIA_MS);
      if (!view || payload.triviaIndex !== view.answer) return 0;
      return 100000 - elapsed;
    }
    if (game.kind === 'blind') {
      const elapsed = clamp(roundMs(payload.elapsedMs ?? 0), 0, BLIND_DURATION_MS);
      const buffer = player.usedEdgeThisGame ? 250 : 0;
      const delta = Math.max(0, Math.abs(elapsed - 7000) - buffer);
      return 10000 - delta;
    }
    if (payload.falseStart) return -1;
    const reaction = clamp(roundMs(payload.reactionMs ?? 5000), 0, 10_000);
    return 10000 - reaction;
  }

  private isCorrectnessMiniGame(kind: MiniGameSession['kind']): boolean {
    return kind === 'trivia' || kind === 'memory' || kind === 'math' || kind === 'higher_lower' || kind === 'reaction';
  }

  private contestAnsweredCorrectly(game: MiniGameSession, player: InternalPlayer): boolean {
    if (game.noShows?.includes(player.id)) return false;
    if (game.kind === 'trivia') {
      return game.triviaQuestions.length > 0 && (game.triviaCorrect[player.id] ?? 0) >= game.triviaQuestions.length;
    }
    if (game.kind === 'memory') {
      const sequence = game.memorySequences[player.id] ?? game.memorySequence;
      return sequence.length > 0 && (game.memoryCorrect[player.id] ?? 0) >= sequence.length;
    }
    if (game.kind === 'math') {
      return game.mathQuestions.length > 0 && (game.mathCorrect[player.id] ?? 0) >= game.mathQuestions.length;
    }
    if (game.kind === 'higher_lower') {
      return game.higherLowerQuestions.length > 0 && (game.higherLowerCorrect[player.id] ?? 0) >= game.higherLowerQuestions.length;
    }
    if (game.kind === 'reaction') return (game.results[player.id] ?? -1) !== -1;
    return true;
  }

  private brawlContestLosers(
    game: MiniGameSession,
    eligible: InternalPlayer[],
    compare: (a: string, b: string) => number,
    noShow: (id: string) => boolean,
    last: InternalPlayer | undefined,
  ): InternalPlayer[] {
    if (eligible.length < 2) return [];
    if (game.kind === 'hot_potato') {
      const loserId = game.hotPotato?.loserId;
      return loserId ? eligible.filter((player) => player.id === loserId) : [];
    }
    if (game.kind === 'cut_the_wire') {
      const loserId = game.cutTheWire?.loserId;
      return loserId ? eligible.filter((player) => player.id === loserId) : [];
    }
    if (game.kind === 'wordle') {
      const loserId = game.wordle?.loserId;
      return loserId ? eligible.filter((player) => player.id === loserId) : [];
    }
    if (this.isCorrectnessMiniGame(game.kind)) {
      const wrong = eligible.filter((player) => noShow(player.id) || !this.contestAnsweredCorrectly(game, player));
      if (wrong.length > 0) return wrong;
      if (!last) return [];
      const slowest = eligible.filter((player) => compare(last.id, player.id) === 0);
      return slowest.length === eligible.length ? [] : slowest;
    }
    const bottom = last ? eligible.filter((player) => compare(last.id, player.id) === 0) : [];
    return bottom.length === 1 ? bottom : [];
  }

  private soloPassed(game: MiniGameSession, player: InternalPlayer): boolean {
    const score = game.results[player.id] ?? -9999;
    if (game.kind === 'trivia') return (game.triviaCorrect[player.id] ?? 0) >= 2;
    if (game.kind === 'memory') {
      const sequence = game.memorySequences[player.id] ?? game.memorySequence;
      return (game.memoryCorrect[player.id] ?? 0) >= sequence.length && sequence.length > 0;
    }
    if (game.kind === 'math') return (game.mathCorrect[player.id] ?? 0) >= 2;
    if (game.kind === 'higher_lower') return (game.higherLowerCorrect[player.id] ?? 0) >= 3;
    if (game.kind === 'hex_tap') return hexTapSoloPassed(game.hexTap?.scores[player.id] ?? score);
    if (game.kind === 'reaction') return score > 0;
    if (game.kind === 'speed_tap') return score >= 12;
    if (game.kind === 'tic_tac_toe') return game.ticTacToe?.winnerId === player.id;
    if (game.kind === 'connect_four') return game.connectFour?.winnerId === player.id;
    if (game.kind === 'card_higher_lower') return (game.cardHigherLower?.scores[player.id] ?? 0) >= 3;
    if (game.kind === 'quick_draw') {
      return quickDrawSoloPassed(game.quickDraw?.taps[player.id] ?? score, MYSTERY_QUICK_DRAW_TAPS);
    }
    if (game.kind === 'blind') return score >= 10000 - MYSTERY_BLIND_WINDOW_MS;
    if (game.kind === 'estimate') {
      if (!game.estimate) return false;
      const guess = game.estimateGuesses[player.id];
      if (guess === undefined) return false;
      return Math.abs(guess - game.estimate.answer) <= estimateSoloTolerance(game.estimate, player.usedEdgeThisGame);
    }
    if (game.kind === 'guess_nearest') {
      if (!game.guessNearest) return false;
      const guess = game.estimateGuesses[player.id];
      if (guess === undefined) return false;
      return guessNearestPassed(guess, game.guessNearest, player.usedEdgeThisGame);
    }
    if (game.kind === 'precision') {
      const threshold = player.usedEdgeThisGame ? 700 : MYSTERY_PRECISION_PASS;
      return score >= threshold;
    }
    return score > 0;
  }

  private finalizeMissingScores(game: MiniGameSession, now: number): void {
    if (game.kind === 'tic_tac_toe' && game.ticTacToe && !game.ticTacToe.winnerId && !game.ticTacToe.draw) {
      let guard = 0;
      while (game.ticTacToe.turnPlayerId && !game.ticTacToe.winnerId && !game.ticTacToe.draw && guard < 9) {
        guard += 1;
        const turnId = game.ticTacToe.turnPlayerId;
        this.applyTicTacToeTurn(game, turnId, randomOpenCell(game.ticTacToe.board, this.rng), now);
      }

      if (!game.ticTacToe.winnerId && !game.ticTacToe.draw) {
        game.ticTacToe.draw = true;
        this.finishTicTacToe(game, now);
      }
    }
    if (game.kind === 'connect_four' && game.connectFour && !game.connectFour.winnerId && !game.connectFour.draw) {
      let guard = 0;
      while (game.connectFour.turnPlayerId && !game.connectFour.winnerId && !game.connectFour.draw && guard < 20) {
        guard += 1;
        this.applyConnectFourTurn(game, game.connectFour.turnPlayerId, randomOpenColumn(game.connectFour.board, this.rng), now);
      }
      if (!game.connectFour.winnerId && !game.connectFour.draw) {
        game.connectFour.draw = true;
        this.finishConnectFour(game, now);
      }
    }
    if (game.kind === 'split_or_steal' && game.splitOrSteal && !game.splitOrSteal.revealed) {
      for (const id of game.playerIds) {
        if (!game.splitOrSteal.choices[id]) game.splitOrSteal.choices[id] = 'split';
      }
      this.maybeRevealSplitOrSteal(game, now);
    }
    if (game.kind === 'quick_draw' && game.quickDraw && !game.quickDraw.finished) {
      this.finishQuickDraw(game, now);
    }
    if (game.kind === 'hex_tap' && game.hexTap && !game.hexTap.finished) {
      this.finishHexTap(game, now);
    }
    if (game.kind === 'hot_potato' && game.hotPotato && !game.hotPotato.exploding && !game.playerIds.every((id) => game.submitted[id])) {
      this.explodeHotPotato(game, now);
    }
    if (game.kind === 'speed_tap' && game.speedTap && !game.playerIds.every((id) => game.submitted[id])) {
      this.finishSpeedTap(game, now);
    }
    if (game.kind === 'card_higher_lower' && game.cardHigherLower) {
      let guard = 0;
      while (guard < 20 && !game.playerIds.every((id) => game.submitted[id])) {
        guard += 1;
        if (game.cardHigherLower.phase === 'answer') this.revealCardHigherLower(game, now);
        else this.advanceCardHigherLower(game, now);
      }
    }
    if (game.kind === 'cut_the_wire' && game.cutTheWire && !game.cutTheWire.exploding && !game.playerIds.every((id) => game.submitted[id])) {
      let guard = 0;
      while (!game.cutTheWire.exploding && guard < 12) {
        guard += 1;
        const turnId = currentCutTheWirePlayer(game.cutTheWire.turnOrder, game.cutTheWire.turnIndex);
        const index = pickRandomRemainingWire(game.cutTheWire.wires.map((wire) => wire.cut), this.rng);
        if (!turnId || index == null) break;
        this.applyCutTheWire(game, turnId, index, now);
      }
    }
    if (game.kind === 'hex_snipe' && game.hexSnipe && game.hexSnipe.phase !== 'reveal' && !game.playerIds.every((id) => game.submitted[id])) {
      this.autoFillHexSnipe(game, now);
      this.maybeAdvanceHexSnipe(game, now);
      if (game.hexSnipe.phase === 'fire') {
        this.autoFillHexSnipe(game, now);
        this.maybeAdvanceHexSnipe(game, now);
      }
    }
    if (game.kind === 'wordle' && game.wordle && !game.wordle.revealed && !game.playerIds.every((id) => game.submitted[id])) {
      this.finishWordle(game, now);
    }
    if (game.kind === 'trivia') {
      this.maybeStartTriviaReveal(game, now);
    }
    if (game.kind === 'rps' && game.rps && !game.rps.winnerId && !game.rps.draw) {
      let guard = 0;
      while (!game.rps.winnerId && !game.rps.draw && guard < RPS_MAX_ROUNDS + 1) {
        guard += 1;
        if (!game.rps.revealed) {
          for (const id of game.playerIds) {
            if (!game.rps.throws[id]) game.rps.throws[id] = this.rng.pick(RPS_THROWS);
          }
          this.maybeRevealRps(game, now);
        }
        if (!game.rps.winnerId && !game.rps.draw) {
          game.rps.round += 1;
          game.rps.revealed = false;
          game.rps.throws = Object.fromEntries(game.playerIds.map((id) => [id, null]));
          game.rps.revealUntil = null;
        }
      }
      if (!game.rps.winnerId && !game.rps.draw) {
        game.rps.draw = true;
        for (const id of game.playerIds) {
          const player = this.playerById(id);
          if (player) this.lockMiniGame(game, player, 0, now);
        }
      }
    }
    for (const id of game.playerIds) {
      if (!game.submitted[id]) this.finalizeMissingScore(game, id, now);
    }
    if (game.kind === 'trivia') this.maybeStartTriviaReveal(game, now);
    if (game.kind === 'pointless') this.startPointlessReveal(game, now);
  }

  private numericQuestion(game: MiniGameSession): { answer: number; unit: string; tolerance: number; prompt: string } | null {
    if (game.guessNearest) return game.guessNearest;
    if (game.estimate) return game.estimate;
    return null;
  }

  private rankedGuessRows(game: MiniGameSession): { id: string; name: string; guess: number; offBy: number; rank: number; winner: boolean }[] {
    const question = this.numericQuestion(game);
    if (!question) return [];
    const rows = game.playerIds.flatMap((playerId) => {
      const guess = game.estimateGuesses[playerId];
      if (guess === undefined) return [];
      const edge = Boolean(this.playerById(playerId)?.usedEdgeThisGame);
      const offBy = Math.abs(guess - question.answer);
      const effective = game.kind === 'guess_nearest'
        ? guessNearestEffectiveError(guess, question.answer, edge)
        : offBy;
      return [{
        id: playerId,
        name: this.playerById(playerId)?.name ?? 'Player',
        guess,
        offBy,
        effective,
        submittedAt: game.submittedAt[playerId] ?? Number.POSITIVE_INFINITY,
      }];
    }).sort((a, b) => a.effective - b.effective || a.submittedAt - b.submittedAt || a.id.localeCompare(b.id));
    let rank = 0;
    let seen = 0;
    let lastEffective: number | null = null;
    let lastAt: number | null = null;
    return rows.map((row) => {
      seen += 1;
      if (lastEffective === null || row.effective !== lastEffective || row.submittedAt !== lastAt) rank = seen;
      lastEffective = row.effective;
      lastAt = row.submittedAt;
      return {
        id: row.id,
        name: row.name,
        guess: row.guess,
        offBy: row.offBy,
        rank,
        winner: seen === 1 || (row.effective === rows[0]!.effective && row.submittedAt === rows[0]!.submittedAt),
      };
    });
  }

  private publicGuessNearest(game: MiniGameSession): PublicRoomState['miniGames'][number]['guessNearest'] {
    if (game.kind !== 'guess_nearest' || !game.guessNearest) return undefined;
    const revealed = game.playerIds.every((id) => game.submitted[id]);
    const ranked = revealed ? this.rankedGuessRows(game) : [];
    return {
      prompt: game.guessNearest.prompt,
      unit: game.guessNearest.unit,
      submittedCount: game.playerIds.filter((id) => game.submitted[id]).length,
      playerCount: game.playerIds.length,
      revealed,
      answer: revealed ? game.guessNearest.answer : undefined,
      rows: revealed
        ? game.playerIds.map((id) => {
            const row = ranked.find((item) => item.id === id);
            return {
              id,
              name: this.playerById(id)?.name ?? 'Player',
              guess: row?.guess ?? null,
              offBy: row?.offBy ?? null,
              rank: row?.rank ?? null,
              winner: Boolean(row?.winner),
            };
          })
        : undefined,
    };
  }

  private pointlessMatchPool(category: PointlessCategory): string[] {
    return [...new Set([
      ...category.domain,
      ...category.answers.flatMap((answer) => [answer.canonical, ...answer.aliases]),
    ])];
  }

  private lockPointlessAnswer(
    game: MiniGameSession,
    player: InternalPlayer,
    typed: string,
    accepted: string | null,
    now: number,
    autoAccept: boolean,
  ): void {
    if (!game.pointless) throw new Error(`No ${GAME_TITLES.pointless} round`);
    const category = game.pointless.category;
    let chosen = (accepted ?? typed).trim();
    if (autoAccept && typed.trim()) {
      const match = matchPointlessInput(typed, category);
      if (match.kind === 'exact') chosen = match.canonical;
      else if (match.kind === 'suggest') chosen = match.suggestion;
    }
    const scored = accepted || autoAccept
      ? scorePointlessAnswer(typed, category, accepted || chosen)
      : scorePointlessAnswer(typed, category, null);
    const record = scored;
    game.pointless.answers[player.id] = {
      typed: typed.trim(),
      display: record.display || typed.trim() || '-',
      canonical: record.canonical,
      score: record.valid ? record.score : 100,
      valid: record.valid,
      correctedFrom: record.correctedFrom,
    };
    this.lockMiniGame(game, player, 100 - (record.valid ? record.score : 100), now);
    if (game.playerIds.every((id) => game.submitted[id])) this.startPointlessReveal(game, now);
  }

  private submitPointless(
    game: MiniGameSession,
    player: InternalPlayer,
    payload: { pointlessAnswer?: string; pointlessAccept?: string; pointlessDraft?: string },
    now: number,
  ): void {
    if (!game.pointless) throw new Error(`No ${GAME_TITLES.pointless} round`);
    if (typeof payload.pointlessDraft === 'string' && payload.pointlessAnswer == null) {
      game.pointless.drafts[player.id] = payload.pointlessDraft.slice(0, 80);
      return;
    }
    if (payload.pointlessAnswer != null && typeof payload.pointlessAnswer !== 'string') {
      throw new Error('Type an answer');
    }
    if (payload.pointlessAccept != null && typeof payload.pointlessAccept !== 'string') {
      throw new Error('Type an answer');
    }
    const typed = (payload.pointlessAnswer ?? game.pointless.drafts[player.id] ?? '').trim().slice(0, 80);
    if (!typed) throw new Error('Type an answer');
    const accept = payload.pointlessAccept?.trim().slice(0, 80) || null;
    this.lockPointlessAnswer(game, player, typed, accept, now, Boolean(player.isBot) && !accept);
  }

  private startPointlessReveal(game: MiniGameSession, now: number): void {
    if (!game.pointless || game.pointless.revealUntil) return;
    const revealMs = pointlessRevealMs(game.playerIds.length);
    game.pointless.revealStartedAt = now;
    game.pointless.revealUntil = now + revealMs;
    if (this.phaseEndsAt !== null) this.phaseEndsAt = Math.max(this.phaseEndsAt, game.pointless.revealUntil);
  }

  private publicPointless(game: MiniGameSession): PublicRoomState['miniGames'][number]['pointless'] {
    if (game.kind !== 'pointless' || !game.pointless) return undefined;
    const revealed = Boolean(game.pointless.revealUntil) && game.playerIds.every((id) => game.submitted[id]);
    const rows = revealed ? this.pointlessRows(game) : undefined;
    return {
      prompt: game.pointless.category.prompt,
      submittedCount: game.playerIds.filter((id) => game.submitted[id]).length,
      playerCount: game.playerIds.length,
      revealed,
      revealStartedAt: game.pointless.revealStartedAt ?? undefined,
      rows,
      pointlessExamples: revealed ? pointlessExamples(game.pointless.category, 3) : undefined,
    };
  }

  private privatePointless(game: MiniGameSession, playerId: string): NonNullable<PlayerPrompt['miniGame']>['pointless'] {
    if (game.kind !== 'pointless' || !game.pointless) return undefined;
    const revealed = Boolean(game.pointless.revealUntil) && game.playerIds.every((id) => game.submitted[id]);
    const you = revealed ? (this.pointlessRows(game) ?? []).find((row) => row.id === playerId) : undefined;
    return {
      prompt: game.pointless.category.prompt,
      domain: [...game.pointless.category.domain],
      matchPool: this.pointlessMatchPool(game.pointless.category),
      locked: Boolean(game.submitted[playerId]),
      draft: game.pointless.drafts[playerId],
      lockedDisplay: game.pointless.answers[playerId]?.display,
      revealed,
      you,
      rows: revealed ? this.pointlessRows(game) : undefined,
      pointlessExamples: revealed ? pointlessExamples(game.pointless.category, 3) : undefined,
    };
  }

  private triviaContestOver(game: MiniGameSession): boolean {
    return game.kind === 'trivia' && game.playerIds.length > 0 && game.playerIds.every((id) => game.submitted[id]);
  }

  private maybeStartTriviaReveal(game: MiniGameSession, now: number): void {
    if (!this.triviaContestOver(game) || game.answerRevealUntil) return;
    game.answerRevealUntil = now + this.scaledMs(ANSWER_REVEAL_MS);
    if (this.phaseEndsAt !== null) this.phaseEndsAt = Math.max(this.phaseEndsAt, game.answerRevealUntil);
  }

  private publicTriviaAnswers(game: MiniGameSession): { prompt: string; answer: string }[] | undefined {
    if (!this.triviaContestOver(game)) return undefined;
    return game.triviaQuestions.map((question) => ({
      prompt: question.prompt,
      answer: question.options[question.answer] ?? '',
    }));
  }

  private pointlessRows(game: MiniGameSession): NonNullable<PublicRoomState['miniGames'][number]['pointless']>['rows'] {
    if (!game.pointless) return [];
    const scored = game.playerIds.map((id) => {
      const answer = game.pointless!.answers[id];
      return {
        id,
        name: this.playerById(id)?.name ?? 'Player',
        typed: answer?.typed ?? '',
        display: answer?.display ?? '-',
        correctedFrom: answer?.correctedFrom ?? null,
        score: answer?.score ?? 100,
        valid: Boolean(answer?.valid),
        submittedAt: game.submittedAt[id] ?? Number.POSITIVE_INFINITY,
      };
    }).sort((a, b) => a.score - b.score || a.submittedAt - b.submittedAt || a.id.localeCompare(b.id));
    const best = scored[0];
    return scored.map((row) => ({
      id: row.id,
      name: row.name,
      typed: row.typed,
      display: row.display,
      correctedFrom: row.correctedFrom,
      score: row.score,
      valid: row.valid,
      winner: Boolean(best && row.score === best.score && row.submittedAt === best.submittedAt),
    }));
  }

  private estimateRevealFor(game: MiniGameSession, id: string): EstimateReveal | undefined {
    const question = this.numericQuestion(game);
    const guess = game.estimateGuesses[id];
    if (!question || guess === undefined) return undefined;
    const ranked = this.rankedGuessRows(game);
    return {
      answer: question.answer,
      unit: question.unit,
      tolerance: game.mode === 'solo'
        ? (game.guessNearest
          ? guessNearestSoloTolerance(game.guessNearest, this.playerById(id)?.usedEdgeThisGame ?? false)
          : estimateSoloTolerance(question as EstimateQuestion, this.playerById(id)?.usedEdgeThisGame ?? false))
        : question.tolerance,
      guess,
      prompt: question.prompt,
      markers: ranked.map((row) => ({
        id: row.id,
        name: row.name,
        guess: row.guess,
        offBy: row.offBy,
        rank: row.rank,
        winner: row.winner,
      })),
    };
  }

  private finalizeMissingScore(game: MiniGameSession, id: string, now: number): void {
    const attempted = game.triviaProgress[id] || game.memoryTaps[id]?.length || game.mathProgress[id] || game.higherLowerProgress[id] || game.hexTap?.tapped[id]?.length || (game.quickDraw && ((game.quickDraw.taps[id] ?? 0) !== 0 || (game.quickDraw.penalties[id] ?? 0) > 0)) || Boolean(game.pointless?.drafts[id]?.trim());
    if (!attempted) (game.noShows ??= []).push(id);
    if (game.kind === 'trivia') {
      game.results[id] = (game.triviaCorrect[id] ?? 0) * 1_000_000 - (game.triviaElapsed[id] ?? TRIVIA_MS);
    } else if (game.kind === 'memory') {
      const correct = game.memoryCorrect[id] ?? 0;
      game.results[id] = correct > 0 ? correct * 1_000_000 - (game.memoryElapsed[id] ?? MEMORY_DURATION_MS) : game.mode === 'solo' ? -9999 : -5000;
    } else if (game.kind === 'math') {
      game.results[id] = (game.mathCorrect[id] ?? 0) * 1_000_000 - (game.mathElapsed[id] ?? MATH_MS);
    } else if (game.kind === 'higher_lower') {
      game.results[id] = (game.higherLowerCorrect[id] ?? 0) * 1_000_000 - (game.higherLowerElapsed[id] ?? HIGHER_LOWER_MS);
    } else if (game.kind === 'hex_tap') {
      game.results[id] = game.hexTap?.scores[id] ?? (game.mode === 'solo' ? -9999 : -5000);
    } else if (game.kind === 'quick_draw') {
      game.results[id] = game.quickDraw?.taps[id] ?? 0;
    } else if (game.kind === 'speed_tap') {
      game.results[id] = speedTapScore(game.speedTap?.taps[id] ?? 0);
    } else if (game.kind === 'hot_potato') {
      game.results[id] = game.hotPotato?.loserId === id ? 0 : 1;
    } else if (game.kind === 'cut_the_wire') {
      game.results[id] = game.cutTheWire?.loserId === id ? 0 : 1;
    } else if (game.kind === 'hex_snipe') {
      game.results[id] = game.hexSnipe?.draw ? 0 : game.hexSnipe?.winnerId === id ? 1 : -1;
    } else if (game.kind === 'wordle') {
      game.results[id] = game.mode === '1v1'
        ? (game.wordle?.draw ? 0 : game.wordle?.winnerId === id ? 1 : -1)
        : (game.wordle?.loserId === id ? 0 : 1);
    } else if (game.kind === 'card_higher_lower') {
      game.results[id] = cardHigherLowerResultScore(game.cardHigherLower?.scores[id] ?? 0, game.cardHigherLower?.answerMs[id] ?? CARD_HL_DURATION_MS);
    } else if (game.kind === 'pointless') {
      const player = this.playerById(id);
      const draft = game.pointless?.drafts[id] ?? '';
      if (player && draft.trim()) {
        this.lockPointlessAnswer(game, player, draft, null, now, true);
        game.noShows = game.noShows?.filter((entry) => entry !== id);
        return;
      }
      if (player && game.pointless) {
        game.pointless.answers[id] = {
          typed: '',
          display: '-',
          canonical: null,
          score: 100,
          valid: false,
          correctedFrom: null,
        };
      }
      game.results[id] = 0;
    } else {
      game.results[id] = game.mode === 'solo' ? -9999 : -5000;
    }
    game.submitted[id] = true;
    game.submittedAt[id] = now;
    const player = this.playerById(id);
    if (player) {
      player.miniGameSubmitted = true;
      player.miniGameScore = game.results[id]!;
    }
  }

  private hexPlaceName(q: number, r: number): string {
    const hex = this.map.find((h) => h.q === q && h.r === r);
    const label = hexBoardLabel(q, r);
    const resource = hex?.tile ? TILE_LABELS[hex.tile].replace(' Forest', '').replace(' Fields', '').replace(' Mountains', '') : 'Unknown';
    return `${resource} hex (${label})`;
  }

  private applyMurder(player: InternalPlayer, q: number, r: number, feed: DamageEvent[]): boolean {
    if (!player.isAlive) return false;
    if (player.lives <= 1) {
      feed.push(this.event('info', `${player.name} was too weak to finish. Poison left them with 1 heart.`));
      return false;
    }
    const place = this.hexPlaceName(q, r);
    const hex = this.map.find((h) => h.q === q && h.r === r);
    this.clues.push({
      round: this.round,
      victimId: player.id,
      victimName: player.name,
      hexLabel: hexBoardLabel(q, r),
      resource: hex?.tile ?? 'food',
    });
    if (player.shields > 0) {
      player.shields -= 1;
      this.changeFor(player.id).shieldsUsed += 1;
      player.shieldArmed = false;
      player.inventory.shield = player.shields;
      feed.push(this.event('shield', `A shield shattered! ${player.name} was protected from Poisoned.`));
      this.recordLifeNotice(player.id, 'Shield blocked', 'Shield blocked: Poisoned', 0, true);
      return true;
    }
    player.lives = Math.max(0, player.lives - 1);
    this.changeFor(player.id).livesLost += 1;
    this.recordLifeNotice(player.id, 'Poisoned', `${player.name} was poisoned`, 1, false);
    feed.push({
      ...this.event('murder', `${player.name} was murdered on ${place}`),
      severity: 'danger',
    });
    if (player.lives <= 0) {
      player.isAlive = false;
      player.matchStats.eliminatedRound = this.round;
      this.pruneTradeOffers();
      feed.push(this.event('elim', `${player.name} has been eliminated.`));
    }
    return true;
  }

  private applyLifeLoss(
    player: InternalPlayer,
    kind: DamageEvent['kind'],
    text: string | null,
    shieldable: boolean,
    feed: DamageEvent[] = this.damageFeed,
    damage = 1,
    cause: LifeLossCause = 'Duel loss',
  ): void {
    if (!player.isAlive) return;
    if (shieldable && player.shields > 0) {
      player.shields -= 1;
      this.changeFor(player.id).shieldsUsed += 1;
      player.shieldArmed = false;
      player.inventory.shield = player.shields;
      feed.push(this.event('shield', `A shield shattered! ${player.name} was protected from ${cause}.`));
      this.recordLifeNotice(player.id, 'Shield blocked', `Shield blocked: ${cause}`, 0, true);
      damage -= 1;
    }
    if (damage <= 0) return;
    const loss = Math.min(damage, player.lives);
    player.lives -= loss;
    this.changeFor(player.id).livesLost += loss;
    this.recordLifeNotice(player.id, cause, `${player.name} lost ${loss === 1 ? 'a life' : `${loss} lives`}: ${cause}`, loss, false);
    if (text !== null) feed.push(this.event(kind, text));
    if (player.lives <= 0) {
      player.isAlive = false;
      player.matchStats.eliminatedRound = this.round;
      this.pruneTradeOffers();
      feed.push(this.event('elim', `${player.name} has been eliminated.`));
    }
  }

  private assertTradingOpen(): void {
    if (this.phase === 'LOBBY' || this.phase === 'GAME_OVER') {
      throw new Error('Trading is only available during a match');
    }
  }

  private botTradeDelayMs(): number {
    return Math.max(400, Math.round(BOT_TRADE_DELAY_MS * Math.max(this.timerScale, 0.35)));
  }

  private tradeOfferTimes: Record<string, number[]> = {};

  private assertTradeOfferRate(playerId: string, now: number): void {
    const windowMs = Math.max(400, Math.round(TRADE_OFFER_WINDOW_MS * Math.max(this.timerScale, 0.35)));
    const recent = (this.tradeOfferTimes[playerId] ?? []).filter((stamp) => now - stamp < windowMs);
    if (recent.length >= TRADE_OFFER_WINDOW_LIMIT) throw new Error('Too many trade offers, slow down');
    recent.push(now);
    this.tradeOfferTimes[playerId] = recent;
  }

  private trimTradeHistory(): void {
    const pending = this.tradeOffers.filter((offer) => offer.status === 'pending');
    const terminal = this.tradeOffers.filter((offer) => offer.status !== 'pending');
    if (terminal.length <= TRADE_HISTORY_LIMIT) return;
    this.tradeOffers = [...terminal.slice(-TRADE_HISTORY_LIMIT), ...pending];
  }

  pruneTradeOffers(): boolean {
    let changed = false;
    const matchOver = this.phase === 'LOBBY' || this.phase === 'GAME_OVER';
    const closedGroups = new Set<string>();
    for (const trade of this.tradeOffers) {
      if (trade.status !== 'pending') continue;
      const from = this.playerById(trade.fromPlayerId);
      const to = this.playerById(trade.toPlayerId);
      if (matchOver || !from?.isAlive) {
        if (closedGroups.has(trade.groupId)) continue;
        closedGroups.add(trade.groupId);
        this.closeTradeGroup(trade.groupId, 'cancelled');
        changed = true;
        const involved = trade.toPlayerIds.filter((id) => this.playerById(id)?.isAlive);
        if (from?.isAlive) involved.push(from.id);
        if (involved.length > 0) {
          this.tradeNotices.push({
            playerIds: involved,
            message: 'A trade offer was cancelled',
          });
        }
      } else if (!to?.isAlive) {
        trade.status = 'cancelled';
        changed = true;
      }
    }
    if (changed) this.trimTradeHistory();
    return changed;
  }

  private resolveBotTrades(now: number): boolean {
    if (this.phase === 'LOBBY' || this.phase === 'GAME_OVER') return false;
    let changed = false;
    for (const trade of this.tradeOffers) {
      if (trade.status !== 'pending' || trade.botRespondAt == null || now < trade.botRespondAt) continue;
      const bot = this.playerById(trade.toPlayerId);
      if (!bot?.isBot || !bot.isAlive) continue;
      const accept = hasResources(bot.resources, trade.request) && resourceTotal(trade.offer) >= resourceTotal(trade.request);
      try {
        this.respondTrade(bot.id, trade.id, accept ? 'accept' : 'decline', now);
      } catch {
        if (trade.status === 'pending') trade.status = 'cancelled';
      }
      changed = true;
    }
    return changed;
  }

  private changeFor(id: string): RoundChange {
    return this.roundChanges[id] ??= { id, livesLost: 0, livesGained: 0, shieldsUsed: 0, causes: [] };
  }

  private recordLifeNotice(
    playerId: string,
    cause: LifeLossCause | 'Shield blocked',
    detail: string,
    livesLost: number,
    shielded: boolean,
  ): void {
    const change = this.changeFor(playerId);
    change.causes ??= [];
    change.causes.push(cause === 'Shield blocked' ? detail : cause);
    const notices = this.lifeNotices[playerId] ??= [];
    notices.push({ cause, detail, livesLost, shielded });
  }

  private lifeNoticesFor(playerId: string): LifeNotice[] {
    return this.lifeNotices[playerId] ?? [];
  }

  private releaseDeferredCrafts(): void {
    for (const player of this.players) {
      if (!player.isAlive) {
        player.pendingShield = false;
        player.pendingExtraLives = 0;
        continue;
      }
      if (player.pendingShield) {
        player.pendingShield = false;
        if (player.shields <= 0) {
          player.shields = 1;
          player.shieldArmed = true;
          player.inventory.shield = 1;
        }
      }
      while (player.pendingExtraLives > 0) {
        player.pendingExtraLives -= 1;
        this.restoreLife(player);
      }
    }
  }

  private restoreLife(player: InternalPlayer): boolean {
    if (player.lives >= this.lifeCap()) return false;
    player.lives += 1;
    this.changeFor(player.id).livesGained += 1;
    return true;
  }

  private event(kind: DamageEvent['kind'], text: string): DamageEvent {
    this.eventSeq += 1;
    return { id: `e${this.eventSeq}`, text, kind };
  }
}

function rewriteMassBrawlCopy(text: string | null): string | null {
  if (!text) return text;
  if (text.startsWith('Round-up box on hex ')) {
    return `Mass Brawl box on hex ${text.slice('Round-up box on hex '.length)}`;
  }
  if (text.startsWith('A Round-up box appeared on hex ')) {
    return `A Mass Brawl box appeared on hex ${text.slice('A Round-up box appeared on hex '.length)}`;
  }
  const trigger = text.match(/^Round-up! (.+) stayed out\. Everyone else was pulled to the centre for a (Centre Brawl|centre Duel|the centre)\.$/);
  if (trigger) {
    return `Mass Brawl! ${trigger[1]} stayed out. Everyone else was pulled to the centre for a ${trigger[2]}.`;
  }
  if (text === 'The Round-up box vanished when its hex fell.') {
    return 'The Mass Brawl box vanished when its hex fell.';
  }
  return text;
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
