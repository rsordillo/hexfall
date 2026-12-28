import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GAME_SOUND_CUES, sfxForCue } from '../web/src/lib/audioCatalog.ts';
import { gameSounds } from '../web/src/lib/gameSounds.ts';
import { recordedSfx, resetSfxLog } from '../web/src/lib/sfxEngine.ts';
import { soundEngine } from '../web/src/lib/soundEngine.ts';
import { installBrowserAudio, uninstallBrowserAudio } from './audioTestHarness.ts';

const SOUND_CALLS: Array<() => void> = [
  () => gameSounds.join(),
  () => gameSounds.roundStart(),
  () => gameSounds.countdownTick(3),
  () => gameSounds.blindCountdownTick(2),
  () => gameSounds.blindGo(),
  () => gameSounds.moveThud(),
  () => gameSounds.tileCollapse(),
  () => gameSounds.pickup(),
  () => gameSounds.craft('shield'),
  () => gameSounds.craft('medkit'),
  () => gameSounds.craft('extraLife'),
  () => gameSounds.craft('doubleMove'),
  () => gameSounds.craft('cloak'),
  () => gameSounds.trade(),
  () => gameSounds.ready(),
  () => gameSounds.clash(),
  () => gameSounds.win(),
  () => gameSounds.loss(),
  () => gameSounds.draw(),
  () => gameSounds.shielded(),
  () => gameSounds.murderSting(),
  () => gameSounds.accuseSuspense(),
  () => gameSounds.accuseCorrect(),
  () => gameSounds.accuseWrong(),
  () => gameSounds.memoryStep(2),
  () => gameSounds.memoryCue(),
  () => gameSounds.cardFlip(),
  () => gameSounds.cardCorrect(),
  () => gameSounds.cardWrong(),
  () => gameSounds.coinFlip(),
  () => gameSounds.showdown(),
  () => gameSounds.victory(),
  () => gameSounds.cannon(),
  () => gameSounds.quickDrawGo(),
  () => gameSounds.quickDrawTap(),
  () => gameSounds.quickDrawPenalty(),
  () => gameSounds.crackingWarn(),
];

describe('cinematic game audio', () => {
  beforeEach(() => {
    uninstallBrowserAudio();
  });

  afterEach(() => {
    uninstallBrowserAudio();
  });

  it('maps every gameplay cue onto a distinct cinematic clip set', () => {
    expect(GAME_SOUND_CUES.length).toBeGreaterThan(20);
    expect(sfxForCue('roundStart')).toEqual(['war-horn']);
    expect(sfxForCue('clash')).toContain('war-horn');
    expect(sfxForCue('showdown')).toEqual(['war-horn-long']);
    expect(sfxForCue('tileCollapse')).toEqual(['hex-collapse']);
    expect(sfxForCue('loss')).toContain('heart-loss');
    expect(sfxForCue('shielded')).toEqual(['shield-block']);
    expect(sfxForCue('pickup')).toEqual(['coins']);
    expect(sfxForCue('trade')).toContain('leather-drop');
    expect(sfxForCue('ready')).toEqual(['ready-latch']);
    expect(sfxForCue('quickDrawTap')).toEqual(['punch-medium']);
    const unique = new Set(GAME_SOUND_CUES.flatMap((cue) => [...sfxForCue(cue)]));
    expect(unique.size).toBeGreaterThan(16);
  });

  it('no-ops safely when HTML audio is unavailable', () => {
    Reflect.deleteProperty(globalThis, 'window');
    Reflect.deleteProperty(globalThis, 'Audio');
    expect(() => {
      for (const call of SOUND_CALLS) call();
      gameSounds.unlock();
      gameSounds.toggleMute();
    }).not.toThrow();
  });

  it('respects mute and does not start clips', () => {
    installBrowserAudio();
    gameSounds.configure('host');
    gameSounds.unlock();
    resetSfxLog();
    gameSounds.setMuted(true);
    for (const call of SOUND_CALLS) call();
    expect(gameSounds.isMuted()).toBe(true);
    expect(recordedSfx()).toHaveLength(0);
    expect(soundEngine.isMuted()).toBe(true);
  });

  it('plays mapped clips for combat, collapse, craft, and fanfare-adjacent cues', () => {
    installBrowserAudio();
    gameSounds.configure('host');
    gameSounds.setMuted(false);
    resetSfxLog();
    gameSounds.roundStart();
    gameSounds.clash();
    gameSounds.tileCollapse();
    gameSounds.loss();
    gameSounds.craft('shield');
    gameSounds.showdown();
    expect(recordedSfx()).toEqual(expect.arrayContaining([
      'war-horn',
      'hex-collapse',
      'heart-loss',
      'metal-craft',
      'war-horn-long',
    ]));
  });

  it('keeps the mute toggle working after cinematic cues play', () => {
    installBrowserAudio();
    gameSounds.configure('phone');
    gameSounds.setMuted(false);
    gameSounds.roundStart();
    expect(recordedSfx()).toContain('war-horn');
    expect(gameSounds.toggleMute()).toBe(true);
    resetSfxLog();
    gameSounds.victory();
    expect(gameSounds.isMuted()).toBe(true);
    expect(gameSounds.toggleMute()).toBe(false);
    gameSounds.pickup();
    expect(recordedSfx()).toContain('coins');
  });
});
