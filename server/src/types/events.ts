import type {
  Avatar,
  Axial,
  CraftItem,
  EncounterChoice,
  MysteryChoice,
  PhaseScope,
  StateSyncPayload,
} from '../../../shared/types.ts';

export interface HostCreatePayload {
  hostKey: string;
}

export interface HostSession {
  roomCode: string;
  hostToken: string;
}

export interface HostSetJoinUrlPayload extends PhaseScope {
  joinUrl: string | null;
}

export type PlayerJoinPayload = {
  roomCode: string;
} & ({ name: string; avatar: Avatar; playerToken?: never } | { playerToken: string });

export interface PlayerMovePayload {
  q: number;
  r: number;
}

export interface PlayerCraftPayload {
  item: CraftItem | null;
}

export interface PlayerAccusePayload {
  targetId: string | null;
}

export interface PlayerMysteryPayload {
  choice: MysteryChoice;
}

export interface PlayerEncounterPayload {
  choice: EncounterChoice;
}

export interface PlayerPoisonPayload {
  targetId: string;
}

export interface MiniGameSubmitPayload {
  gameId: string;
  triviaIndex?: number;
  elapsedMs?: number;
  noShow?: boolean;
}

export interface ServerToClientEvents {
  'state:sync': (payload: StateSyncPayload) => void;
  'room:error': (payload: { message: string }) => void;
  'session:ended': (payload: { reason: 'room-ended' | 'replaced' | 'kicked' }) => void;
}

export interface ClientToServerEvents {
  'host:create': (payload: HostCreatePayload, ack?: (res: HostAck) => void) => void;
  'host:resume': (payload: HostSession, ack?: (res: HostAck) => void) => void;
  'host:start': (payload: PhaseScope) => void;
  'host:setJoinUrl': (payload: HostSetJoinUrlPayload) => void;
  'host:fillBots': (payload: PhaseScope) => void;
  'host:kick': (payload: PhaseScope & { playerId: string }) => void;
  'host:kickAfk': (payload: PhaseScope) => void;
  'host:skipTimer': (payload: PhaseScope) => void;
  'host:playAgain': (payload: PhaseScope) => void;
  'host:endRoom': (payload: PhaseScope) => void;
  'player:join': (payload: PlayerJoinPayload, ack?: (res: PlayerAck) => void) => void;
  'player:onboarded': (payload: PhaseScope) => void;
  'player:ready': (payload: PhaseScope) => void;
  'player:move': (payload: PhaseScope & PlayerMovePayload) => void;
  'player:craft': (payload: PhaseScope & PlayerCraftPayload) => void;
  'player:accuse': (payload: PhaseScope & PlayerAccusePayload) => void;
  'player:mystery': (payload: PhaseScope & PlayerMysteryPayload) => void;
  'player:encounter': (payload: PhaseScope & PlayerEncounterPayload) => void;
  'player:poison': (payload: PhaseScope & PlayerPoisonPayload) => void;
  'player:skipPoison': (payload: PhaseScope) => void;
  'player:minigame': (payload: PhaseScope & MiniGameSubmitPayload) => void;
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
