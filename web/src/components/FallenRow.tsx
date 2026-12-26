import type { PublicPlayer } from '@shared/types';
import AvatarView from './AvatarView';

export default function FallenRow({ players }: { players: PublicPlayer[] }) {
  const fallen = players.filter((p) => !p.isAlive);
  if (fallen.length === 0) return null;
  return (
    <section className="rounded-2xl border border-zinc-200 bg-white px-3 py-2" aria-label="Fallen">
      <p className="text-meta mb-2">Fallen</p>
      <div className="flex flex-wrap gap-2">
        {fallen.map((p) => (
          <span key={p.id} className="inline-flex items-center gap-1.5 opacity-55 grayscale">
            <AvatarView avatar={p.avatar} size={22} />
            <span className="text-meta" style={{ textTransform: 'none', letterSpacing: 0 }}>
              {p.name}
            </span>
          </span>
        ))}
      </div>
    </section>
  );
}
