import type { MiniGameKind, ResourceKind, Resources } from './types.ts';

export const RESOURCE_KINDS = ['wood', 'food', 'iron'] as const satisfies readonly ResourceKind[];

export const RESOURCE_LABELS: Record<ResourceKind, string> = {
  wood: 'Wood',
  food: 'Food',
  iron: 'Iron',
};

export const BANK_TRADE_GIVE = 3;

export function isResourceKind(value: unknown): value is ResourceKind {
  return value === 'wood' || value === 'food' || value === 'iron';
}

export function bankTradeGiveOptions(resources: Resources): ResourceKind[] {
  return RESOURCE_KINDS.filter((kind) => resources[kind] >= BANK_TRADE_GIVE);
}

export function bankTradeDisabledReason(resources: Resources): string | null {
  return bankTradeGiveOptions(resources).length > 0 ? null : `Need ${BANK_TRADE_GIVE} of one resource`;
}

export function bankTradeNeedMessage(give: ResourceKind): string {
  return `Need ${BANK_TRADE_GIVE} ${RESOURCE_LABELS[give]}`;
}

export const CRAFT_COSTS = {
  shield: { wood: 2, food: 1, iron: 1 },
  extraLife: { wood: 1, food: 2, iron: 1 },
  medkit: { wood: 1, food: 2, iron: 1 },
  doubleMove: { wood: 1, food: 1, iron: 1 },
  cloak: { wood: 1, food: 1, iron: 2 },
} as const satisfies Record<string, Resources>;

export function canAfford(resources: Resources, cost: Resources): boolean {
  return resources.wood >= cost.wood && resources.food >= cost.food && resources.iron >= cost.iron;
}

export function spendResources(resources: Resources, cost: Resources): void {
  resources.wood -= cost.wood;
  resources.food -= cost.food;
  resources.iron -= cost.iron;
}

export function craftNeedMessage(cost: Resources): string {
  const parts = [
    cost.wood > 0 ? `${cost.wood} Wood` : null,
    cost.food > 0 ? `${cost.food} Food` : null,
    cost.iron > 0 ? `${cost.iron} Iron` : null,
  ].filter((part): part is string => Boolean(part));
  if (parts.length <= 1) return `Need ${parts[0] ?? 'resources'}`;
  if (parts.length === 2) return `Need ${parts[0]} and ${parts[1]}`;
  return `Need ${parts[0]}, ${parts[1]} and ${parts[2]}`;
}

export function craftMissingMessage(have: Resources, cost: Resources): string | null {
  const missing = {
    wood: Math.max(0, cost.wood - have.wood),
    food: Math.max(0, cost.food - have.food),
    iron: Math.max(0, cost.iron - have.iron),
  };
  if (missing.wood + missing.food + missing.iron <= 0) return null;
  return craftNeedMessage(missing);
}

export function craftDisabledReason(
  item: 'shield' | 'extraLife' | 'doubleMove' | 'cloak',
  state: {
    resources: Resources;
    shields: number;
    lives: number;
    maxLives: number;
    doubleMoveArmed?: boolean;
    cloaked?: boolean;
    pendingShield?: boolean;
    pendingExtraLives?: number;
    paused?: boolean;
  },
): string | null {
  if (state.paused) return 'Paused';
  if (item === 'shield') {
    if (state.shields > 0 || state.pendingShield) return 'Already shielded';
    return craftMissingMessage(state.resources, CRAFT_COSTS.shield);
  }
  if (item === 'extraLife') {
    if (state.lives + (state.pendingExtraLives ?? 0) >= state.maxLives) return 'Max lives';
    return craftMissingMessage(state.resources, CRAFT_COSTS.extraLife);
  }
  if (item === 'cloak') {
    if (state.cloaked) return 'Already cloaked';
    return craftMissingMessage(state.resources, CRAFT_COSTS.cloak);
  }
  if (state.doubleMoveArmed) return null;
  return craftMissingMessage(state.resources, CRAFT_COSTS.doubleMove);
}

export function formatCraftCost(cost: Resources): string {
  return [
    cost.wood > 0 ? `${cost.wood} Wood` : null,
    cost.food > 0 ? `${cost.food} Food` : null,
    cost.iron > 0 ? `${cost.iron} Iron` : null,
  ].filter(Boolean).join(' + ');
}

export function formatResourceList(resources: Resources): string {
  const parts = RESOURCE_KINDS
    .filter((kind) => resources[kind] > 0)
    .map((kind) => `${resources[kind]} ${RESOURCE_LABELS[kind]}`);
  if (parts.length === 0) return 'nothing';
  if (parts.length === 1) return parts[0]!;
  if (parts.length === 2) return `${parts[0]} and ${parts[1]}`;
  return `${parts[0]}, ${parts[1]} and ${parts[2]}`;
}

export function playerTradeFeedText(
  fromName: string,
  toName: string,
  offer: Resources,
  request: Resources,
): string {
  return `${fromName} traded ${formatResourceList(offer)} to ${toName} for ${formatResourceList(request)}.`;
}

export function bankTradeFeedText(playerName: string, give: ResourceKind, receive: ResourceKind): string {
  return `${playerName} traded ${BANK_TRADE_GIVE} ${RESOURCE_LABELS[give]} to the Bank for 1 ${RESOURCE_LABELS[receive]}.`;
}

export const MURDERER_MIN_PLAYERS = 4;
export const RECRUIT_MIN_PLAYERS = 8;
export const RECRUIT_LIVES = 4;
export const ROUND_UP_COUNT = 2;
export const ROUND_UP_MIN_ALIVE = 3;

