import { useState } from 'react';
import { CampIcon, FoodIcon, HeartIcon, IronIcon, ShieldIcon, TrapIcon, WoodIcon } from '../components/Icons';

const STEPS = [
  {
    title: 'Move & Gather',
    sentence: 'Move to unexplored hexes for resources.',
    art: (
      <div className="flex items-center justify-center gap-3">
        <span className="chip" style={{ background: '#fed7aa', color: '#9a3412' }}><WoodIcon size={18} /></span>
        <span className="chip" style={{ background: '#bbf7d0', color: '#166534' }}><FoodIcon size={18} /></span>
        <span className="chip" style={{ background: '#bfdbfe', color: '#1e3a8a' }}><IronIcon size={18} /></span>
      </div>
    ),
  },
  {
    title: 'Face Others',
    sentence: 'Move alone for a box, choose truce in pairs, or fight in groups.',
    art: (
      <div className="flex items-center justify-center gap-2">
        <span className="rounded-2xl px-3 py-2 text-body" style={{ background: '#fef08a', color: '#713f12' }}>1 Box</span>
        <span className="rounded-2xl px-3 py-2 text-body" style={{ background: '#bbf7d0', color: '#166534' }}>2 Duel</span>
        <span className="rounded-2xl px-3 py-2 text-body" style={{ background: '#fecaca', color: '#991b1b' }}>3+ FFA</span>
      </div>
    ),
  },
  {
    title: 'Craft & Watch Out',
    sentence: 'Craft a Shield or Medkit, and watch for the Murderer.',
    art: (
      <div className="flex items-center justify-center gap-3">
        <span className="chip" style={{ background: '#bfdbfe', color: '#1e3a8a' }}><ShieldIcon size={18} /> Shield</span>
        <span className="chip" style={{ background: '#fecaca', color: '#991b1b' }}><HeartIcon filled /> 4</span>
      </div>
    ),
  },
  {
    title: 'Stay Inside',
    sentence: 'Rings collapse after rounds 4 and 6; the last player wins.',
    art: (
      <div className="flex items-center justify-center gap-3">
        <span className="chip" style={{ background: '#fecaca', color: '#991b1b' }}><TrapIcon size={18} /> Outer</span>
        <span className="chip" style={{ background: '#e9d5ff', color: '#5b21b6' }}><CampIcon size={18} /> Centre</span>
      </div>
    ),
  },
] as const;

export default function Onboarding({ onDone, canFinish = true, onClose, status }: {
  onDone: () => void;
  canFinish?: boolean;
  onClose?: () => void;
  status?: string;
}) {
  const [step, setStep] = useState(0);
  const card = STEPS[step]!;
  const last = step === STEPS.length - 1;

  return (
    <section className={`mx-auto flex max-w-md flex-col justify-center px-5 py-10 ${onClose ? '' : 'min-h-screen'}`}>
      <div className="flex items-center justify-between">
        <p className="text-meta">How to play · {step + 1} of {STEPS.length}</p>
        {onClose && <button className="btn btn-ghost" onClick={onClose}>Close</button>}
      </div>
      <div role="status">{status}</div>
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
        <button
          className="btn btn-primary mt-6 w-full"
          disabled={last && !canFinish}
          onClick={() => (last ? onDone() : setStep((s) => s + 1))}
        >
          {last ? "Let's play" : 'Next'}
        </button>
      </section>
    </section>
  );
}
