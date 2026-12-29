export type Phase =
  | 'LOBBY'
  | 'ROLE_REVEAL'
  | 'MOVEMENT'
  | 'REVEAL_AND_BOX'
  | 'ENCOUNTER_DECISION'
  | 'MINIGAMES_AND_BOXES'
  | 'ROUND_SUMMARY_AND_COLLAPSE'
  | 'NEXT_ROUND_READY'
  | 'GAME_OVER';

export type Role = 'MURDERER' | 'SURVIVOR';
export type TileKind = 'wood' | 'food' | 'iron';
export type ResourceKind = 'wood' | 'food' | 'iron';
export type MiniGameKind =
  | 'precision'
  | 'trivia'
  | 'blind'
  | 'reaction'
  | 'estimate'
  | 'memory'
  | 'math'
  | 'higher_lower'
  | 'tic_tac_toe'
  | 'split_or_steal'
  | 'connect_four'
  | 'rps'
  | 'hex_tap'
  | 'quick_draw'
  | 'hot_potato'
  | 'speed_tap'
  | 'card_higher_lower'
  | 'guess_nearest'
  | 'cut_the_wire'
  | 'hex_snipe'
  | 'wordle'
  | 'pointless';
export type WordleTile = 'green' | 'yellow' | 'gray';
export type HexSnipePhase = 'hide' | 'fire' | 'reveal';
export type SplitOrStealChoice = 'split' | 'steal';
export type RpsThrow = 'rock' | 'paper' | 'scissors';
export type ConnectFourDisc = 'R' | 'Y';
export type MiniGameMode = '1v1' | 'ffa' | 'brawl' | 'solo';
export type EncounterChoice = 'truce' | 'fight';
export type CraftItem = 'shield' | 'medkit' | 'doubleMove' | 'cloak';
export type PowerItem = 'shield' | 'extraLife' | 'doubleMove';

export interface Inventory {
  shield: number;
  extraLife: number;
  doubleMove: number;
}
export type AgeBracket = 'under18' | '19-35' | '36-60' | '61+';
export type TriviaTag = 'all' | AgeBracket;

export const AGE_BRACKETS: { id: AgeBracket; label: string }[] = [
  { id: 'under18', label: '18 & under' },
  { id: '19-35', label: '19-35' },
  { id: '36-60', label: '36-60' },
  { id: '61+', label: '61+' },
];

export interface Axial {
  q: number;
  r: number;
}

export interface Resources {
  wood: number;
  food: number;
  iron: number;
}

export type TradeOfferStatus = 'pending' | 'accepted' | 'declined' | 'cancelled';

export interface TradeOffer {
  id: string;
  groupId: string;
  fromPlayerId: string;
  toPlayerId: string;
  toPlayerIds: string[];
  offer: Resources;
  request: Resources;
  status: TradeOfferStatus;
  createdAt: number;
}

export type Avatar =
  | { type: 'emoji'; value: string }
  | { type: 'photo'; dataUrl: string };

export interface PublicHex {
  q: number;
  r: number;
  ring: 0 | 1 | 2;
  revealed: boolean;
  collapsed: boolean;
  warning: boolean;
  cracking: boolean;
  tile: TileKind | null;
  label: string;
  roundUp?: boolean;
}

export interface PublicPlayer {
  id: string;
  name: string;
  avatar: Avatar;
  lives: number;
  shields: number;
  pendingShield?: boolean;
  isAlive: boolean;
  connected: boolean;
  q: number | null;
  r: number | null;
  prevQ?: number | null;
  prevR?: number | null;
  isBot?: boolean;
  ready?: boolean;
  ageBracket?: AgeBracket;
  onboarded?: boolean;
  /** True after this player locks a move. Destination stays private until reveal. */
  moveLocked?: boolean;
}

export interface MurderClue {
  round: number;
  victimId: string;
  victimName: string;
  hexLabel: string;
  resource: TileKind;
}

export interface DuelSide {
  playerId: string;
  name: string;
  avatar: Avatar;
  outcome: 'win' | 'lose' | 'draw' | 'shielded';
  livesLost: number;
}

