import type { PublicMiniGame, PublicRoomState } from '../../../shared/types.ts';

export type HostCenterStage = 'winner' | 'showdown' | 'blind' | 'map';

export function hostCenterStage(
  pub: Pick<PublicRoomState, 'phase' | 'showdown'> & { miniGames?: PublicMiniGame[] },
): HostCenterStage {
  if (pub.phase === 'GAME_OVER') return 'winner';
  if (pub.showdown) return 'showdown';
  if (pub.miniGames?.some((game) => game.kind === 'blind' && game.blindClock)) return 'blind';
  return 'map';
}
