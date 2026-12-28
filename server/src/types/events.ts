import type {
  AgeBracket,
  Avatar,
  Axial,
  CraftItem,
  EncounterChoice,
  ResourceKind,
  Resources,
  StateSyncPayload,
} from '../../../shared/types.ts';

export interface HostCreatePayload {
  hostToken?: string;
  requestId?: string;
}

export interface HostStartPayload {
  roomCode: string;
  hostToken: string;
}

export interface HostSetJoinUrlPayload {
  roomCode: string;
  hostToken: string;
  joinUrl: string | null;
}

export interface HostSetIncludeTriviaPayload {
  roomCode: string;
  hostToken: string;
  includeTrivia: boolean;
}

export interface HostSetIncludeMassBrawlPayload {
  roomCode: string;
  hostToken: string;
  includeMassBrawl: boolean;
}

export interface HostSetIncludeMurdererPayload {
  roomCode: string;
  hostToken: string;
  includeMurderer: boolean;
}

export interface HostToggleMiniGamePayload {
  roomCode: string;
  hostToken: string;
  kind: string;
  enabled: boolean;
}

export interface HostEnableAllMiniGamesPayload {
  roomCode: string;
  hostToken: string;
}

export interface PlayerJoinPayload {
  roomCode: string;
  name: string;
  avatar: Avatar;
  ageBracket?: AgeBracket;
  playerToken?: string;
}

export interface PlayerMovePayload {
  q: number;
  r: number;
}

export interface PlayerCraftPayload {
  item: CraftItem;
}

export interface PlayerBankTradePayload {
  giveResource: ResourceKind;
  receiveResource: ResourceKind;
}

export interface PlayerAccusePayload {
  targetId: string;
}

export interface PlayerEncounterPayload {
  choice: EncounterChoice;
}

export interface PlayerPoisonPayload {
  targetId: string;
}

export interface PlayerRecruitPayload {
  targetId: string;
}

export interface MiniGameSubmitPayload {
  gameId: string;
  scoreHint?: number;
  precisionPos?: number;
  triviaIndex?: number;
  elapsedMs?: number;
  reactionMs?: number;
  falseStart?: boolean;
  estimateGuess?: number;
  guessNearestGuess?: number;
  pointlessAnswer?: string;
  pointlessAccept?: string;
  pointlessDraft?: string;
  memoryTap?: number;
  mathIndex?: number;
  higherLowerPick?: 'left' | 'right';
  tttIndex?: number;
  splitChoice?: 'split' | 'steal';
  connectFourCol?: number;
  rpsThrow?: 'rock' | 'paper' | 'scissors';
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
}

export interface PlayerDuelRequestPayload {
  targetId: string;
}

export interface PlayerDuelRespondPayload {
  accept: boolean;
}

export interface PlayerTradeOfferPayload {
  toPlayerId?: string;
  toPlayerIds?: string[];
  offer: Resources;
  request: Resources;
}

export interface PlayerTradeRespondPayload {
  offerId: string;
  action: 'accept' | 'decline';
}

export interface PlayerTradeCancelPayload {
  offerId?: string;
}

export interface ServerToClientEvents {
  'state:sync': (payload: StateSyncPayload) => void;
  'room:error': (payload: { message: string }) => void;
  'session:ended': (payload: { reason: 'room-ended' | 'replaced' | 'kicked' }) => void;
  toast: (payload: { message: string }) => void;
}

export interface ClientToServerEvents {
  'host:create': (payload: HostCreatePayload, ack?: (res: HostAck) => void) => void;
  'host:resume': (payload: { roomCode: string; hostToken: string }, ack?: (res: HostAck) => void) => void;
  'host:start': (payload: HostStartPayload) => void;
  'host:addLobbyTime': (payload: HostStartPayload) => void;
  'host:setJoinUrl': (payload: HostSetJoinUrlPayload) => void;
  'host:fillBots': (payload: HostStartPayload) => void;
  'host:setBotCount': (payload: HostStartPayload & { count: number }) => void;
  'host:setIncludeTrivia': (payload: HostSetIncludeTriviaPayload) => void;
  'host:setIncludeMassBrawl': (payload: HostSetIncludeMassBrawlPayload) => void;
  'host:setIncludeMurderer': (payload: HostSetIncludeMurdererPayload) => void;
  'host:toggleMiniGame': (payload: HostToggleMiniGamePayload) => void;
  'host:enableAllMiniGames': (payload: HostEnableAllMiniGamesPayload) => void;
  'host:kick': (payload: HostStartPayload & { playerId: string }) => void;
  'host:kickAfk': (payload: HostStartPayload) => void;
  'host:skipTimer': (payload: HostStartPayload) => void;
  'host:pause': (payload: HostStartPayload) => void;
  'host:resumePlay': (payload: HostStartPayload) => void;
  'host:skipPresentation': (payload: HostStartPayload) => void;
  'host:continueRound': (payload: HostStartPayload & { round: number }) => void;
  'host:playAgain': (payload: HostStartPayload) => void;
  'host:endRoom': (payload: HostStartPayload) => void;
  'player:join': (payload: PlayerJoinPayload, ack?: (res: PlayerAck) => void) => void;
  'player:onboarded': () => void;
  'player:ready': () => void;
  'player:move': (payload: PlayerMovePayload) => void;
  'player:craft': (payload: PlayerCraftPayload) => void;
  'player:bankTrade': (payload: PlayerBankTradePayload) => void;
  'player:usePower': (payload: { item: 'shield' | 'extraLife' | 'doubleMove' }) => void;
  'player:accuse': (payload: PlayerAccusePayload) => void;
  'player:encounter': (payload: PlayerEncounterPayload) => void;
  'player:poison': (payload: PlayerPoisonPayload) => void;
  'player:skipPoison': () => void;
  'player:recruit': (payload: PlayerRecruitPayload) => void;
  'player:minigame': (payload: MiniGameSubmitPayload) => void;
  'player:duelRequest': (payload: PlayerDuelRequestPayload) => void;
  'player:duelSkip': () => void;
  'player:duelRespond': (payload: PlayerDuelRespondPayload) => void;
  'player:tradeOffer': (payload: PlayerTradeOfferPayload) => void;
  'player:tradeRespond': (payload: PlayerTradeRespondPayload) => void;
  'player:tradeCancel': (payload?: PlayerTradeCancelPayload) => void;
}

export interface HostAck {
  ok: boolean;
  roomCode?: string;
  hostToken?: string;
  message?: string;
}

export interface PlayerAck {
  ok: boolean;
  playerToken?: string;
  playerId?: string;
  roomCode?: string;
  message?: string;
}

export type { Axial };