export interface DuelCard {
  gameKind: MiniGameKind;
  draw: boolean;
  sides: DuelSide[];
}

export interface DamageEvent {
  id: string;
  text: string;
  kind: 'duel' | 'ffa' | 'brawl' | 'mystery' | 'accusation' | 'collapse' | 'poison' | 'murder' | 'trap' | 'shield' | 'heal' | 'elim' | 'info' | 'trade';
  severity?: 'danger';
  duel?: DuelCard;
}

export interface ContestResult {
  id: string;
  kind: MiniGameKind;
  mode: MiniGameMode;
  hex: string | null;
  answers: { prompt: string; answer: string }[];
  players: {
    id: string;
    rank: number | null;
    score: string | null;
    outcome: 'winner' | 'loser' | 'tie' | 'safe' | 'passed' | 'failed' | 'out';
    noShow: boolean;
    edge: boolean;
    rankLabel?: string;
    margin?: string | null;
    fieldSize?: number;
  }[];
}

export type LifeLossCause =
  | 'Duel loss'
  | 'Brawl loss'
  | 'Centre Brawl'
  | 'Missed game'
  | 'Hex fell'
  | 'Poisoned'
  | 'Wrong accusation'
  | 'Accused'
  | 'Kicked';

export interface LifeNotice {
  cause: LifeLossCause | 'Shield blocked';
  detail: string;
  livesLost: number;
  shielded: boolean;
}

export interface RoundChange {
  id: string;
  livesLost: number;
  livesGained: number;
  shieldsUsed: number;
  causes?: string[];
}

export interface ResourceGain {
  id: string;
  kind: ResourceKind;
}

export interface RoundWashup {
  clash: number | null;
  contests: ContestResult[];
  changes: RoundChange[];
  collapsed: string[];
  resourceGains?: ResourceGain[];
}

export interface PublicMiniGame {
  id: string;
  kind: MiniGameKind;
  mode: MiniGameMode;
  playerIds: string[];
  hex: Axial | null;
  status: 'waiting' | 'running' | 'done';
  playStartsAt: number;
  playStarted: boolean;
  readyEndsAt?: number;
  readyCount?: number;
  lineupUntil?: number;
  speedNote?: string | null;
  ticTacToe?: {
    board: Array<'X' | 'O' | null>;
    turn: 'X' | 'O' | null;
    winner: 'X' | 'O' | null;
    draw: boolean;
    seats: Array<{ playerId: string; mark: 'X' | 'O' }>;
    turnPlayerId: string | null;
  };
  connectFour?: {
    board: Array<ConnectFourDisc | null>;
    turnPlayerId: string | null;
    winnerId: string | null;
    draw: boolean;
  };
  rps?: {
    round: number;
    scores: Record<string, number>;
    revealed: boolean;
    throws: Record<string, RpsThrow | null>;
    winnerId: string | null;
    draw: boolean;
  };
  splitOrSteal?: {
    revealed: boolean;
    choices: Record<string, SplitOrStealChoice | null>;
    winnerId: string | null;
    draw: boolean;
    bothLose: boolean;
  };
  hexTap?: {
    scores: Record<string, number>;
    winnerId: string | null;
    draw: boolean;
  };
  quickDraw?: {
    scores: Record<string, number>;
    goAt: number;
    endsAt: number;
    startedAt: number;
    phase: 'wait' | 'tap' | 'done';
    winnerId: string | null;
    draw: boolean;
    target: number | null;
    penalties?: Record<string, number>;
  };
  hotPotato?: {
    holderId: string;
    holderName: string;
    exploding: boolean;
    loserId: string | null;
    lastPasserId: string | null;
    lastPasserName: string | null;
    passCount: number;
  };
  speedTap?: {
    scores: Record<string, number>;
    endsAt: number;
  };
  cardHigherLower?: {
    face: { rank: number; suit: string; label: string };
    next?: { rank: number; suit: string; label: string } | null;
    flipNumber: number;
    flipCount: number;
    phase: 'answer' | 'reveal' | 'done';
    scores: Record<string, number>;
    lockedCount: number;
    playerCount: number;
  };
  blindClock?: BlindClockPublic;
  guessNearest?: GuessNearestPublic;
  cutTheWire?: CutTheWirePublic;
  hexSnipe?: HexSnipeHostPublic;
  wordle?: WordleHostPublic;
  pointless?: PointlessPublic;
  triviaAnswers?: { prompt: string; answer: string }[];
  prompt?: string;
  progress?: string;
}

