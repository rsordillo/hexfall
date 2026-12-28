import { useState } from 'react';
import { CRAFT_COSTS, formatCraftCost } from '@shared/gameRules';
import { CloakIcon, FoodIcon, HeartIcon, IronIcon, ShieldIcon, WoodIcon } from '../components/Icons';
import { MiniHex, RolePoisonDiagram, RoundLoopDiagram } from '../components/GameVisuals';

const STEPS = [
  {
    title: 'The Murderer',
    sentence: '4+ players: one secret Murderer. Poison hits next round. 8+ : Recruit once at 4 lives. 2–3 players: no Murderer.',
    art: (
      <div className="space-y-3">
        <div className="flex items-center justify-center gap-2">
          <span className="rounded-2xl px-3 py-2 text-body" style={{ background: '#ff8a8a', color: '#6b0f0f' }}>Murderer</span>
          <span className="rounded-2xl px-3 py-2 text-body" style={{ background: '#3ddc64', color: '#053d14' }}>Survivors</span>
        </div>
        <RolePoisonDiagram role="SURVIVOR" />
      </div>
    ),
  },
  {
    title: 'Move & Gather',
    sentence: 'End a round on Wood, Food, or Iron to earn that resource.',
    art: (
      <div className="space-y-3">
        <RoundLoopDiagram compact />
        <div className="flex items-center justify-center gap-3">
          <span className="chip" style={{ background: '#3ddc64', color: '#053d14' }}><WoodIcon size={18} /></span>
          <span className="chip" style={{ background: '#ffc107', color: '#5c2200' }}><FoodIcon size={18} /></span>
          <span className="chip" style={{ background: '#8aa4c8', color: '#12203a' }}><IronIcon size={18} /></span>
        </div>
      </div>
    ),
  },
  {
    title: 'Face Others',
    sentence: '2 on a hex: Duel. 3+: Brawl. Wrong answers lose a life. All right? Slowest still loses.',
    art: (
      <div className="flex items-center justify-center gap-2">
        <span className="rounded-2xl px-3 py-2 text-body" style={{ background: '#3ddc64', color: '#053d14' }}>2 Duel</span>
        <span className="rounded-2xl px-3 py-2 text-body" style={{ background: '#ff8a8a', color: '#6b0f0f' }}>3+ Brawl</span>
      </div>
    ),
  },
  {
    title: 'Unlock Powers',
    sentence: `Spend resources: Shield, Extra Life, Double Move, or Invisibility Cloak.`,
    art: (
      <div className="flex flex-col items-center justify-center gap-2">
        <span className="chip" style={{ background: '#8aa4c8', color: '#12203a' }}><ShieldIcon size={18} /> Shield · {formatCraftCost(CRAFT_COSTS.shield)}</span>
        <span className="chip" style={{ background: '#ff8a8a', color: '#6b0f0f' }}><HeartIcon filled /> Extra Life · {formatCraftCost(CRAFT_COSTS.extraLife)}</span>
        <span className="chip" style={{ background: '#e9d5ff', color: '#5b21b6' }}>Double Move · {formatCraftCost(CRAFT_COSTS.doubleMove)}</span>
        <span className="chip" style={{ background: '#c7d2fe', color: '#312e81' }}><CloakIcon size={18} /> Cloak · {formatCraftCost(CRAFT_COSTS.cloak)}</span>
      </div>
    ),
  },
  {
    title: 'Stay Inside',
    sentence: 'Red border = falls next round. Mass Brawl box pulls everyone else to the centre. Last with hearts wins.',
    art: (
      <div className="flex items-center justify-center gap-3">
        <span className="inline-flex items-center gap-1.5">
          <MiniHex look={{ fill: '#3DDC64', stroke: '#E11D2E', strokeWidth: 2.6, ink: '#053d14', glyph: 'wood', crack: true }} size={16} title="Falls this round" />
          <span className="text-meta" style={{ textTransform: 'none', letterSpacing: 0 }}>Falls</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <MiniHex look={{ fill: '#d5d9e4', stroke: '#111111', ink: '#3a4154' }} size={16} title="Out" />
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
    <main className="player-shell mx-auto flex h-[100dvh] max-w-md flex-col justify-start overflow-y-auto px-5 py-4">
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
              style={{ background: i === step ? '#111111' : '#b8becc' }}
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
