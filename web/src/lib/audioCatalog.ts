import type { ScoreCue } from './scoreCue.js';

export type MusicTrackId = 'explore' | 'battle' | 'finale' | 'victory';

export type SfxId =
  | 'war-horn'
  | 'war-horn-long'
  | 'hex-collapse'
  | 'heart-loss'
  | 'heavy-hit'
  | 'elim-crash'
  | 'rock-break'
  | 'rock-fall'
  | 'wood-break'
  | 'shield-block'
  | 'punch-heavy'
  | 'punch-medium'
  | 'tap-light'
  | 'tick-wood'
  | 'tick-wood-hard'
  | 'bell-win'
  | 'bell-life'
  | 'metal-craft'
  | 'soft-draw'
  | 'step-grass'
  | 'join-door'
  | 'coins'
  | 'coins-short'
  | 'ready-latch'
  | 'ui-click'
  | 'card-flip'
  | 'card-place'
  | 'draw-knife'
  | 'knife-slice'
  | 'leather-drop'
  | 'cloth-whoosh'
  | 'creak-suspense'
  | 'chop-craft';

export type GameSoundCue =
  | 'join'
  | 'roundStart'
  | 'countdownTick'
  | 'blindCountdownTick'
  | 'blindGo'
  | 'moveThud'
  | 'tileCollapse'
  | 'pickup'
  | 'craftShield'
  | 'craftLife'
  | 'craftMove'
  | 'craftCloak'
  | 'trade'
  | 'ready'
  | 'ui'
  | 'clash'
  | 'duelHorn'
  | 'win'
  | 'loss'
  | 'draw'
  | 'shielded'
  | 'murderSting'
  | 'accuseSuspense'
  | 'accuseCorrect'
  | 'accuseWrong'
  | 'memoryStep'
  | 'memoryCue'
  | 'cardFlip'
  | 'cardCorrect'
  | 'cardWrong'
  | 'coinFlip'
  | 'showdown'
  | 'victory'
  | 'cannon'
  | 'quickDrawGo'
  | 'quickDrawTap'
  | 'quickDrawPenalty'
  | 'crackingWarn'
  | 'cinematicReveal'
  | 'cinematicCannon'
  | 'wireSnip'
  | 'wireBoom'
  | 'snipeHit'
  | 'snipeMiss'
  | 'wordleGuess'
  | 'wordleSolved';

export const MUSIC_TRACKS: Record<MusicTrackId, string> = {
  explore: '/audio/music/chest-of-adventure.mp3',
  battle: '/audio/music/wasteland-showdown.mp3',
  finale: '/audio/music/heroic-demise.mp3',
  victory: '/audio/music/victory-fanfare.mp3',
};

export const SFX_FILES: Record<SfxId, string> = {
  'war-horn': '/audio/sfx/war-horn.mp3',
  'war-horn-long': '/audio/sfx/war-horn-long.mp3',
  'hex-collapse': '/audio/sfx/hex-collapse.mp3',
  'heart-loss': '/audio/sfx/heart-loss.mp3',
  'heavy-hit': '/audio/sfx/heavy-hit.mp3',
  'elim-crash': '/audio/sfx/elim-crash.mp3',
  'rock-break': '/audio/sfx/rock-break.mp3',
  'rock-fall': '/audio/sfx/rock-fall.mp3',
  'wood-break': '/audio/sfx/wood-break.mp3',
  'shield-block': '/audio/sfx/shield-block.mp3',
  'punch-heavy': '/audio/sfx/punch-heavy.mp3',
  'punch-medium': '/audio/sfx/punch-medium.mp3',
  'tap-light': '/audio/sfx/tap-light.mp3',
  'tick-wood': '/audio/sfx/tick-wood.mp3',
  'tick-wood-hard': '/audio/sfx/tick-wood-hard.mp3',
  'bell-win': '/audio/sfx/bell-win.mp3',
  'bell-life': '/audio/sfx/bell-life.mp3',
  'metal-craft': '/audio/sfx/metal-craft.mp3',
  'soft-draw': '/audio/sfx/soft-draw.mp3',
  'step-grass': '/audio/sfx/step-grass.mp3',
  'join-door': '/audio/sfx/join-door.mp3',
  coins: '/audio/sfx/coins.mp3',
  'coins-short': '/audio/sfx/coins-short.mp3',
  'ready-latch': '/audio/sfx/ready-latch.mp3',
  'ui-click': '/audio/sfx/ui-click.mp3',
  'card-flip': '/audio/sfx/card-flip.mp3',
  'card-place': '/audio/sfx/card-place.mp3',
  'draw-knife': '/audio/sfx/draw-knife.mp3',
  'knife-slice': '/audio/sfx/knife-slice.mp3',
  'leather-drop': '/audio/sfx/leather-drop.mp3',
  'cloth-whoosh': '/audio/sfx/cloth-whoosh.mp3',
  'creak-suspense': '/audio/sfx/creak-suspense.mp3',
  'chop-craft': '/audio/sfx/chop-craft.mp3',
};

