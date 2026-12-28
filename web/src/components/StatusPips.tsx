import type { Resources } from '@shared/types';
import { FoodIcon, HeartIcon, IronIcon, ShieldIcon, WoodIcon } from './Icons';

export function LifePips({ lives, max = 4 }: { lives: number; max?: number }) {
  const shown = Math.max(max, lives);
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${lives} lives`}>
      {Array.from({ length: shown }, (_, i) => (
        <span key={i} className={i >= 3 ? 'opacity-90' : undefined} title={i >= 3 ? 'Bonus life' : undefined}>
          <HeartIcon filled={i < lives} />
        </span>
      ))}
      <span className="ml-1 hidden h-1.5 w-10 overflow-hidden rounded-full bg-zinc-200 sm:inline-block">
        <span className="block h-full rounded-full bg-rose-500 transition-all" style={{ width: `${(lives / shown) * 100}%` }} />
      </span>
    </span>
  );
}

export function ShieldBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="chip" style={{ background: '#8aa4c8', color: '#12203a' }}>
      <ShieldIcon />
      {count}
    </span>
  );
}

function Bar({ value, max, color }: { value: number; max: number; color: string }) {
  return (
    <span className="h-1.5 w-10 overflow-hidden rounded-full bg-white/70">
      <span className="block h-full rounded-full transition-all" style={{ width: `${Math.min(100, (value / max) * 100)}%`, background: color }} />
    </span>
  );
}

export function ResourceChips({ resources }: { resources: Resources }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <span className="chip" style={{ background: '#3ddc64', color: '#053d14' }}>
        <WoodIcon size={12} />
        {resources.wood}
        <Bar value={resources.wood} max={6} color="#053d14" />
      </span>
      <span className="chip" style={{ background: '#ffc107', color: '#5c2200' }}>
        <FoodIcon size={12} />
        {resources.food}
        <Bar value={resources.food} max={6} color="#5c2200" />
      </span>
      <span className="chip" style={{ background: '#8aa4c8', color: '#12203a' }}>
        <IronIcon size={12} />
        {resources.iron}
        <Bar value={resources.iron} max={6} color="#12203a" />
      </span>
    </span>
  );
}
