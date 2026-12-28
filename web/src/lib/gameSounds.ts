import { sfxForCue, type GameSoundCue, type SfxId } from './audioCatalog.js';
import { playSfx, preloadSfx } from './sfxEngine.js';
import { soundEngine, type AudioRole } from './soundEngine.js';
import { scoreEngine } from './scoreEngine.js';

type CraftCue = 'shield' | 'medkit' | 'extraLife' | 'doubleMove' | 'cloak';

function emit(cue: GameSoundCue, extras: { rate?: number; gain?: number } = {}): void {
  const clips = sfxForCue(cue);
  clips.forEach((id, index) => {
    playSfx(id, {
      rate: extras.rate,
      gain: extras.gain ?? (index === 0 ? 1 : 0.72),
    });
  });
}

export const gameSounds = {
  configure(role: AudioRole): void {
    soundEngine.configure(role);
    preloadSfx();
    if (role === 'host') scoreEngine.preload();
  },

  unlock(): void {
    soundEngine.unlock();
    preloadSfx();
    scoreEngine.preload();
    scoreEngine.resumeIfNeeded();
  },

  isMuted(): boolean {
    return soundEngine.isMuted();
  },

  setMuted(muted: boolean): void {
    soundEngine.setMuted(muted);
  },

  musicVolume(): number {
    return soundEngine.musicLevel();
  },

  sfxVolume(): number {
    return soundEngine.sfxLevel();
  },

  setMusicVolume(volume: number): void {
    soundEngine.setMusicVolume(volume);
  },

  setSfxVolume(volume: number): void {
    soundEngine.setSfxVolume(volume);
  },

  toggleMute(): boolean {
    return soundEngine.toggleMute();
  },

  join(): void {
    emit('join');
  },

  roundStart(): void {
    emit('roundStart');
  },

  countdownTick(secondsLeft: number): void {
    const clamped = Math.max(1, Math.min(5, secondsLeft));
    emit('countdownTick', { rate: 1 + (5 - clamped) * 0.06, gain: 0.7 + (5 - clamped) * 0.06 });
  },

  blindCountdownTick(count: 3 | 2 | 1): void {
    emit('blindCountdownTick', { rate: 1 + (3 - count) * 0.08 });
  },

  blindGo(): void {
    emit('blindGo');
  },

  moveThud(): void {
    emit('moveThud');
  },

  tileCollapse(): void {
    emit('tileCollapse');
  },

  pickup(): void {
    emit('pickup');
  },

  craft(item: CraftCue): void {
    if (item === 'shield') emit('craftShield');
    else if (item === 'medkit' || item === 'extraLife') emit('craftLife');
    else if (item === 'cloak') emit('craftCloak');
    else emit('craftMove');
  },

  trade(): void {
    emit('trade');
  },

  ready(): void {
    emit('ready');
  },

  ui(): void {
    emit('ui');
  },

  clash(): void {
    emit('clash');
  },

  duelHorn(): void {
    emit('duelHorn');
  },

  win(): void {
    emit('win');
  },

  loss(): void {
    emit('loss');
  },

  draw(): void {
    emit('draw');
  },

  shielded(): void {
    emit('shielded');
  },

  murderSting(): void {
    emit('murderSting');
  },

  accuseSuspense(): void {
    emit('accuseSuspense');
  },

  accuseCorrect(): void {
    emit('accuseCorrect');
  },

  accuseWrong(): void {
    emit('accuseWrong');
  },

  memoryStep(tile: number): void {
    emit('memoryStep', { rate: 0.92 + (Math.abs(tile) % 8) * 0.05 });
  },

  memoryCue(): void {
    emit('memoryCue');
  },

  cardFlip(): void {
    emit('cardFlip');
  },

  cardCorrect(): void {
    emit('cardCorrect');
  },

  cardWrong(): void {
    emit('cardWrong');
  },

  coinFlip(): void {
    emit('coinFlip');
  },

  showdown(): void {
    emit('showdown');
  },

  victory(): void {
    emit('victory');
  },

  cannon(): void {
    emit('cannon');
  },

  quickDrawGo(): void {
    emit('quickDrawGo');
  },

  quickDrawTap(): void {
    emit('quickDrawTap');
  },

  quickDrawPenalty(): void {
    emit('quickDrawPenalty');
  },

  crackingWarn(): void {
    emit('crackingWarn');
  },

  wireSnip(): void {
    emit('wireSnip');
  },

  wireBoom(): void {
    emit('wireBoom');
  },

  snipeHit(): void {
    emit('snipeHit');
  },

  snipeMiss(): void {
    emit('snipeMiss');
  },

  wordleGuess(): void {
    emit('wordleGuess');
  },

  wordleSolved(): void {
    emit('wordleSolved');
  },
};

export function cueClips(cue: GameSoundCue): readonly SfxId[] {
  return sfxForCue(cue);
}
