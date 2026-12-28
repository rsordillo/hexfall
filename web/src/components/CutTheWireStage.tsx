import { useEffect, useRef, useState } from 'react';
import type { CutTheWirePublic } from '@shared/types';

export default function CutTheWireStage({
  state,
  serverNow,
  compact = false,
}: {
  state: CutTheWirePublic;
  serverNow: number;
  compact?: boolean;
}) {
  const clock = useRef({ serverNow, at: performance.now() });
  if (clock.current.serverNow !== serverNow) clock.current = { serverNow, at: performance.now() };
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const id = window.setInterval(() => setNow(clock.current.serverNow + (performance.now() - clock.current.at)), 80);
    return () => window.clearInterval(id);
  }, []);
  const remain = state.turnEndsAt ? Math.max(0, Math.ceil((state.turnEndsAt - now) / 1000)) : 0;
  const sparking = state.wires.find((wire) => wire.sparking);

  return (
    <div className={`cut-wire-stage ${compact ? 'is-compact' : ''} ${state.exploding ? 'is-boom' : ''}`} data-cut-the-wire="true">
      <div className="cut-wire-bomb" aria-hidden>
        <svg viewBox="0 0 220 150" className="cut-wire-bomb-svg">
          <ellipse cx="110" cy="92" rx="62" ry="48" fill="#1f2937" stroke="#111111" strokeWidth="4" />
          <ellipse cx="92" cy="78" rx="16" ry="10" fill="#4b5563" />
          <rect x="98" y="38" width="24" height="18" rx="4" fill="#374151" stroke="#111111" strokeWidth="3" />
          <path d="M110 38c8-18 28-22 40-10" fill="none" stroke="#f59e0b" strokeWidth="4" strokeLinecap="round" />
          <circle cx="154" cy="26" r="6" fill={state.exploding ? '#ef4444' : '#fbbf24'} />
        </svg>
      </div>
      <p className="text-heading text-center">
        {state.exploding ? 'BOOM!' : `${state.turnPlayerName ?? 'Someone'} to cut`}
      </p>
      {!state.exploding && (
        <p className="text-display text-center" aria-live="polite">{remain}s</p>
      )}
      {state.exploding && sparking && (
        <p className="text-body text-center">{sparking.name} was the live wire!</p>
      )}
      {state.lastCutByName && !state.exploding && (
        <p className="text-meta text-center">Last cut by {state.lastCutByName}</p>
      )}
      <div className="cut-wire-list">
        {state.wires.map((wire) => (
          <div
            key={wire.index}
            className={`cut-wire ${wire.cut ? 'is-cut' : ''} ${wire.sparking ? 'is-spark' : ''}`}
            style={{ ['--wire' as string]: wire.fill, ['--wire-ink' as string]: wire.ink }}
          >
            <span className="cut-wire-line" />
            <span className="cut-wire-name">{wire.name}</span>
            <span className="cut-wire-status">{wire.sparking ? 'LIVE' : wire.cut ? 'Cut' : 'Intact'}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
