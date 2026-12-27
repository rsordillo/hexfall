import type { PublicMiniGame, PublicRoomState } from '../../../shared/types.ts';

export function contestWaiting(game: PublicMiniGame): boolean {
  return game.mode !== 'solo' && game.playStarted === false;
}

export type HostCenterStage = 'winner' | 'lineup' | 'showdown' | 'blind' | 'fights' | 'map';

export function rivalOutCount(
  players: Array<{ id: string; isAlive: boolean }>,
  winnerId: string | null | undefined,
): number {
  return players.filter((player) => !player.isAlive && player.id !== winnerId).length;
}

export function contestLineupPending(
  pub: Pick<PublicRoomState, 'phase'> & { miniGames?: PublicMiniGame[] },
): boolean {
  return pub.phase === 'MINIGAMES_AND_BOXES' && Boolean(pub.miniGames?.some(contestWaiting));
}

export function liveHostFights(
  pub: Pick<PublicRoomState, 'phase' | 'showdown'> & { miniGames?: PublicMiniGame[] },
): PublicMiniGame[] {
  if (pub.phase !== 'MINIGAMES_AND_BOXES' || pub.showdown) return [];
  return (pub.miniGames ?? []).filter((game) => game.kind !== 'blind' && !contestWaiting(game));
}

export function hostCenterStage(
  pub: Pick<PublicRoomState, 'phase' | 'showdown'> & { miniGames?: PublicMiniGame[] },
): HostCenterStage {
  if (pub.phase === 'GAME_OVER') return 'winner';
  if (contestLineupPending(pub)) return 'lineup';
  if (pub.showdown) return 'showdown';
  if (pub.miniGames?.some((game) => game.kind === 'blind' && game.blindClock)) return 'blind';
  if (liveHostFights(pub).length > 0) return 'fights';
  return 'map';
}