export interface PublicEncounter {
  hex: Axial;
  playerIds: string[];
  kind: 'solo' | 'pair' | 'ffa' | 'brawl';
}

export interface TriviaPublic {
  id: string;
  prompt: string;
  options: string[];
  questionNumber: number;
  questionCount: number;
}

export interface EstimatePublic {
  id: string;
  prompt: string;
  unit: string;
  tolerance: number;
  hint?: { low: number; high: number };
  integer?: boolean;
}

export interface EstimateReveal {
  answer: number;
  unit: string;
  tolerance: number;
  guess: number;
  markers: { id: string; name: string; guess: number; offBy?: number; rank?: number; winner?: boolean }[];
  prompt?: string;
}

export interface GuessNearestPublic {
  prompt: string;
  unit: string;
  submittedCount: number;
  playerCount: number;
  revealed: boolean;
  answer?: number;
  rows?: { id: string; name: string; guess: number | null; offBy: number | null; rank: number | null; winner: boolean }[];
}

export interface PointlessRow {
  id: string;
  name: string;
  typed: string;
  display: string;
  correctedFrom: string | null;
  score: number;
  valid: boolean;
  winner: boolean;
}

export interface PointlessPublic {
  prompt: string;
  submittedCount: number;
  playerCount: number;
  revealed: boolean;
  revealStartedAt?: number;
  rows?: PointlessRow[];
  pointlessExamples?: string[];
}

export interface PointlessPhonePublic {
  prompt: string;
  domain: string[];
  matchPool: string[];
  locked: boolean;
  draft?: string;
  lockedDisplay?: string;
  revealed: boolean;
  you?: PointlessRow;
  rows?: PointlessRow[];
  pointlessExamples?: string[];
}

export interface MemoryPublic {
  sequence: number[];
  flashMs: number;
  tileCount: number;
  introMs: number;
  stepOnMs: number;
  stepOffMs: number;
}

export interface MathPublic {
  id: string;
  prompt: string;
  options: string[];
  questionNumber: number;
  questionCount: number;
}

export interface HigherLowerPublic {
  id: string;
  prompt: string;
  left: string;
  right: string;
  questionNumber: number;
  questionCount: number;
  hint?: string;
}

export interface TicTacToePublic {
  board: Array<'X' | 'O' | null>;
  you: 'X' | 'O';
  turn: 'X' | 'O' | null;
  yourTurn: boolean;
  turnEndsAt: number | null;
  winner: 'X' | 'O' | null;
  draw: boolean;
  resultMessage?: string;
}

export interface SplitOrStealPublic {
  youChose: SplitOrStealChoice | null;
  opponentChose: SplitOrStealChoice | null;
  revealed: boolean;
  endsAt: number | null;
  draw: boolean;
  bothLose: boolean;
  winnerId: string | null;
  resultMessage?: string;
}

export interface ConnectFourPublic {
  board: Array<ConnectFourDisc | null>;
  you: ConnectFourDisc;
  turnPlayerId: string | null;
  yourTurn: boolean;
  turnEndsAt: number | null;
  winnerId: string | null;
  draw: boolean;
  resultMessage?: string;
}

export interface RpsPublic {
  round: number;
  maxRounds: number;
  scores: Record<string, number>;
  youScore: number;
  opponentScore: number;
  youThrow: RpsThrow | null;
  opponentThrow: RpsThrow | null;
  revealed: boolean;
  endsAt: number | null;
  winnerId: string | null;
  draw: boolean;
  resultMessage?: string;
}

export interface HexTapBeatPublic {
  id: number;
  hex: number;
  kind: 'gold' | 'bomb';
  startMs: number;
  endMs: number;
}

