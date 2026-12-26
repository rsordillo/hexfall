let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) ctx = new AudioContext();
  return ctx;
}

export function beep(freq: number, duration = 0.12, type: OscillatorType = 'sine', gain = 0.05): void {
  const ac = audio();
  if (!ac) return;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  g.gain.value = gain;
  osc.connect(g);
  g.connect(ac.destination);
  osc.start();
  osc.stop(ac.currentTime + duration);
}

export const sfx = {
  join: () => beep(660, 0.1, 'triangle'),
  start: () => {
    beep(440, 0.12);
    setTimeout(() => beep(660, 0.16), 120);
  },
  warn: () => beep(180, 0.25, 'sawtooth', 0.04),
  flip: () => {
    beep(520, 0.08, 'triangle', 0.04);
    setTimeout(() => beep(740, 0.1, 'triangle', 0.035), 90);
    setTimeout(() => beep(420, 0.12, 'sine', 0.03), 220);
  },
  win: () => {
    beep(523, 0.12);
    setTimeout(() => beep(659, 0.12), 120);
    setTimeout(() => beep(784, 0.2), 240);
  },
};
