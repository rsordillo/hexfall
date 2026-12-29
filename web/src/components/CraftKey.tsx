import { CRAFT_COSTS } from '@shared/gameRules';
import type { Resources } from '@shared/types';
import { CloakIcon, FoodIcon, IronIcon, ShieldIcon, WoodIcon } from './Icons';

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
      <CostPill count={cost.wood} fill="#3DDC64" ink="#053d14" Icon={WoodIcon} />
      <CostPill count={cost.food} fill="#FFC107" ink="#5c2200" Icon={FoodIcon} />
      <CostPill count={cost.iron} fill="#8AA4C8" ink="#12203a" Icon={IronIcon} />
    </>
  );
}

export default function CraftKey() {
  return (
    <div className="rounded-2xl border border-zinc-200 bg-white px-3 py-2" aria-label="Craft key">
      <p className="text-meta mb-1.5">Craft Key</p>
      <div className="grid gap-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-meta" style={{ textTransform: 'none', letterSpacing: 0, color: '#12203a' }}>
            <ShieldIcon size={12} />
            Shield
          </span>
          <CostPills cost={CRAFT_COSTS.shield} />
          <span className="text-meta" style={{ textTransform: 'none', letterSpacing: 0 }}>Lasts until it saves you</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-meta" style={{ textTransform: 'none', letterSpacing: 0, color: '#053d14' }}>Extra Life</span>
          <CostPills cost={CRAFT_COSTS.extraLife} />
          <span className="text-meta" style={{ textTransform: 'none', letterSpacing: 0 }}>+1 Life (max 4)</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-meta" style={{ textTransform: 'none', letterSpacing: 0, color: '#5b21b6' }}>Double Move</span>
          <CostPills cost={CRAFT_COSTS.doubleMove} />
          <span className="text-meta" style={{ textTransform: 'none', letterSpacing: 0 }}>Move 2 hexes</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-meta" style={{ textTransform: 'none', letterSpacing: 0, color: '#312e81' }}>
            <CloakIcon size={12} />
            Invisibility Cloak
          </span>
          <CostPills cost={CRAFT_COSTS.cloak} />
          <span className="text-meta" style={{ textTransform: 'none', letterSpacing: 0 }}>Hide and skip duels for 1 round</span>
        </div>
      </div>
    </div>
  );
}