export interface HexTapPublic {
  schedule: HexTapBeatPublic[];
  score: number;
  durationMs: number;
  startedAt: number;
  locked: boolean;
  winnerId: string | null;
  draw: boolean;
  resultMessage?: string;
}

export interface HotPotatoPublic {
  holderId: string;
  holderName: string;
  youHold: boolean;
  targets: { id: string; name: string }[];
  players: { id: string; name: string }[];
  canPass: boolean;
  passReadyAt: number;
  exploding: boolean;
  loserId: string | null;
  endsAt: number;
  lastPasserId: string | null;
  lastPasserName: string | null;
  passCount: number;
}

export interface SpeedTapPublic {
  taps: number;
  endsAt: number;
  durationMs: number;
  locked: boolean;
}

export interface CardHigherLowerPublic {
  face: { rank: number; suit: string; label: string };
  next?: { rank: number; suit: string; label: string } | null;
  flipNumber: number;
  flipCount: number;
  phase: 'answer' | 'reveal' | 'done';
  flipEndsAt: number | null;
  revealUntil: number | null;
  youGuess: 'higher' | 'lower' | null;
  locked: boolean;
  scores: Record<string, number>;
  yourScore: number;
  lastResult: 'win' | 'lose' | 'push' | 'miss' | null;
  resultMessage?: string;
  rankHint: string;
}

export interface QuickDrawPublic {
  scores: Record<string, number>;
  youScore: number;
  taps: number;
  goAt: number;
  endsAt: number;
  unlockAt: number;
  penaltyMs: number;
  startedAt: number;
  phase: 'wait' | 'tap' | 'done';
  penaltyCount: number;
  target: number | null;
  locked: boolean;
  winnerId: string | null;
  draw: boolean;
  resultMessage?: string;
}

export interface CutTheWirePublic {
  wires: {
    index: number;
    colorId: string;
    name: string;
    fill: string;
    ink: string;
    cut: boolean;
    sparking: boolean;
  }[];
  turnPlayerId: string | null;
  turnPlayerName: string | null;
  turnEndsAt: number | null;
  exploding: boolean;
  loserId: string | null;
  lastCutIndex: number | null;
  lastCutByName: string | null;
}

export interface HexSnipeHostPublic {
  phase: HexSnipePhase;
  endsAt: number | null;
  locked: Record<string, boolean>;
  revealed: boolean;
  boards?: Record<string, {
    tokens: number[];
    shots: number[];
    hits: number;
  }>;
  hits?: Record<string, number>;
  winnerId: string | null;
  draw: boolean;
}

export interface WordleHostPublic {
  endsAt: number | null;
  revealed: boolean;
  secret: string | null;
  playerCount: number;
  solvedCount: number;
  boards: Record<string, {
    tiles: Array<Array<WordleTile | null>>;
    solved: boolean;
    guessCount: number;
  }>;
  winnerId: string | null;
  loserId: string | null;
  draw: boolean;
}

export interface CutTheWirePlayerPublic {
  wires: CutTheWirePublic['wires'];
  yourTurn: boolean;
  turnPlayerId: string | null;
  turnPlayerName: string | null;
  turnEndsAt: number | null;
  exploding: boolean;
  loserId: string | null;
  lastCutName: string | null;
  resultMessage?: string;
}

export interface HexSnipePlayerPublic {
  phase: HexSnipePhase;
  endsAt: number | null;
  yourTokens: number[];
  yourShots: number[];
  hideLocked: boolean;
  fireLocked: boolean;
  opponentHideLocked: boolean;
  opponentFireLocked: boolean;
  revealed: boolean;
  yourBoard?: { tokens: number[]; incomingShots: number[]; hitsTaken: number };
  opponentBoard?: { tokens: number[]; yourShots: number[]; hits: number };
  yourHits: number;
  opponentHits: number;
  winnerId: string | null;
  draw: boolean;
  resultMessage?: string;
}

export interface WordlePlayerPublic {
  guesses: { word: string; tiles: WordleTile[] }[];
  current: string;
  solved: boolean;
  locked: boolean;
  endsAt: number | null;
  revealed: boolean;
  secret: string | null;
  keys: Record<string, WordleTile>;
  solvedCount: number;
  playerCount: number;
  resultMessage?: string;
}

