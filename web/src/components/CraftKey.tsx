import { CRAFT_COSTS } from '@shared/gameRules';
import type { Resources } from '@shared/types';
import { FoodIcon, IronIcon, ShieldIcon, WoodIcon } from './Icons';

function CostPill({
  count,
  fill,
  ink,
  Icon,
}: {
  count: number;
  fill: string;
  ink: string;
  Icon: typeof WoodIcon;
}) {
  if (count <= 0) return null;
  return (
    <span className="chip" style={{ background: fill, color: ink, padding: '2px 7px' }}>
      <Icon size={11} />
      <span className="sr-only">{Icon === WoodIcon ? 'Wood' : Icon === FoodIcon ? 'Food' : 'Iron'} </span>
      {count}
    </span>
  );
}

function CostPills({ cost }: { cost: Resources }) {
  return (
    <>
      <CostPill count={cost.wood} fill="#BBF7D0" ink="#166534" Icon={WoodIcon} />
      <CostPill count={cost.food} fill="#FEF08A" ink="#713F12" Icon={FoodIcon} />
      <CostPill count={cost.iron} fill="#BFDBFE" ink="#1E40AF" Icon={IronIcon} />
    </>
  );
}

export default function CraftKey() {
  return (
    <div className="rounded-2xl border border-zinc-200 bg-white px-3 py-2" aria-label="Craft key">
      <p className="text-meta mb-1.5">Craft Key</p>
      <div className="grid gap-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-meta" style={{ textTransform: 'none', letterSpacing: 0, color: '#1e3a8a' }}>
            <ShieldIcon size={12} />
            Shield
          </span>
          <CostPills cost={CRAFT_COSTS.shield} />
          <span className="text-meta" style={{ textTransform: 'none', letterSpacing: 0 }}>Blocks 1 hit</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-meta" style={{ textTransform: 'none', letterSpacing: 0, color: '#166534' }}>Extra Life</span>
          <CostPills cost={CRAFT_COSTS.extraLife} />
          <span className="text-meta" style={{ textTransform: 'none', letterSpacing: 0 }}>+1 Life (max 4)</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-meta" style={{ textTransform: 'none', letterSpacing: 0, color: '#5b21b6' }}>Double Move</span>
          <CostPills cost={CRAFT_COSTS.doubleMove} />
          <span className="text-meta" style={{ textTransform: 'none', letterSpacing: 0 }}>Move 2 hexes</span>
        </div>
      </div>
    </div>
  );
}
