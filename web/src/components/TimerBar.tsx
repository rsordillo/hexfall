import { useEffect, useMemo, useState } from 'react';

export default function TimerBar({
  endsAt,
  startedAt,
  serverNow,
  compact = false,
}: {
  endsAt: number | null;
  startedAt?: number | null;
  serverNow: number;
  compact?: boolean;
}) {
  const [now, setNow] = useState(() => performance.now());
  const receivedAt = useMemo(() => performance.now(), [serverNow]);
  useEffect(() => {
    if (endsAt === null) return;
    const id = window.setInterval(() => setNow(performance.now()), 120);
    return () => window.clearInterval(id);
  }, [endsAt]);
  if (endsAt === null) return null;
  const localNow = serverNow + Math.max(0, now - receivedAt);
  const remain = Math.max(0, endsAt - localNow);
  const total = Math.max(1, endsAt - (startedAt ?? endsAt - 20000));
  const pct = Math.max(0, Math.min(1, remain / total));
  const seconds = Math.ceil(remain / 1000);
  const r = 16;
  const c = 2 * Math.PI * r;
  return (
    <div className="flex items-center gap-3">
      {!compact && (
        <div className="h-1.5 w-28 overflow-hidden rounded-full bg-zinc-200">
          <div className="h-full rounded-full bg-zinc-900 transition-[width] duration-150 motion-reduce:transition-none" style={{ width: `${pct * 100}%` }} />
        </div>
      )}
      <div className="relative inline-flex h-10 w-10 items-center justify-center" aria-label={`${seconds} seconds left`}>
        <svg width="40" height="40" className="-rotate-90">
          <circle cx="20" cy="20" r={r} fill="none" stroke="#e4e4e7" strokeWidth="3" />
          <circle
            cx="20"
            cy="20"
            r={r}
            fill="none"
            stroke="#18181b"
            strokeWidth="3"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - pct)}
            strokeLinecap="round"
          />
        </svg>
        <span className="absolute text-meta" style={{ textTransform: 'none', letterSpacing: 0, color: '#18181b' }}>
          {seconds}
        </span>
      </div>
    </div>
  );
}
