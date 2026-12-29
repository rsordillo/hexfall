import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { sfxGainForId } from '../web/src/lib/audioCatalog.ts';
import { gameSounds } from '../web/src/lib/gameSounds.ts';
import { playSfx } from '../web/src/lib/sfxEngine.ts';
import {
  BUZZ_SFX_TRIM,
  DEFAULT_MUSIC_VOLUME,
  DEFAULT_SFX_VOLUME,
  soundEngine,
} from '../web/src/lib/soundEngine.ts';
import { createdAudio, installBrowserAudio, uninstallBrowserAudio } from './audioTestHarness.ts';

describe('music and sound FX volumes', () => {
  beforeEach(() => {
    uninstallBrowserAudio();
    installBrowserAudio();
  });

  afterEach(() => {
    uninstallBrowserAudio();
  });

  it('defaults music to full and sound FX to half, with buzzing cues trimmed again', () => {
    gameSounds.configure('host');
    expect(gameSounds.musicVolume()).toBe(DEFAULT_MUSIC_VOLUME);
    expect(gameSounds.sfxVolume()).toBe(DEFAULT_SFX_VOLUME);
    expect(DEFAULT_SFX_VOLUME).toBe(0.5);
    expect(BUZZ_SFX_TRIM).toBe(0.5);
    expect(sfxGainForId('hex-collapse')).toBe(0.5);
    expect(sfxGainForId('rock-fall')).toBe(0.5);
    expect(sfxGainForId('creak-suspense')).toBe(0.5);
    expect(sfxGainForId('ui-click')).toBe(1);
  });

  it('persists independent music, SFX, and mute settings per role', () => {
    gameSounds.configure('phone');
    gameSounds.setMusicVolume(0.35);
    gameSounds.setSfxVolume(0.8);
    gameSounds.setMuted(true);
    expect(localStorage.getItem('hexpulsion.phone.music')).toBe('35');
    expect(localStorage.getItem('hexpulsion.phone.sfx')).toBe('80');
    expect(localStorage.getItem('hexpulsion.phone.muted')).toBe('1');

    soundEngine.resetForTests();
    gameSounds.configure('phone');
    expect(gameSounds.musicVolume()).toBeCloseTo(0.35);
    expect(gameSounds.sfxVolume()).toBeCloseTo(0.8);
    expect(gameSounds.isMuted()).toBe(true);

    gameSounds.configure('host');
    expect(gameSounds.musicVolume()).toBe(DEFAULT_MUSIC_VOLUME);
    expect(gameSounds.sfxVolume()).toBe(DEFAULT_SFX_VOLUME);
    expect(gameSounds.isMuted()).toBe(false);
  });

  it('keeps a 1% slider setting after reload instead of treating it as full volume', () => {
    gameSounds.configure('host');
    gameSounds.setMusicVolume(0.01);
    gameSounds.setSfxVolume(0.01);
    expect(localStorage.getItem('hexpulsion.host.music')).toBe('1');
    expect(localStorage.getItem('hexpulsion.host.sfx')).toBe('1');
    soundEngine.resetForTests();
    gameSounds.configure('host');
    expect(gameSounds.musicVolume()).toBeCloseTo(0.01);
    expect(gameSounds.sfxVolume()).toBeCloseTo(0.01);
  });

  it('keeps buzzing-cue trim when the SFX slider moves', () => {
    gameSounds.configure('host');
    gameSounds.setMuted(false);
    playSfx('hex-collapse');
    const played = createdAudio().at(-1);
    expect(played?.volume).toBeCloseTo(soundEngine.sfxOutputLevel() * 0.5);
    gameSounds.setSfxVolume(0.8);
    expect(played?.volume).toBeCloseTo(soundEngine.sfxOutputLevel() * 0.5);
    gameSounds.setMusicVolume(0.1);
    expect(played?.volume).toBeCloseTo(soundEngine.sfxOutputLevel() * 0.5);
  });

  it('plays SFX at half output by default and keeps mute independent from the sliders', () => {
    gameSounds.configure('host');
    gameSounds.setMuted(false);
    playSfx('ui-click');
    const played = createdAudio().at(-1);
    expect(played?.volume).toBeCloseTo(soundEngine.sfxOutputLevel());
    expect(played?.volume).toBeCloseTo(soundEngine.outputLevel() * 0.5);

    gameSounds.setMusicVolume(0.2);
    gameSounds.setSfxVolume(0.9);
    expect(gameSounds.toggleMute()).toBe(true);
    expect(gameSounds.musicVolume()).toBeCloseTo(0.2);
    expect(gameSounds.sfxVolume()).toBeCloseTo(0.9);
    expect(gameSounds.toggleMute()).toBe(false);
  });
});
