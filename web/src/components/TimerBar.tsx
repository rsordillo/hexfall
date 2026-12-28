import { useEffect, useMemo, useRef, useState } from 'react';
import { gameSounds } from '../lib/gameSounds';

export default function TimerBar({
  endsAt,
  startedAt,
  serverNow,
  compact = false,
  tension = false,
  paused = false,
}: {
  endsAt: number | null;
  startedAt?: number | null;
  serverNow: number;
  compact?: boolean;
  tension?: boolean;
  paused?: boolean;
}) {
  const [now, setNow] = useState(Date.now());
  const skew = useMemo(() => Date.now() - serverNow, [serverNow]);
  const lastTick = useRef<number | null>(null);
  useEffect(() => {
    if (paused) return;
    const id = window.setInterval(() => setNow(Date.now()), 120);
    return () => window.clearInterval(id);
  }, [paused]);
  const localNow = paused ? serverNow : now - skew;
  const remain = endsAt ? Math.max(0, endsAt - localNow) : 0;
  const seconds = endsAt ? Math.ceil(remain / 1000) : 0;
  useEffect(() => {
    if (!tension || !endsAt) {
      lastTick.current = null;
      return;
    }
    if (seconds >= 1 && seconds <= 5 && lastTick.current !== seconds) {
      lastTick.current = seconds;
      gameSounds.countdownTick(seconds);
    }
    if (seconds > 5) lastTick.current = null;
  }, [tension, endsAt, seconds]);
  if (!endsAt) return null;
  const total = Math.max(1, endsAt - (startedAt ?? endsAt - 20000));
  const pct = Math.max(0, Math.min(1, remain / total));
  const r = 16;
  const c = 2 * Math.PI * r;
  return (
    <div className="timer-chip">
      {!compact && (
        <div className="h-1.5 w-28 overflow-hidden rounded-full bg-zinc-200">
          <div className="h-full rounded-full bg-zinc-900 transition-[width] duration-150" style={{ width: `${pct * 100}%` }} />
        </div>
      )}
      <div className={`relative inline-flex items-center justify-center ${compact ? 'h-11 w-11' : 'h-10 w-10'}`} aria-label={`${seconds} seconds left`}>
        <svg width={compact ? 44 : 40} height={compact ? 44 : 40} className="-rotate-90">
          <circle cx={compact ? 22 : 20} cy={compact ? 22 : 20} r={r} fill="none" stroke="#d5d9e4" strokeWidth="3" />
          <circle
            cx={compact ? 22 : 20}
            cy={compact ? 22 : 20}
            r={r}
            fill="none"
            stroke="#111111"
            strokeWidth="3"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - pct)}
            strokeLinecap="round"
          />
        </svg>
        <span className="absolute text-meta" style={{ textTransform: 'none', letterSpacing: 0, color: '#111111', fontFamily: 'Fredoka, sans-serif', fontWeight: 700 }}>
          {seconds}
        </span>
      </div>
    </div>
  );
}
