import type { Phase, PublicMiniGame, PublicRoomState } from '../../../shared/types.ts';

export type ScoreCue =
  | 'silence'
  | 'lobby'
  | 'explore'
  | 'board-tension'
  | 'lineup'
  | 'combat'
  | 'collapse'
  | 'showdown';

export interface ScoreCueInput {
  phase: Phase | null;
  showdown: boolean;
  suddenDeath: boolean;
  outerWarning: boolean;
  collapsedRatio: number;
  lowestLifeRatio: number;
  lineupPending: boolean;
  cinematicActive: boolean;
  roundUp: boolean;
  muted: boolean;
}

export interface ScoreState {
  cue: ScoreCue;
  intensity: number;
  tension: number;
}

export const SCORE_CUES: readonly ScoreCue[] = [
  'silence',
  'lobby',
  'explore',
  'board-tension',
  'lineup',
  'combat',
  'collapse',
  'showdown',
];

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

export function contestLineupPending(
  phase: Phase | null,
  miniGames: Array<Pick<PublicMiniGame, 'mode' | 'playStarted'>> | undefined,
): boolean {
  return phase === 'MINIGAMES_AND_BOXES' && Boolean(miniGames?.some((game) => game.mode !== 'solo' && game.playStarted === false));
}

export function scoreInputFromPublic(
  pub: PublicRoomState | null | undefined,
  options: { cinematicActive?: boolean; muted?: boolean } = {},
): ScoreCueInput {
  if (!pub) {
    return {
      phase: null,
      showdown: false,
      suddenDeath: false,
      outerWarning: false,
      collapsedRatio: 0,
      lowestLifeRatio: 1,
      lineupPending: false,
      cinematicActive: Boolean(options.cinematicActive),
      roundUp: false,
      muted: Boolean(options.muted),
    };
  }
  const hexCount = Math.max(1, pub.map.length);
  const collapsed = pub.map.filter((hex) => hex.collapsed).length;
  const alive = pub.players.filter((player) => player.isAlive);
  const lowestLives = alive.length ? Math.min(...alive.map((player) => player.lives)) : pub.maxLives;
  const maxLives = Math.max(1, pub.maxLives);
  return {
    phase: pub.phase,
    showdown: pub.showdown,
    suddenDeath: pub.suddenDeath,
    outerWarning: pub.outerWarning,
    collapsedRatio: collapsed / hexCount,
    lowestLifeRatio: lowestLives / maxLives,
    lineupPending: contestLineupPending(pub.phase, pub.miniGames),
    cinematicActive: Boolean(options.cinematicActive),
    roundUp: Boolean(pub.roundUpBanner),
    muted: Boolean(options.muted),
  };
}

export function selectScoreState(input: ScoreCueInput): ScoreState {
  const collapsed = clamp01(input.collapsedRatio);
  const danger = clamp01(1 - input.lowestLifeRatio);
  const tension = clamp01(collapsed * 0.55 + danger * 0.45 + (input.outerWarning ? 0.22 : 0) + (input.suddenDeath ? 0.18 : 0));

  if (input.muted || !input.phase || input.cinematicActive || input.phase === 'GAME_OVER') {
    return { cue: 'silence', intensity: 0, tension };
  }
  if (input.phase === 'LOBBY') {
    return { cue: 'lobby', intensity: 0.24, tension: 0.12 };
  }
  if (input.showdown) {
    return { cue: 'showdown', intensity: 0.58, tension: 1 };
  }
  if (input.lineupPending || input.phase === 'ENCOUNTER_DECISION') {
    return { cue: 'lineup', intensity: 0.82, tension: clamp01(0.62 + tension * 0.3) };
  }
  if (input.phase === 'MINIGAMES_AND_BOXES') {
    return { cue: 'combat', intensity: 0.9, tension: clamp01(0.7 + tension * 0.3) };
  }
  if (input.phase === 'ROUND_SUMMARY_AND_COLLAPSE' || input.roundUp) {
    return { cue: 'collapse', intensity: 0.92, tension: 1 };
  }
  if (input.phase === 'ROLE_REVEAL') {
    return { cue: 'explore', intensity: 0.4, tension: 0.28 };
  }
  if (tension >= 0.34 || input.outerWarning || input.suddenDeath || input.collapsedRatio >= 0.22 || input.lowestLifeRatio <= 0.4) {
    return { cue: 'board-tension', intensity: clamp01(0.62 + tension * 0.28), tension };
  }
  return { cue: 'explore', intensity: clamp01(0.4 + collapsed * 0.22 + danger * 0.18), tension };
}
