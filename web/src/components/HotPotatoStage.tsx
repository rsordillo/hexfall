import { useEffect, useRef, useState } from 'react';
import type { Avatar, PublicPlayer } from '@shared/types';
import AvatarView from './AvatarView';

export function PotatoIcon({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <ellipse cx="16" cy="18" rx="11" ry="9" fill="#F59E0B" />
      <ellipse cx="16" cy="17" rx="9" ry="7" fill="#FBBF24" />
      <circle cx="12" cy="16" r="1.1" fill="#92400E" />
      <circle cx="18.5" cy="18.5" r="1.1" fill="#92400E" />
      <circle cx="15" cy="20.5" r="0.9" fill="#92400E" />
      <path d="M16 8c1.4-2.4 4.2-3.2 5.6-2.2" fill="none" stroke="#B45309" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export default function HotPotatoStage({
  players,
  holderId,
  holderName,
  lastPasserName,
  passCount,
  exploding,
  compact = false,
}: {
  players: Array<Pick<PublicPlayer, 'id' | 'name'> & { avatar?: Avatar }>;
  holderId: string;
  holderName: string;
  lastPasserName?: string | null;
  passCount?: number;
  exploding: boolean;
  compact?: boolean;
}) {
  const boardRef = useRef<HTMLDivElement>(null);
  const seatRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const prevHolder = useRef(holderId);
  const [flight, setFlight] = useState<{ from: { x: number; y: number }; to: { x: number; y: number }; key: number } | null>(null);
  const [cue, setCue] = useState<string | null>(null);

  useEffect(() => {
    if (prevHolder.current === holderId) return;
    const fromId = prevHolder.current;
    prevHolder.current = holderId;
    const cueText = `Passed to ${holderName}!`;
    setCue(cueText);
    const hide = window.setTimeout(() => setCue(null), 1400);
    if (prefersReducedMotion()) {
      return () => window.clearTimeout(hide);
    }
    const board = boardRef.current?.getBoundingClientRect();
    const fromEl = seatRefs.current[fromId]?.getBoundingClientRect();
    const toEl = seatRefs.current[holderId]?.getBoundingClientRect();
    if (board && fromEl && toEl) {
      setFlight({
        key: Date.now(),
        from: { x: fromEl.left + fromEl.width / 2 - board.left, y: fromEl.top + fromEl.height / 2 - board.top },
        to: { x: toEl.left + toEl.width / 2 - board.left, y: toEl.top + toEl.height / 2 - board.top },
      });
      const clear = window.setTimeout(() => setFlight(null), 480);
      return () => {
        window.clearTimeout(hide);
        window.clearTimeout(clear);
      };
    }
    return () => window.clearTimeout(hide);
  }, [holderId, holderName]);

  return (
    <div
      ref={boardRef}
      className={`hot-potato-stage relative ${compact ? 'hot-potato-stage-compact' : ''}`}
      data-hot-potato-stage="true"
    >
      <p className="text-heading text-center">
        {exploding ? 'BOOM!' : 'Hot Potato'}
      </p>
      <p className="text-body mt-1 text-center" aria-live="polite">
        {exploding ? `${holderName} was holding the potato!` : `${holderName} holds the potato`}
        {typeof passCount === 'number' && passCount > 0 ? ` · ${passCount} ${passCount === 1 ? 'pass' : 'passes'}` : ''}
      </p>
      {cue && (
        <p className="hot-potato-cue text-body mt-2 text-center" role="status">{cue}</p>
      )}
      {!cue && lastPasserName && !exploding && (
        <p className="text-meta mt-1 text-center">Last pass from {lastPasserName}</p>
      )}
      <div className={`mt-3 grid gap-2 ${players.length > 3 ? 'grid-cols-2' : 'grid-cols-1'}`}>
        {players.map((player) => {
          const holding = player.id === holderId;
          return (
            <div
              key={player.id}
              ref={(node) => {
                seatRefs.current[player.id] = node;
              }}
              className={`hot-potato-seat ${holding ? 'is-holder' : ''} ${exploding && holding ? 'is-boom' : ''}`}
              data-holder={holding ? 'true' : undefined}
            >
              {player.avatar ? <AvatarView avatar={player.avatar} size={compact ? 28 : 40} /> : null}
              <div className="min-w-0 flex-1">
                <div className="text-body truncate">{player.name}</div>
                {holding && (
                  <div className="hot-potato-badge">
                    <PotatoIcon size={compact ? 18 : 22} />
                    <span>{exploding ? 'Boom' : 'Holding'}</span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
      {flight && (
        <span
          key={flight.key}
          className="hot-potato-flight"
          style={{
            ['--hp-x1' as string]: `${flight.from.x}px`,
            ['--hp-y1' as string]: `${flight.from.y}px`,
            ['--hp-x2' as string]: `${flight.to.x}px`,
            ['--hp-y2' as string]: `${flight.to.y}px`,
          }}
          aria-hidden
        >
          <PotatoIcon size={34} />
        </span>
      )}
    </div>
  );
}
