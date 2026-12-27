import { useMemo, useState } from 'react';
import type { PublicPlayer, Resources, TradeOffer } from '@shared/types';
import { FoodIcon, IronIcon, WoodIcon } from './Icons';

const EMPTY: Resources = { wood: 0, food: 0, iron: 0 };
const KINDS = [
  { key: 'wood', label: 'Wood', Icon: WoodIcon, fill: '#bbf7d0', ink: '#166534' },
  { key: 'food', label: 'Food', Icon: FoodIcon, fill: '#fef08a', ink: '#713f12' },
  { key: 'iron', label: 'Iron', Icon: IronIcon, fill: '#bfdbfe', ink: '#1e40af' },
] as const;

function total(resources: Resources): number {
  return resources.wood + resources.food + resources.iron;
}

function formatBundle(resources: Resources): string {
  const parts = KINDS.filter(({ key }) => resources[key] > 0).map(({ key, label }) => `${resources[key]} ${label}`);
  return parts.join(', ') || 'nothing';
}

function ResourceStepper({
  label,
  value,
  max,
  fill,
  ink,
  Icon,
  onChange,
}: {
  label: string;
  value: number;
  max: number;
  fill: string;
  ink: string;
  Icon: typeof WoodIcon;
  onChange: (next: number) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-2xl px-3 py-2" style={{ background: fill, color: ink }}>
      <span className="inline-flex items-center gap-1.5 text-body">
        <Icon size={16} />
        {label}
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="btn btn-ghost bot-stepper-btn"
          aria-label={`Decrease ${label}`}
          disabled={value <= 0}
          onClick={() => onChange(Math.max(0, value - 1))}
        >
          −
        </button>
        <span className="min-w-6 text-center text-body" aria-live="polite">{value}</span>
        <button
          type="button"
          className="btn btn-ghost bot-stepper-btn"
          aria-label={`Increase ${label}`}
          disabled={value >= max}
          onClick={() => onChange(Math.min(max, value + 1))}
        >
          +
        </button>
      </div>
    </div>
  );
}

export default function TradeModal({
  youId,
  players,
  resources,
  trades,
  onClose,
  onOffer,
  onRespond,
  onCancel,
}: {
  youId: string;
  players: PublicPlayer[];
  resources: Resources;
  trades: TradeOffer[];
  onClose: () => void;
  onOffer: (toPlayerId: string, offer: Resources, request: Resources) => void;
  onRespond: (offerId: string, action: 'accept' | 'decline') => void;
  onCancel: (offerId: string) => void;
}) {
  const others = useMemo(
    () => players.filter((player) => player.id !== youId && player.isAlive),
    [players, youId],
  );
  const incoming = trades.filter((trade) => trade.toPlayerId === youId && trade.status === 'pending');
  const outgoing = trades.find((trade) => trade.fromPlayerId === youId && trade.status === 'pending') ?? null;
  const [targetId, setTargetId] = useState(others[0]?.id ?? '');
  const [give, setGive] = useState<Resources>({ ...EMPTY });
  const [want, setWant] = useState<Resources>({ ...EMPTY });
  const selectedId = others.some((player) => player.id === targetId) ? targetId : (others[0]?.id ?? '');
  const canSend = Boolean(selectedId) && total(give) >= 1 && total(want) >= 1
    && give.wood <= resources.wood && give.food <= resources.food && give.iron <= resources.iron;

  const nameOf = (id: string) => players.find((player) => player.id === id)?.name ?? 'Player';

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/30 p-3 sm:items-center" onClick={onClose}>
      <div
        className="card flex max-h-[90dvh] w-full max-w-md flex-col overflow-y-auto p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="trade-title"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 id="trade-title" className="text-heading">Trade</h2>
          <button type="button" className="btn btn-ghost" onClick={onClose}>Close</button>
        </div>

        {incoming.length > 0 && (
          <section className="mb-4 space-y-2" aria-label="Incoming offers">
            <h3 className="text-meta">Incoming offers</h3>
            {incoming.map((trade) => (
              <article key={trade.id} className="rounded-2xl border border-zinc-200 p-3" data-testid="incoming-trade-offer">
                <p className="text-body">{nameOf(trade.fromPlayerId)} offers {formatBundle(trade.offer)}</p>
                <p className="text-body mt-1">They want {formatBundle(trade.request)}</p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button type="button" className="btn btn-primary" onClick={() => onRespond(trade.id, 'accept')}>
                    Accept
                  </button>
                  <button type="button" className="btn btn-ghost" onClick={() => onRespond(trade.id, 'decline')}>
                    Decline
                  </button>
                </div>
              </article>
            ))}
          </section>
        )}

        {outgoing && (
          <section className="mb-4 rounded-2xl border border-zinc-200 p-3" aria-label="Pending offer">
            <h3 className="text-meta">Your offer</h3>
            <p className="text-body mt-2">
              Waiting for {nameOf(outgoing.toPlayerId)}: give {formatBundle(outgoing.offer)} for {formatBundle(outgoing.request)}
            </p>
            <button type="button" className="btn btn-ghost mt-3 w-full" onClick={() => onCancel(outgoing.id)}>
              Cancel
            </button>
          </section>
        )}

        <label htmlFor="trade-player" className="text-meta">Trade with</label>
        <select
          id="trade-player"
          className="mt-1 w-full rounded-2xl border border-zinc-200 bg-white px-4 py-3"
          value={selectedId}
          onChange={(event) => setTargetId(event.target.value)}
          disabled={others.length === 0}
        >
          {others.length === 0 && <option value="">No other players</option>}
          {others.map((player) => (
            <option key={player.id} value={player.id}>
              {player.name}{player.isBot ? ' (bot)' : ''}
            </option>
          ))}
        </select>

        <h3 className="text-meta mt-4">You give</h3>
        <div className="mt-2 space-y-2">
          {KINDS.map(({ key, label, Icon, fill, ink }) => (
            <ResourceStepper
              key={`give-${key}`}
              label={label}
              value={give[key]}
              max={resources[key]}
              fill={fill}
              ink={ink}
              Icon={Icon}
              onChange={(next) => setGive((current) => ({ ...current, [key]: next }))}
            />
          ))}
        </div>

        <h3 className="text-meta mt-4">You want</h3>
        <div className="mt-2 space-y-2">
          {KINDS.map(({ key, label, Icon, fill, ink }) => (
            <ResourceStepper
              key={`want-${key}`}
              label={label}
              value={want[key]}
              max={9}
              fill={fill}
              ink={ink}
              Icon={Icon}
              onChange={(next) => setWant((current) => ({ ...current, [key]: next }))}
            />
          ))}
        </div>

        <button
          type="button"
          className="btn btn-primary mt-4 w-full"
          disabled={!canSend}
          onClick={() => {
            if (!canSend) return;
            onOffer(selectedId, give, want);
            setGive({ ...EMPTY });
            setWant({ ...EMPTY });
          }}
        >
          Send Offer
        </button>
      </div>
    </div>
  );
}
