import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MUSIC_TRACKS } from '../web/src/lib/audioCatalog.ts';
import { cinematicAudio } from '../web/src/host/cinematicAudio.ts';
import { soundEngine } from '../web/src/lib/soundEngine.ts';
import { createdAudio, installBrowserAudio, uninstallBrowserAudio } from './audioTestHarness.ts';

describe('cinematic audio volume', () => {
  beforeEach(() => {
    uninstallBrowserAudio();
    installBrowserAudio();
    soundEngine.configure('host');
    soundEngine.setMuted(false);
    soundEngine.setMusicVolume(1);
    soundEngine.unlock();
  });

  afterEach(() => {
    cinematicAudio.stop();
    uninstallBrowserAudio();
  });

  it('follows the Music slider while the cinematic bed is fading out', async () => {
    cinematicAudio.startCastScore();
    await new Promise((resolve) => setTimeout(resolve, 800));
    const bed = createdAudio().find((audio) => audio.src === MUSIC_TRACKS.explore && !audio.paused);
    expect(bed).toBeTruthy();
    expect(bed!.volume).toBeGreaterThan(0);
    cinematicAudio.stop();
    expect(bed!.paused).toBe(false);
    soundEngine.setMusicVolume(0);
    expect(bed!.volume).toBe(0);
    soundEngine.setMusicVolume(0.5);
    expect(bed!.volume).toBeGreaterThan(0);
  });
});
