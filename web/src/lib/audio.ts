import { gameSounds } from './gameSounds';
import { soundEngine } from './soundEngine';

function audio(): AudioContext | null {
  const graph = soundEngine.ensureGraph();
  return graph?.ctx ?? null;
}

export function beep(freq: number, duration = 0.12, type: OscillatorType = 'sine', gain = 0.05): void {
  const ac = audio();
  if (!ac || soundEngine.isMuted()) return;
  soundEngine.unlock();
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  g.gain.value = gain * soundEngine.intensity();
  osc.connect(g);
  soundEngine.connect(g, 0.18);
  osc.start();
  osc.stop(ac.currentTime + duration);
}

export const sfx = {
  join: () => gameSounds.join(),
  start: () => gameSounds.roundStart(),
  warn: () => gameSounds.crackingWarn(),
  flip: () => gameSounds.coinFlip(),
  win: () => gameSounds.win(),
};