export interface BlindClockPublic {
  targetMs: number;
  startedAt: number;
  explainUntil: number;
  goAt: number;
  countdownStepMs: number;
  endsAt: number;
}

export interface AnswerFeedback {
  seq: number;
  correct: boolean;
  tone: 'good' | 'close' | 'bad';
  message: string;
  prompt?: string;
  options?: string[];
  pickedIndex?: number;
  correctIndex?: number;
  memoryTap?: number;
  expectedTap?: number;
}

export interface PlayerPrompt {
  type:
    | 'role'
    | 'move'
    | 'encounter'
    | 'duel_request'
    | 'duel_challenge'
    | 'poison'
    | 'minigame'
    | 'wait'
    | 'spectate'
    | 'summary'
    | 'lobby'
    | 'ready';
  message?: string;
  estimateReveal?: EstimateReveal;
  legalMoves?: Axial[];
  canStay?: boolean;
  canCraftShield?: boolean;
  canCraftMedkit?: boolean;
  canCraftDoubleMove?: boolean;
  canCraftCloak?: boolean;
  doubleMoveArmed?: boolean;
  canAccuse?: boolean;
  accusationTargets?: { id: string; name: string }[];
  canRecruit?: boolean;
  recruitTargets?: { id: string; name: string }[];
  poisonTargets?: { id: string; name: string; lives: number; protected: boolean }[];
  poisonReady?: boolean;
  encounterPartners?: { id: string; name: string }[];
  duelTargets?: { id: string; name: string }[];
  duelFrom?: { id: string; name: string };
  duelEndsAt?: number | null;
  miniGame?: {
    id: string;
    kind: MiniGameKind;
    mode: MiniGameMode;
    trivia?: TriviaPublic;
    estimate?: EstimatePublic;
    estimateReveal?: EstimateReveal;
    guessNearestLocked?: boolean;
    guessNearestGuess?: number;
    pointless?: PointlessPhonePublic;
    memory?: MemoryPublic;
    math?: MathPublic;
    higherLower?: HigherLowerPublic;
    ticTacToe?: TicTacToePublic;
    splitOrSteal?: SplitOrStealPublic;
    connectFour?: ConnectFourPublic;
    rps?: RpsPublic;
    hexTap?: HexTapPublic;
    quickDraw?: QuickDrawPublic;
    blindClock?: BlindClockPublic;
    hotPotato?: HotPotatoPublic;
    speedTap?: SpeedTapPublic;
    cardHigherLower?: CardHigherLowerPublic;
    cutTheWire?: CutTheWirePlayerPublic;
    hexSnipe?: HexSnipePlayerPublic;
    wordle?: WordlePlayerPublic;
    triviaAnswers?: { prompt: string; answer: string }[];
    answerFeedback?: AnswerFeedback;
    locked?: boolean;
    reactionDelayMs?: number;
    edgeActive: boolean;
    durationMs: number;
    remainingMs: number;
    readyMs: number;
    readyEndsAt: number;
    playStartsAt: number;
    rules: string;
    title: string;
    speedNote?: string | null;
  };
}

export type AccusationStat = 'unused' | 'pending' | 'correct' | 'wrong';
export type MatchStatus = 'lobby' | 'alive' | 'out' | 'won';

export interface EncounterCount {
  played: number;
  won: number;
}

export interface MatchStatCounters {
  duels: EncounterCount;
  brawls: EncounterCount;
  resourcesGathered: Resources;
  itemsCrafted: number;
  accusation: AccusationStat;
  poisonsPlaced: number;
  poisonsLanded: number;
  eliminatedRound: number | null;
}

export interface PlayerMatchStats {
  roundsSurvived: number;
  lives: number;
  maxLives: number;
  isAlive: boolean;
  status: MatchStatus;
  encountersPlayed: number;
  encountersWon: number;
  duels: EncounterCount;
  brawls: EncounterCount;
  resourcesGathered: Resources;
  itemsCrafted: number;
  accusation: AccusationStat;
  poisonsPlaced?: number;
  poisonsLanded?: number;
  finishPlace: number | null;
  won: boolean;
}

