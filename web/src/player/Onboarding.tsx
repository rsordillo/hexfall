import { useState } from 'react';
import { CRAFT_COSTS, formatCraftCost } from '@shared/gameRules';
import { FoodIcon, HeartIcon, IronIcon, ShieldIcon, WoodIcon } from '../components/Icons';
import { MiniHex, RolePoisonDiagram, RoundLoopDiagram } from '../components/GameVisuals';

const STEPS = [
  {
    title: 'The Murderer',
    sentence: 'One player is secretly the Murderer. They can poison someone on their hex; nothing is announced now, and the hit lands next round. They cannot poison a player with 1 life left. Survivors watch Clues and can Accuse once.',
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
    sentence: 'Finish each round on a Wood, Food, or Iron hex to earn that resource. First visits gather too.',
    art: (
      <div className="space-y-3">
        <RoundLoopDiagram compact />
        <div className="flex items-center justify-center gap-3">
          <span className="chip" style={{ background: '#bbf7d0', color: '#166534' }}><WoodIcon size={18} /></span>
          <span className="chip" style={{ background: '#fef08a', color: '#713f12' }}><FoodIcon size={18} /></span>
          <span className="chip" style={{ background: '#bfdbfe', color: '#1e40af' }}><IronIcon size={18} /></span>
        </div>
      </div>
    ),
  },
  {
    title: 'Face Others',
    sentence: 'Two or more on a hex play a Duel or Brawl. Alone on a ? hex, the Mystery Box shows its reward first — that hex’s resource or an Extra Life — then you Play or Skip.',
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
    sentence: `Spend resources on your phone: Shield (${formatCraftCost(CRAFT_COSTS.shield)}), Extra Life (${formatCraftCost(CRAFT_COSTS.extraLife)}), or Double Move (${formatCraftCost(CRAFT_COSTS.doubleMove)}).`,
    art: (
      <div className="flex flex-col items-center justify-center gap-2">
        <span className="chip" style={{ background: '#bfdbfe', color: '#1e3a8a' }}><ShieldIcon size={18} /> Shield · {formatCraftCost(CRAFT_COSTS.shield)}</span>
        <span className="chip" style={{ background: '#fecaca', color: '#991b1b' }}><HeartIcon filled /> Extra Life · {formatCraftCost(CRAFT_COSTS.extraLife)}</span>
        <span className="chip" style={{ background: '#e9d5ff', color: '#5b21b6' }}>Double Move · {formatCraftCost(CRAFT_COSTS.doubleMove)}</span>
      </div>
    ),
  },
  {
    title: 'Stay Inside',
    sentence: 'A solid red border means that hex falls next round. Stay on Wood, Food, or Iron; last player standing wins.',
    art: (
      <div className="flex items-center justify-center gap-3">
        <span className="inline-flex items-center gap-1.5">
          <MiniHex look={{ fill: '#BBF7D0', stroke: '#DC2626', strokeWidth: 2.4, ink: '#166534', glyph: 'wood', crack: true }} size={16} title="Falls this round" />
          <span className="text-meta" style={{ textTransform: 'none', letterSpacing: 0 }}>Falls</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <MiniHex look={{ fill: '#F4F4F5', stroke: '#E4E4E7', ink: '#A1A1AA' }} size={16} title="Out" />
          <span className="text-meta" style={{ textTransform: 'none', letterSpacing: 0 }}>Out</span>
        </span>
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
