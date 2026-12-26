import { useState } from 'react';
import { CampIcon, FoodIcon, HeartIcon, IronIcon, ShieldIcon, TrapIcon, WoodIcon } from '../components/Icons';

const STEPS = [
  {
    title: 'Move & Gather',
    sentence: 'Move onto different hexes to collect Wood, Food, and Iron.',
    art: (
      <div className="flex items-center justify-center gap-3">
        <span className="chip" style={{ background: '#bbf7d0', color: '#166534' }}><WoodIcon size={18} /></span>
        <span className="chip" style={{ background: '#fecdd3', color: '#991b1b' }}><FoodIcon size={18} /></span>
        <span className="chip" style={{ background: '#bfdbfe', color: '#1e40af' }}><IronIcon size={18} /></span>
      </div>
    ),
  },
  {
    title: 'Face Others',
    sentence: 'Alone flips a coin, two players choose, three or more fight.',
    art: (
      <div className="flex items-center justify-center gap-2">
        <span className="rounded-2xl px-3 py-2 text-body" style={{ background: '#fef08a', color: '#713f12' }}>1 Box</span>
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
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-5 py-10">
      <div className="flex items-center justify-between gap-3">
        <p className="text-meta">How to play</p>
        <button className="btn btn-ghost px-3 py-2" onClick={onDone}>
          Skip
        </button>
      </div>
      <section className="card mt-4 p-6">
        <h1 className="text-heading">{card.title}</h1>
        <div className="my-8">{card.art}</div>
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