export const PRELOAD_SFX: readonly SfxId[] = [
  'war-horn',
  'hex-collapse',
  'heart-loss',
  'shield-block',
  'punch-heavy',
  'punch-medium',
  'tick-wood',
  'tick-wood-hard',
  'tap-light',
  'step-grass',
  'coins',
  'ready-latch',
  'ui-click',
];

export const GAME_SOUND_CUES: readonly GameSoundCue[] = [
  'join',
  'roundStart',
  'countdownTick',
  'blindCountdownTick',
  'blindGo',
  'moveThud',
  'tileCollapse',
  'pickup',
  'craftShield',
  'craftLife',
  'craftMove',
  'craftCloak',
  'trade',
  'ready',
  'ui',
  'clash',
  'duelHorn',
  'win',
  'loss',
  'draw',
  'shielded',
  'murderSting',
  'accuseSuspense',
  'accuseCorrect',
  'accuseWrong',
  'memoryStep',
  'memoryCue',
  'cardFlip',
  'cardCorrect',
  'cardWrong',
  'coinFlip',
  'showdown',
  'victory',
  'cannon',
  'quickDrawGo',
  'quickDrawTap',
  'quickDrawPenalty',
  'crackingWarn',
  'cinematicReveal',
  'cinematicCannon',
  'wireSnip',
  'wireBoom',
  'snipeHit',
  'snipeMiss',
  'wordleGuess',
  'wordleSolved',
];

const CUE_SFX: Record<GameSoundCue, readonly SfxId[]> = {
  join: ['join-door'],
  roundStart: ['war-horn'],
  countdownTick: ['tick-wood'],
  blindCountdownTick: ['tick-wood-hard'],
  blindGo: ['punch-medium', 'bell-win'],
  moveThud: ['step-grass'],
  tileCollapse: ['hex-collapse'],
  pickup: ['coins'],
  craftShield: ['metal-craft', 'shield-block'],
  craftLife: ['bell-life'],
  craftMove: ['draw-knife'],
  craftCloak: ['cloth-whoosh'],
  trade: ['leather-drop', 'coins-short'],
  ready: ['ready-latch'],
  ui: ['ui-click'],
  clash: ['war-horn', 'punch-heavy'],
  duelHorn: ['war-horn'],
  win: ['bell-win'],
  loss: ['heart-loss', 'heavy-hit'],
  draw: ['soft-draw'],
  shielded: ['shield-block'],
  murderSting: ['war-horn-long', 'heavy-hit'],
  accuseSuspense: ['creak-suspense'],
  accuseCorrect: ['bell-win', 'punch-medium'],
  accuseWrong: ['elim-crash'],
  memoryStep: ['tick-wood-hard'],
  memoryCue: ['ui-click'],
  cardFlip: ['card-flip'],
  cardCorrect: ['card-place', 'coins-short'],
  cardWrong: ['wood-break'],
  coinFlip: ['coins'],
  showdown: ['war-horn-long'],
  victory: ['bell-win'],
  cannon: ['elim-crash', 'rock-break'],
  quickDrawGo: ['knife-slice'],
  quickDrawTap: ['punch-medium'],
  quickDrawPenalty: ['punch-heavy'],
  crackingWarn: ['rock-fall'],
  cinematicReveal: ['cloth-whoosh', 'punch-medium'],
  cinematicCannon: ['elim-crash', 'rock-break'],
  wireSnip: ['knife-slice'],
  wireBoom: ['elim-crash', 'rock-break'],
  snipeHit: ['punch-medium'],
  snipeMiss: ['tap-light'],
  wordleGuess: ['card-place'],
  wordleSolved: ['bell-win'],
};

export function trackForCue(cue: ScoreCue): MusicTrackId | null {
  if (cue === 'silence') return null;
  if (cue === 'lobby' || cue === 'explore' || cue === 'board-tension') return 'explore';
  if (cue === 'lineup' || cue === 'combat' || cue === 'collapse') return 'battle';
  if (cue === 'showdown') return 'finale';
  return null;
}

export function musicVolumeForCue(cue: ScoreCue, intensity: number): number {
  const heat = Math.max(0, Math.min(1, intensity));
  if (cue === 'lobby') return 0.34;
  if (cue === 'explore') return 0.38 + heat * 0.06;
  if (cue === 'board-tension') return 0.42 + heat * 0.06;
  if (cue === 'lineup') return 0.46 + heat * 0.05;
  if (cue === 'combat' || cue === 'collapse') return 0.48 + heat * 0.06;
  if (cue === 'showdown') return 0.5 + heat * 0.06;
  return 0;
}

export function sfxForCue(cue: GameSoundCue): readonly SfxId[] {
  return CUE_SFX[cue];
}

const BUZZ_SFX: ReadonlySet<SfxId> = new Set(['hex-collapse', 'rock-fall', 'creak-suspense']);

export function sfxGainForId(id: SfxId): number {
  return BUZZ_SFX.has(id) ? 0.5 : 1;
}

export function allAudioUrls(): string[] {
  return [...Object.values(MUSIC_TRACKS), ...Object.values(SFX_FILES)];
}