export interface PrivatePlayerState {
  playerId: string;
  role: Role | null;
  resources: Resources;
  inventory: Inventory;
  shieldArmed: boolean;
  doubleMoveArmed: boolean;
  cloaked: boolean;
  pendingShield?: boolean;
  pendingExtraLives?: number;
  craftCountsFromNextGame?: boolean;
  canCraftShield?: boolean;
  canCraftMedkit?: boolean;
  edge: number;
  accusationUsed: boolean;
  prompt: PlayerPrompt;
  submittedMove: boolean;
  pendingMove: Axial | null;
  lifeNotices: LifeNotice[];
  roundResults: ContestResult[];
  submittedEncounter: boolean;
  submittedPoison: boolean;
  submittedMiniGame: boolean;
  miniGameAnswerReceived: boolean;
  trades: TradeOffer[];
  matchStats: PlayerMatchStats;
  /** Murderer-only. Survivors never receive these fields. */
  poisonCooldownUntilRound?: number;
  poisonLockedTarget?: { id: string; name: string } | null;
  fellowMurderers?: { id: string; name: string }[];
  recruitedBy?: { id: string; name: string } | null;
  recruitmentNotice?: string | null;
  canRecruit?: boolean;
  recruitUsed?: boolean;
  recruitTargets?: { id: string; name: string }[];
}

export interface PublicRoomState {
  roomCode: string;
  phase: Phase;
  round: number;
  phaseEndsAt: number | null;
  phaseStartedAt: number | null;
  serverNow: number;
  players: PublicPlayer[];
  map: PublicHex[];
  joinUrl: string;
  joinUrlOverride: string | null;
  lanCandidates: string[];
  damageFeed: DamageEvent[];
  lastSummary: DamageEvent[];
  roundWashup: RoundWashup | null;
  encounters: PublicEncounter[];
  miniGames: PublicMiniGame[];
  winnerId: string | null;
  murdererReveal: { id: string; name: string } | null;
  murdererReveals: { id: string; name: string }[];
  hasMurderer: boolean;
  roundUpBanner: string | null;
  outerWarning: boolean;
  activeRing: 0 | 1 | 2;
  collapseCountdown: number | null;
  suddenDeath: boolean;
  showdown: boolean;
  maxLives: number;
  clues: MurderClue[];
  centreDamage?: number;
  readyCount: number;
  readyNeeded: number;
  playerCount: number;
  humanCount: number;
  botCount: number;
  minPlayers: number;
  maxPlayers: number;
  lobbyWaitingForPlayers: boolean;
  includeTrivia: boolean;
  includeMassBrawl: boolean;
  includeMurderer: boolean;
  /** Mini-games the host turned off. Empty means every default game is on. */
  disabledMiniGames: MiniGameKind[];
  matchId: string | null;
  paused: boolean;
  pausedRemainingMs: number | null;
  allReadyCountdown: boolean;
}

export interface StateSyncPayload {
  public: PublicRoomState;
  private: PrivatePlayerState | null;
  youAreHost: boolean;
}

export const PRESET_AVATARS = [
  '🦊', '🐻', '🐼', '🦁', '🐸', '🐵', '🦄', '🐲', '🐺', '🐯',
  '🐨', '🐰', '🦉', '🐙', '🦋', '🐢', '🦈', '🐧', '🐝', '🦖',
] as const;

export const TILE_LABELS: Record<TileKind, string> = {
  wood: 'Wood Forest',
  food: 'Food Fields',
  iron: 'Iron Mountains',
};

export const PHASE_LABELS: Record<Phase, string> = {
  LOBBY: 'Lobby',
  ROLE_REVEAL: 'Role Reveal',
  MOVEMENT: 'Movement',
  REVEAL_AND_BOX: 'Reveal',
  ENCOUNTER_DECISION: 'Encounter',
  MINIGAMES_AND_BOXES: 'Play',
  ROUND_SUMMARY_AND_COLLAPSE: 'Summary',
  NEXT_ROUND_READY: 'Ready',
  GAME_OVER: 'Done',
};
