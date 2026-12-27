import { useState } from 'react';
import { CampIcon, FoodIcon, HeartIcon, IronIcon, ShieldIcon, TrapIcon, WoodIcon } from '../components/Icons';
import { RolePoisonDiagram, RoundLoopDiagram } from '../components/GameVisuals';

const STEPS = [
  {
    title: 'The Murderer',
    sentence: 'One player is secretly the Murderer. They can poison someone on their hex; damage lands next round. Survivors watch Clues and can Accuse once.',
    art: (
      <div className="space-y-3">
        <div className="flex items-center justify-center gap-2">
          <span className="rounded-2xl px-3 py-2 text-body" style={{ background: '#fecaca', color: '#991b1b' }}>Murderer</span>
          <span className="rounded-2xl px-3 py-2 text-body" style={{ background: '#bbf7d0', color: '#166534' }}>Survivors</span>
        </div>
        <RolePoisonDiagram role="SURVIVOR" />
      </div>
    ),
  },
  {
    title: 'Move & Gather',
    sentence: 'Move onto different hexes to collect Wood, Food, and Iron.',
    art: (
      <div className="space-y-3">
        <RoundLoopDiagram compact />
        <div className="flex items-center justify-center gap-3">
          <span className="chip" style={{ background: '#bbf7d0', color: '#166534' }}><WoodIcon size={18} /></span>
          <span className="chip" style={{ background: '#fecdd3', color: '#991b1b' }}><FoodIcon size={18} /></span>
          <span className="chip" style={{ background: '#bfdbfe', color: '#1e40af' }}><IronIcon size={18} /></span>
        </div>
      </div>
    ),
  },
  {
    title: 'Face Others',
    sentence: 'Two or more on a hex play a Duel or Brawl. Alone on a hex with a Mystery Game, you may Play or Skip.',
    art: (
      <div className="flex items-center justify-center gap-2">
        <span className="rounded-2xl px-3 py-2 text-body" style={{ background: '#fef08a', color: '#713f12' }}>Mystery</span>
        <span className="rounded-2xl px-3 py-2 text-body" style={{ background: '#bbf7d0', color: '#166534' }}>2 Duel</span>
        <span className="rounded-2xl px-3 py-2 text-body" style={{ background: '#fecaca', color: '#991b1b' }}>3+ Brawl</span>
      </div>
    ),
  },
  {
    title: 'Unlock Powers',
    sentence: 'Spend resources on your phone for Shield, Extra Life, or Double Move.',
    art: (
      <div className="flex items-center justify-center gap-2">
        <span className="chip" style={{ background: '#bfdbfe', color: '#1e3a8a' }}><ShieldIcon size={18} /> Shield</span>
        <span className="chip" style={{ background: '#fecaca', color: '#991b1b' }}><HeartIcon filled /> Extra Life</span>
        <span className="chip" style={{ background: '#e9d5ff', color: '#5b21b6' }}>2-step</span>
      </div>
    ),
  },
  {
    title: 'Stay Inside',
    sentence: 'Tiles crack and fall each round. Stay on safe ground; last player standing wins.',
    art: (
      <div className="flex items-center justify-center gap-3">
        <span className="chip" style={{ background: '#fecaca', color: '#991b1b', outline: '2px solid #7f1d1d' }}><TrapIcon size={18} /> Crack</span>
        <span className="chip" style={{ background: '#e9d5ff', color: '#5b21b6' }}><CampIcon size={18} /> Centre</span>
      </div>
    ),
  },
] as const;

export default function Onboarding({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState(0);
  const card = STEPS[step]!;
  const last = step === STEPS.length - 1;

  return (
    <main className="mx-auto flex h-[100dvh] max-w-md flex-col justify-start overflow-y-auto px-5 py-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-meta">How to play</p>
        <button className="btn btn-ghost px-3 py-2" onClick={onDone}>
          Skip
        </button>
      </div>
      <section className="card mt-4 p-5">
        <h1 className="text-heading">{card.title}</h1>
        <div className="my-5">{card.art}</div>
        <p className="text-body">{card.sentence}</p>
        <div className="mt-6 flex items-center justify-center gap-2">
          {STEPS.map((_, i) => (
            <span
              key={i}
              className="h-2 w-2 rounded-full"
              style={{ background: i === step ? '#18181b' : '#e4e4e7' }}
            />
          ))}
        </div>
        <div className="mt-6 grid grid-cols-2 gap-2">
          <button
            className="btn btn-ghost w-full disabled:opacity-35"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
          >
            Back
          </button>
          <button
            className="btn btn-primary w-full"
            onClick={() => (last ? onDone() : setStep((s) => s + 1))}
          >
            {last ? 'Join Lobby' : 'Next'}
          </button>
        </div>
      </section>
    </main>
  );
}
