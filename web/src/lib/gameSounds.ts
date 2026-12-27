import {
  playBodyTone,
  playCannonBoom,
  playDrumRoll,
  playFilteredNoise,
  playHarp,
  playHornSwell,
  playMysteryChime,
  playTaiko,
  playTimpani,
  playWarmChord,
  playWoodPluck,
} from './adventureSynth.js';
import { soundEngine, type AudioRole } from './soundEngine.js';

type CraftCue = 'shield' | 'medkit' | 'extraLife' | 'doubleMove';

export const gameSounds = {
  configure(role: AudioRole): void {
    soundEngine.configure(role);
  },

  unlock(): void {
    soundEngine.unlock();
  },

  isMuted(): boolean {
    return soundEngine.isMuted();
  },

  setMuted(muted: boolean): void {
    soundEngine.setMuted(muted);
  },

  toggleMute(): boolean {
    return soundEngine.toggleMute();
  },

  join(): void {
    playWoodPluck(196, 0, 0.05);
    playHarp(293.7, 0.08, 0.04);
    playBodyTone(392, 0.22, 'sine', 0.03, 0.14, 0.28, 0, 900);
  },

  roundStart(): void {
    playDrumRoll(7, 0, 46, 0.2, 0.065);
    playTaiko(0.48, 38, 0.55, 0.32);
    playHornSwell([110, 138.6, 164.8, 220], 1.35, 0.05, 0.18);
    playBodyTone(55, 1.15, 'sine', 0.14, 0.1, 0.18, 0, 160);
  },

  countdownTick(secondsLeft: number): void {
    const clamped = Math.max(1, Math.min(5, secondsLeft));
    const heat = (6 - clamped) / 5;
    playTimpani(0, 52 + heat * 10, 0.18, 0.12 + heat * 0.1);
    playTaiko(0.02, 40, 0.2, 0.1 + heat * 0.06);
    if (clamped <= 2) playDrumRoll(4, 0.04, 58, 0.12, 0.05);
  },

  blindCountdownTick(count: 3 | 2 | 1): void {
    const heat = (4 - count) / 3;
    playTimpani(0, 58 + heat * 8, 0.16, 0.12 + heat * 0.06);
    playWoodPluck(146.8 + heat * 20, 0.02, 0.035);
  },

  blindGo(): void {
    playHornSwell([261.6, 329.6, 392], 0.55, 0.048);
    playTaiko(0, 50, 0.22, 0.16);
    playHarp(523.25, 0.1, 0.035);
  },

  moveThud(): void {
    playWoodPluck(174.6, 0, 0.045);
    playTaiko(0.01, 62, 0.2, 0.14);
    playFilteredNoise(0.1, 0.06, 360, 0, 0.12, 120);
  },

  tileCollapse(): void {
    playFilteredNoise(0.85, 0.18, 380, 0, 0.38, 70);
    playTaiko(0.04, 34, 0.75, 0.3);
    playBodyTone(42, 0.85, 'sine', 0.14, 0.08, 0.22, 0, 120);
    playDrumRoll(5, 0.02, 44, 0.12, 0.055);
  },

  pickup(): void {
    playWoodPluck(329.6, 0, 0.045);
    playHarp(415.3, 0.07, 0.038);
    playWoodPluck(493.9, 0.14, 0.032);
  },

  craft(item: CraftCue): void {
    if (item === 'shield') {
      playHornSwell([196, 246.9, 329.6], 0.62, 0.048);
      playHarp(392, 0.1, 0.032);
      return;
    }
    if (item === 'medkit' || item === 'extraLife') {
      playHornSwell([174.6, 220, 261.6, 349.2], 0.68, 0.046);
      playHarp(440, 0.12, 0.03);
      return;
    }
    playHornSwell([220, 277.2, 329.6, 440], 0.5, 0.046);
    playWoodPluck(392, 0.12, 0.03);
  },

  clash(): void {
    playDrumRoll(6, 0, 48, 0.18, 0.055);
    playTaiko(0.28, 42, 0.34, 0.26);
    playHornSwell([146.8, 185, 220], 0.58, 0.055, 0.06);
  },

  win(): void {
    playHornSwell([261.6, 329.6, 392, 523.25], 0.9, 0.052);
    playHarp(659.25, 0.18, 0.034);
    playTaiko(0, 50, 0.28, 0.16);
  },

  loss(): void {
    playTaiko(0, 36, 0.58, 0.3);
    playWarmChord([92.5, 110, 130.8], 0.75, 0.045);
    playFilteredNoise(0.32, 0.09, 220, 0, 0.22, 70);
  },

  draw(): void {
    playWarmChord([146.8, 174.6, 220], 0.7, 0.044);
    playBodyTone(207.7, 0.4, 'sine', 0.03, 0.12, 0.34, 0, 700);
  },

  murderSting(): void {
    playMysteryChime(0, 0.05);
    playTaiko(0.04, 32, 0.72, 0.24);
    playDrumRoll(5, 0.08, 40, 0.12, 0.07);
    playBodyTone(73.4, 1.05, 'sine', 0.08, 0, 0.4, -8, 180);
  },

  accuseSuspense(): void {
    playDrumRoll(8, 0, 44, 0.14, 0.08);
    playWarmChord([110, 130.8, 164.8, 196], 1.15, 0.046);
    playBodyTone(55, 1.2, 'sine', 0.12, 0, 0.2, 0, 140);
    playMysteryChime(0.18, 0.03);
  },

  accuseCorrect(): void {
    playHornSwell([196, 246.9, 311.1, 392], 1.05, 0.056);
    playHarp(523.25, 0.2, 0.034);
    playTaiko(0, 48, 0.3, 0.18);
  },

  accuseWrong(): void {
    playBodyTone(82.4, 1.2, 'sine', 0.14, 0, 0.28, 0, 180);
    playWarmChord([87.3, 103.8], 1.1, 0.04);
    playCannonBoom(0.08);
  },

  mysteryOpen(): void {
    playMysteryChime(0, 0.048);
    playHarp(392, 0.08, 0.03);
    playWoodPluck(493.9, 0.16, 0.028);
  },

  memoryStep(tile: number): void {
    const scale = [196, 220, 246.9, 261.6, 293.7, 329.6, 349.2, 392, 440];
    const freq = scale[Math.abs(tile) % scale.length] ?? 261.6;
    playWoodPluck(freq, 0, 0.042);
    playBodyTone(freq * 2, 0.12, 'sine', 0.016, 0.02, 0.22, 0, 900);
  },

  memoryCue(): void {
    playWoodPluck(196, 0, 0.03);
  },

  coinFlip(): void {
    const ticks = [0, 0.07, 0.15, 0.24, 0.34, 0.46, 0.6, 0.76, 0.92];
    ticks.forEach((when, index) => {
      playWoodPluck(220 - index * 6, when, 0.028, 0.12);
    });
    playHarp(329.6, 1.02, 0.032);
  },

  mysteryReward(): void {
    playHornSwell([329.6, 415.3, 493.9, 659.25], 0.75, 0.05);
    playHarp(587.3, 0.16, 0.032);
  },

  mysteryBust(): void {
    playTaiko(0, 42, 0.42, 0.22);
    playWarmChord([146.8, 155.6], 0.5, 0.04);
  },

  showdown(): void {
    playDrumRoll(9, 0, 40, 0.18, 0.07);
    playTaiko(0.55, 34, 0.7, 0.3);
    playHornSwell([110, 146.8, 174.6, 220, 277.2], 1.7, 0.05, 0.12);
    playMysteryChime(0.2, 0.028);
  },

  victory(): void {
    playDrumRoll(6, 0, 46, 0.16, 0.06);
    playTaiko(0.32, 42, 0.4, 0.22);
    playHornSwell([196, 246.9, 311.1, 392, 493.9], 1.5, 0.056);
    playWarmChord([392, 493.9, 587.3, 784], 1.15, 0.036, 0.28);
    playHarp(659.25, 0.5, 0.03);
  },

  cannon(): void {
    playCannonBoom(0);
  },

  quickDrawGo(): void {
    playHornSwell([329.6, 415.3, 493.9], 0.38, 0.05);
    playTaiko(0, 58, 0.16, 0.14);
    playHarp(523.25, 0.06, 0.03);
  },

  quickDrawPenalty(): void {
    playTaiko(0, 48, 0.22, 0.2);
    playWarmChord([110, 130.8], 0.28, 0.04);
    playFilteredNoise(0.12, 0.07, 260, 0, 0.14, 90);
  },

  crackingWarn(): void {
    playFilteredNoise(0.55, 0.1, 280, 0, 0.3, 80);
    playBodyTone(58, 0.52, 'sine', 0.1, 0, 0.18, 0, 140);
    playTimpani(0.06, 50, 0.28, 0.12);
  },
};
