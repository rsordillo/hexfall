import { useEffect, useMemo, useRef, useState } from 'react';
import type { PublicPlayer, ResourceKind, Resources, TradeOffer } from '@shared/types';
import BankTrade from './BankTrade';
import { FoodIcon, IronIcon, WoodIcon } from './Icons';

const EMPTY: Resources = { wood: 0, food: 0, iron: 0 };
const KINDS = [
  { key: 'wood', label: 'Wood', Icon: WoodIcon, fill: '#3ddc64', ink: '#053d14' },
  { key: 'food', label: 'Food', Icon: FoodIcon, fill: '#ffc107', ink: '#5c2200' },
  { key: 'iron', label: 'Iron', Icon: IronIcon, fill: '#8aa4c8', ink: '#12203a' },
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
  error,
  bankTradeAvailable = false,
  onClose,
  onOffer,
  onRespond,
  onCancel,
  onBankTrade,
}: {
  youId: string;
  players: PublicPlayer[];
  resources: Resources;
  trades: TradeOffer[];
  error?: string | null;
  bankTradeAvailable?: boolean;
  onClose: () => void;
  onOffer: (toPlayerIds: string[], offer: Resources, request: Resources) => void;
  onRespond: (offerId: string, action: 'accept' | 'decline') => void;
  onCancel: (offerId: string) => void;
  onBankTrade?: (giveResource: ResourceKind, receiveResource: ResourceKind) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const previouslyFocused = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    previouslyFocused.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (dialog && !dialog.open) dialog.showModal();
    const closeButton = dialog?.querySelector<HTMLElement>('[data-trade-close]');
    closeButton?.focus();
    return () => {
      if (dialog?.open) dialog.close();
      previouslyFocused.current?.focus();
    };
  }, []);
  const others = useMemo(
    () => players.filter((player) => player.id !== youId && player.isAlive),
    [players, youId],
  );
  const incoming = trades.filter((trade) => trade.toPlayerId === youId && trade.status === 'pending');
  const outgoing = trades.filter((trade) => trade.fromPlayerId === youId && trade.status === 'pending');
  const outgoingLead = outgoing[0] ?? null;
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [give, setGive] = useState<Resources>({ ...EMPTY });
  const [want, setWant] = useState<Resources>({ ...EMPTY });
  const livingIds = others.map((player) => player.id);
  const selected = selectedIds.filter((id) => livingIds.includes(id));
  const allSelected = others.length > 0 && selected.length === others.length;
  const canSend = selected.length > 0 && total(give) >= 1 && total(want) >= 1
    && give.wood <= resources.wood && give.food <= resources.food && give.iron <= resources.iron;

  const nameOf = (id: string) => players.find((player) => player.id === id)?.name ?? 'Player';
  const togglePlayer = (id: string) => {
    setSelectedIds((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  };

  return (
    <dialog
      ref={dialogRef}
      className="trade-dialog"
      aria-labelledby="trade-title"
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
    >
      <div className="card flex max-h-[90dvh] w-full max-w-md flex-col overflow-y-auto p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 id="trade-title" className="text-heading">Trade</h2>
          <button type="button" className="btn btn-ghost" data-trade-close onClick={onClose}>Close</button>
        </div>

        {error && (
          <p role="alert" className="mb-3 rounded-xl px-3 py-2 text-body" style={{ background: '#ff8a8a', color: '#6b0f0f' }}>
            {error}
          </p>
        )}

        {onBankTrade && (
          <div className="mb-4" data-trade-bank="true">
            <BankTrade
              embedded
              available={bankTradeAvailable}
              resources={resources}
              onTrade={onBankTrade}
            />
          </div>
        )}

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

        {outgoingLead && (
          <section className="mb-4 rounded-2xl border border-zinc-200 p-3" aria-label="Pending offer">
            <h3 className="text-meta">Your offer</h3>
            <p className="text-body mt-2">
              Waiting for {outgoing.map((trade) => nameOf(trade.toPlayerId)).join(', ')}: give {formatBundle(outgoingLead.offer)} for {formatBundle(outgoingLead.request)}
            </p>
            <button type="button" className="btn btn-ghost mt-3 w-full" onClick={() => onCancel(outgoingLead.id)}>
              Cancel
            </button>
          </section>
        )}

        <fieldset className="mt-1">
          <legend className="text-meta">Trade with</legend>
          <label className="mt-2 flex items-center gap-3 rounded-2xl border border-zinc-200 px-3 py-2">
            <input
              type="checkbox"
              checked={allSelected}
              disabled={others.length === 0}
              onChange={() => setSelectedIds(allSelected ? [] : livingIds)}
            />
            <span className="text-body">Select all players</span>
          </label>
          <div className="mt-2 space-y-2">
            {others.length === 0 && <p className="text-body">No other players</p>}
            {others.map((player) => (
              <label key={player.id} className="flex items-center gap-3 rounded-2xl border border-zinc-200 px-3 py-2">
                <input
                  type="checkbox"
                  checked={selected.includes(player.id)}
                  onChange={() => togglePlayer(player.id)}
                />
                <span className="text-body">{player.name}{player.isBot ? ' (bot)' : ''}</span>
              </label>
            ))}
          </div>
        </fieldset>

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
            onOffer(selected, give, want);
            setGive({ ...EMPTY });
            setWant({ ...EMPTY });
          }}
        >
          Send Offer
        </button>
      </div>
    </dialog>
  );
}
