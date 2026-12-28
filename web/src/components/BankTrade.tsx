import { useEffect, useState } from 'react';
import {
  BANK_TRADE_GIVE,
  RESOURCE_KINDS,
  RESOURCE_LABELS,
  bankTradeDisabledReason,
  bankTradeGiveOptions,
} from '@shared/gameRules';
import type { ResourceKind, Resources } from '@shared/types';
import { FoodIcon, IronIcon, WoodIcon } from './Icons';

const RESOURCE_STYLE: Record<ResourceKind, { fill: string; ink: string; Icon: typeof WoodIcon }> = {
  wood: { fill: '#bbf7d0', ink: '#166534', Icon: WoodIcon },
  food: { fill: '#fef08a', ink: '#713f12', Icon: FoodIcon },
  iron: { fill: '#bfdbfe', ink: '#1e40af', Icon: IronIcon },
};

function ResourcePick({
  kind,
  count,
  selected,
  disabled,
  onClick,
}: {
  kind: ResourceKind;
  count?: number;
  selected: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  const { fill, ink, Icon } = RESOURCE_STYLE[kind];
  const label = RESOURCE_LABELS[kind];
  return (
    <button
      type="button"
      className="chip bank-trade-pick"
      aria-pressed={selected}
      aria-label={count == null ? label : `${label}, ${count}`}
      disabled={disabled}
      onClick={onClick}
      style={{
        background: fill,
        color: ink,
        outline: selected ? `2px solid ${ink}` : '2px solid transparent',
        opacity: disabled ? 0.4 : 1,
      }}
    >
      <Icon size={14} />
      {label}
      {count != null && <span>{count}</span>}
    </button>
  );
}

export default function BankTrade({
  resources,
  onTrade,
}: {
  resources: Resources;
  onTrade: (giveResource: ResourceKind, receiveResource: ResourceKind) => void;
}) {
  const giveOptions = bankTradeGiveOptions(resources);
  const reason = bankTradeDisabledReason(resources);
  const autoGive = giveOptions.length === 1 ? giveOptions[0]! : null;
  const [open, setOpen] = useState(false);
  const [give, setGive] = useState<ResourceKind | null>(autoGive);
  const [receive, setReceive] = useState<ResourceKind | null>(null);

  useEffect(() => {
    if (reason) {
      setOpen(false);
      setGive(null);
      setReceive(null);
      return;
    }
    if (autoGive) setGive(autoGive);
    else if (give && resources[give] < BANK_TRADE_GIVE) setGive(null);
    if (give && receive === give) setReceive(null);
  }, [autoGive, give, reason, receive, resources]);

  if (reason) {
    return (
      <div className="mb-3" data-bank-trade="locked">
        <button type="button" className="btn btn-ghost w-full" disabled aria-label="3 for 1 bank trade">
          3:1 Bank
        </button>
        <p className="craft-disabled-reason mt-1 text-center" data-craft-reason="3:1 Bank" style={{ textTransform: 'none', letterSpacing: 0 }}>
          {reason}
        </p>
      </div>
    );
  }

  if (!open) {
    return (
      <div className="mb-3" data-bank-trade="ready">
        <button
          type="button"
          className="btn btn-ghost w-full"
          aria-expanded={false}
          aria-label="3 for 1 bank trade"
          onClick={() => {
            setGive(autoGive);
            setReceive(null);
            setOpen(true);
          }}
        >
          3:1 Bank
        </button>
      </div>
    );
  }

  const canConfirm = Boolean(give && receive && give !== receive && resources[give] >= BANK_TRADE_GIVE);

  return (
    <section className="card mb-3 p-3" aria-label="3 for 1 bank trade" data-bank-trade="open">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-body">3:1 Bank</h2>
        <button type="button" className="btn btn-ghost px-3 py-1" onClick={() => setOpen(false)}>
          Close
        </button>
      </div>

      <p className="text-meta mb-1.5">Give 3</p>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Give 3">
        {RESOURCE_KINDS.map((kind) => (
          <ResourcePick
            key={`give-${kind}`}
            kind={kind}
            count={resources[kind]}
            selected={give === kind}
            disabled={resources[kind] < BANK_TRADE_GIVE}
            onClick={() => {
              setGive(kind);
              if (receive === kind) setReceive(null);
            }}
          />
        ))}
      </div>

      <p className="text-meta mt-3 mb-1.5">Get 1</p>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Get 1">
        {RESOURCE_KINDS.filter((kind) => kind !== give).map((kind) => (
          <ResourcePick
            key={`get-${kind}`}
            kind={kind}
            selected={receive === kind}
            disabled={!give}
            onClick={() => setReceive(kind)}
          />
        ))}
      </div>

      <button
        type="button"
        className="btn btn-primary mt-3 w-full"
        disabled={!canConfirm}
        onClick={() => {
          if (!give || !receive || give === receive) return;
          onTrade(give, receive);
          setOpen(false);
          setReceive(null);
        }}
      >
        {give && receive
          ? `Trade ${BANK_TRADE_GIVE} ${RESOURCE_LABELS[give]} for 1 ${RESOURCE_LABELS[receive]}`
          : 'Trade'}
      </button>
    </section>
  );
}