export const TAP_TO_START_MS = 18_000;
export const DUEL_ACCEPT_MS = 12_000;
export const HEX_TAP_MS = 12_000;
export const QUICK_DRAW_SPRINT_MS = 12_000;
export const SPEED_TAP_MS = 10_000;
export const LOBBY_COUNTDOWN_MS = 120_000;
export const LOBBY_ADD_TIME_MS = 60_000;
export const ALL_READY_COUNTDOWN_MS = 5_000;
export const WASHUP_AUTO_CONTINUE_MS = 5_000;
export const ANSWER_REVEAL_MS = 5_000;
export const LOBBY_WAITING_FOR_PLAYERS = 'Waiting for more players to join...';

function wholeSeconds(ms: number): number {
  return ms / 1000;
}

export function formatMmSs(remainMs: number): string {
  const totalSeconds = Math.max(0, Math.ceil(remainMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

export const GAME_TITLES: Record<MiniGameKind, string> = {
  precision: 'Precision Stop',
  trivia: 'Trivia',
  blind: 'Blind Clock',
  reaction: 'Reaction',
  estimate: 'Estimate',
  memory: 'Memory Flash',
  math: 'Quick Math Sprint',
  higher_lower: 'Higher or Lower',
  tic_tac_toe: 'Tic-Tac-Toe',
  split_or_steal: 'Trust or Trick',
  connect_four: 'Four in a Row',
  rps: 'Rock Paper Scissors',
  hex_tap: 'Hex Tap',
  quick_draw: 'Quick Draw',
  hot_potato: 'Hot Potato Bomb',
  speed_tap: 'Speed Tap Race',
  card_higher_lower: 'Higher or Lower',
  guess_nearest: 'Guess the Nearest',
  cut_the_wire: 'Cut the Wire',
  hex_snipe: 'Hex Snipe',
  wordle: 'Four Letter Dash',
  pointless: 'Obscure',
};

export function trustOrTrickChoiceLabel(choice: 'split' | 'steal' | null | undefined): string {
  if (choice === 'steal') return 'Trick';
  if (choice === 'split') return 'Trust';
  return '?';
}

const SPEED_TIEBREAK_NOTES: Partial<Record<MiniGameKind, string>> = {
  trivia: 'If everyone is right, slowest to lock in still loses.',
  math: 'If everyone is right, slowest to lock in still loses.',
  higher_lower: 'If everyone is right, slowest to lock in still loses.',
  memory: 'If everyone finishes the pattern, slowest to lock in still loses.',
  card_higher_lower: 'If scores tie, slowest to lock in still loses.',
  guess_nearest: 'If guesses are equally close, slowest to lock in still loses.',
  estimate: 'If guesses are equally close, slowest to lock in still loses.',
  pointless: 'If scores tie, slowest to lock in still loses.',
};

export function speedTieBreakNote(kind: MiniGameKind, mode: '1v1' | 'ffa' | 'brawl' | 'solo'): string | null {
  if (mode === 'solo') return null;
  return SPEED_TIEBREAK_NOTES[kind] ?? null;
}

export function usesSpeedTieBreak(kind: MiniGameKind): boolean {
  return Boolean(SPEED_TIEBREAK_NOTES[kind]);
}

export const GAME_RULES: Record<MiniGameKind, string> = {
  precision: 'Watch the marker slide. Tap Stop when it sits in the gold target zone.',
  trivia: 'Pick the correct answer before time runs out.',
  blind: 'Target: 7.0 seconds. Count in your head once GO appears. The timer stays hidden. Tap STOP as close to 7.0s as you can.',
  reaction: 'Wait for the screen to turn green, then tap as fast as you can.',
  estimate: 'Guess the number as closely as you can.',
  memory: 'Remember the order the boxes are highlighted and repeat it',
  math: 'Solve each problem and tap the right answer.',
  higher_lower: 'Tap the side that is higher or lower, as the prompt asks.',
  tic_tac_toe: 'Take turns placing your mark. Get three in a row to win.',
  split_or_steal: 'Pick Trust or Trick in secret. Both Trust survive. Trick beats Trust.',
  connect_four: 'Take turns dropping a disc. Get four in a row to win.',
  rps: 'Throw rock, paper, or scissors. First to 2 round wins takes the duel.',
  hex_tap: 'Tap lit hexes = +1\nRed decoy hexes = -1\nStarts slow, then speeds up\nHighest score wins',
  quick_draw: `Wait for TAP!, then tap as fast as you can for ${wholeSeconds(QUICK_DRAW_SPRINT_MS)} seconds. Do not tap during WAIT: each early tap is -1 and adds a 2s delayed start.`,
  hot_potato: 'If you hold the bomb, tap another player to pass it. If it blows in your hands, you lose a life.',
  speed_tap: `Tap the big button as many times as you can in ${wholeSeconds(SPEED_TAP_MS)} seconds. Fewest taps loses.`,
  card_higher_lower: '2 is low, Ace is high. Guess Higher or Lower on each flip. A matching rank is a push and still scores. Most points wins.',
  guess_nearest: 'Type a number and submit. Closest guess wins.',
  cut_the_wire: 'Take turns cutting one wire. One wire is live. If you cut it, the bomb goes off and you lose a life.',
  hex_snipe: 'Hide 2 tokens on your 7-hex grid, then fire 3 shots at the other grid. Most hits wins.',
  wordle: 'Guess the 4-letter word in 6 tries. Green is exact, yellow is the right letter in the wrong spot.',
  pointless: 'Name something in the category. Lowest score wins. A score of 0 is perfect.',
};
