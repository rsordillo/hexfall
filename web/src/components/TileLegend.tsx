import { CampIcon, FoodIcon, IronIcon, StarIcon, TrapIcon, WoodIcon } from './Icons';

const ITEMS: { label: string; fill: string; ink: string; Icon: typeof WoodIcon; outline?: string }[] = [
  { label: 'Wood', fill: '#BBF7D0', ink: '#166534', Icon: WoodIcon },
  { label: 'Food', fill: '#FECDD3', ink: '#991B1B', Icon: FoodIcon },
  { label: 'Iron', fill: '#BFDBFE', ink: '#1E40AF', Icon: IronIcon },
  { label: 'Safe', fill: '#FEF08A', ink: '#713F12', Icon: CampIcon },
  { label: 'Danger', fill: '#FFFFFF', ink: '#991B1B', Icon: TrapIcon, outline: '#DC2626' },
  { label: 'Centre', fill: '#E9D5FF', ink: '#5B21B6', Icon: StarIcon },
  { label: 'Mystery', fill: '#F5F3FF', ink: '#6D28D9', Icon: StarIcon },
];

export default function TileLegend({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`flex flex-wrap items-center ${compact ? 'justify-center gap-1' : 'gap-1.5'}`} aria-label="Tile colours">
      {ITEMS.map(({ label, fill, ink, Icon, outline }) => (
        <span
          key={label}
          className="chip"
          style={{
            background: fill,
            color: ink,
            padding: compact ? '2px 7px' : undefined,
            boxShadow: outline ? `inset 0 0 0 2px ${outline}` : undefined,
          }}
        >
          <Icon size={compact ? 11 : 12} />
          {label}
        </span>
      ))}
    </div>
  );
}
