import type { MiniGameKind, MysteryChoice, ResourceKind, Resources, TileKind } from '../../../shared/types.ts';
import { HEX_TAP_SOLO_PASS } from './hexTap.ts';
import { QUICK_DRAW_SOLO_TARGET, QUICK_DRAW_SPRINT_MS } from './quickDraw.ts';
import { pickRotatingKind, soloMiniGameKinds } from './miniGameRotation.ts';
import type { Rng } from './rng.ts';

export type NormalizedMysteryChoice = 'play' | 'skip';

export const MYSTERY_COMPUTER_ID = 'computer';
export const MYSTERY_COOLDOWN_ROUNDS = 2;
export const MYSTERY_CARD_STREAK = 3;
export const MYSTERY_QUICK_DRAW_TAPS = QUICK_DRAW_SOLO_TARGET;
export const MYSTERY_BLIND_WINDOW_MS = 800;
export const MYSTERY_PRECISION_PASS = 760;

const RESOURCE_KINDS: ResourceKind[] = ['wood', 'food', 'iron'];

export function normalizeMysteryChoice(choice: unknown): NormalizedMysteryChoice | null {
  if (choice === 'skip') return 'skip';
  if (choice === 'play' || choice === 'flip' || choice === 'open') return 'play';
  return null;
}

export function isMysteryPlay(choice: MysteryChoice | null | undefined): boolean {
  return choice === 'play' || choice === 'flip' || choice === 'open';
}

export function hexMysteryAvailable(
  hex: { collapsed: boolean; mysteryAvailableAtRound?: number },
  round: number,
): boolean {
  if (hex.collapsed) return false;
  return round >= (hex.mysteryAvailableAtRound ?? 1);
}

export function consumeHexMystery(
  hex: { mysteryAvailableAtRound?: number },
  round: number,
): void {
  hex.mysteryAvailableAtRound = round + MYSTERY_COOLDOWN_ROUNDS + 1;
}

export function grantRandomResources(resources: Resources, rng: Rng, count = 1): ResourceKind[] {
  const gained: ResourceKind[] = [];
  for (let i = 0; i < count; i++) {
    const kind = rng.pick(RESOURCE_KINDS);
    resources[kind] += 1;
    gained.push(kind);
  }
  return gained;
}

export function hexMysteryRewardKind(tile: TileKind | null | undefined): ResourceKind | null {
  if (tile === 'wood' || tile === 'food' || tile === 'iron') return tile;
  return null;
}

export function rewardLabel(kind: ResourceKind | null): string {
  if (kind === 'wood') return 'Wood';
  if (kind === 'food') return 'Food';
  if (kind === 'iron') return 'Iron';
  return 'a bonus resource';
}

export function grantHexMysteryReward(
  resources: Resources,
  tile: TileKind | null | undefined,
  rng: Rng,
): ResourceKind {
  const hexKind = hexMysteryRewardKind(tile);
  if (hexKind) {
    resources[hexKind] += 1;
    return hexKind;
  }
  return grantRandomResources(resources, rng, 1)[0]!;
}

export function pickMysteryGame(rng: Rng, recent: MiniGameKind[] = [], includeTrivia = false): MiniGameKind {
  return pickRotatingKind(rng, soloMiniGameKinds(includeTrivia), recent);
}

export function pickSoloChallenge(rng: Rng, recent: MiniGameKind[] = []): MiniGameKind {
  return pickMysteryGame(rng, recent);
}

export function mysteryWinCondition(kind: MiniGameKind, reward: string): string {
  switch (kind) {
    case 'tic_tac_toe':
    case 'connect_four':
      return `Beat the bot to win ${reward}!`;
    case 'precision':
      return `Hit the target zone to win ${reward}!`;
    case 'card_higher_lower':
      return `Reach ${MYSTERY_CARD_STREAK} correct in a row to win ${reward}!`;
    case 'hex_tap':
      return `Tap lit hexes = +1\nRed decoy hexes = -1\nHit ${HEX_TAP_SOLO_PASS} to win ${reward}!`;
    case 'quick_draw':
      return `Wait for TAP!, then tap as fast as you can for ${QUICK_DRAW_SPRINT_MS / 1000} seconds. Reach ${MYSTERY_QUICK_DRAW_TAPS} taps to win ${reward}! Tapping early adds a 1s penalty!`;
    case 'blind':
      return `Stop within ${MYSTERY_BLIND_WINDOW_MS / 1000}s of 7 seconds to win ${reward}!`;
    case 'trivia':
      return `Answer both questions correctly to win ${reward}!`;
    default:
      return `Win the Mystery Game to earn ${reward}!`;
  }
}

export function mysteryGameRules(kind: MiniGameKind, reward: string): string {
  return mysteryWinCondition(kind, reward);
}
