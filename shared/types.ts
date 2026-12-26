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
export type TileKind = 'wood' | 'food' | 'iron' | 'safe' | 'trap';
export type ResourceKind = 'wood' | 'food' | 'iron';
export type MiniGameKind = 'precision' | 'trivia' | 'blind' | 'reaction';
export type MiniGameMode = '1v1' | 'ffa' | 'solo';
export type EncounterChoice = 'truce' | 'fight';
export type MysteryChoice = 'open' | 'skip';
export type CraftItem = 'shield' | 'medkit';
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
  tile: TileKind | null;
}

export interface PublicPlayer {
  id: string;
  name: string;
  avatar: Avatar;
  lives: number;
  shields: number;
  isAlive: boolean;
  connected: boolean;
  q: number | null;
  r: number | null;
  isBot?: boolean;
  ready?: boolean;
  onboarded: boolean;
  place: number | null;
}

export interface DamageEvent {
  id: string;
  text: string;
  kind: 'duel' | 'ffa' | 'mystery' | 'accusation' | 'collapse' | 'poison' | 'trap' | 'shield' | 'heal' | 'elim' | 'info';
}

export interface PublicMiniGame {
  id: string;
  kind: MiniGameKind;
  mode: MiniGameMode;
  playerIds: string[];
  hex: Axial | null;
  status: 'waiting' | 'running' | 'done';
}

export interface PublicEncounter {
  hex: Axial;
  playerIds: string[];
  kind: 'solo' | 'pair' | 'ffa';
}

export interface TriviaPublic {
  id: string;
  prompt: string;
  options: string[];
}

export interface PlayerPrompt {
  type:
    | 'role'
    | 'move'
    | 'mystery'
    | 'encounter'
    | 'poison'
    | 'minigame'
    | 'wait'
    | 'spectate'
    | 'summary'
    | 'lobby'
    | 'ready';
  message?: string;
  legalMoves?: Axial[];
  canStay?: boolean;
  canCraftShield?: boolean;
  canCraftMedkit?: boolean;
  canAccuse?: boolean;
  accusationTargets?: { id: string; name: string }[];
  poisonTargets?: { id: string; name: string }[];
  poisonReady?: boolean;
  encounterPartners?: { id: string; name: string }[];
  miniGame?: {
    id: string;
    kind: MiniGameKind;
    mode: MiniGameMode;
    trivia?: TriviaPublic;
    edgeActive: boolean;
    durationMs: number;
  };
}

export interface PrivatePlayerState {
  playerId: string;
  role: Role | null;
  resources: Resources;
  edge: number;
  accusationUsed: boolean;
  accusationResult: 'correct' | 'wrong' | null;
  accusationRound: number | null;
  selectedAccusation: string | null;
  selectedCraft: CraftItem | null;
  selectedMove: Axial | null;
  selectedEncounter: EncounterChoice | null;
  selectedPoison: string | null;
  prompt: PlayerPrompt;
  submittedMystery: boolean;
  submittedPoison: boolean;
  submittedMiniGame: boolean;
  miniGameMissed: boolean;
}

export interface PhaseScope {
  roomCode: string;
  matchId: string | null;
  phaseId: number;
}

export interface PublicRoomState extends PhaseScope {
  phase: Phase;
  round: number;
  phaseEndsAt: number | null;
  phaseStartedAt: number | null;
  serverNow: number;
  players: PublicPlayer[];
  map: PublicHex[];
  joinUrl: string;
  joinUrlOverride: string | null;
  joinUrlLocked: boolean;
  lanCandidates: string[];
  damageFeed: DamageEvent[];
  lastSummary: DamageEvent[];
  encounters: PublicEncounter[];
  miniGames: PublicMiniGame[];
  winnerId: string | null;
  warningRing: 1 | 2 | null;
  activeRing: 0 | 1 | 2;
  collapseCountdown: number | null;
  suddenDeath: boolean;
  readyCount: number;
  readyNeeded: number;
  playerCount: number;
  minPlayers: number;
  maxPlayers: number;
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
  safe: 'Safe Camp',
  trap: 'Trap / Danger',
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
