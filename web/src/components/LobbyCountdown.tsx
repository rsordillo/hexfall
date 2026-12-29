import { useEffect, useMemo, useState } from 'react';
import { formatMmSs, LOBBY_WAITING_FOR_PLAYERS } from '@shared/gameRules';

export default function LobbyCountdown({
  endsAt,
  serverNow,
  waitingForPlayers = false,
  large = false,
  paused = false,
}: {
  endsAt: number | null;
  serverNow: number;
  waitingForPlayers?: boolean;
  large?: boolean;
  paused?: boolean;
}) {
  const [now, setNow] = useState(Date.now());
  const skew = useMemo(() => Date.now() - serverNow, [serverNow]);
  useEffect(() => {
    if (paused) return;
    const id = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(id);
  }, [paused]);
  const remain = endsAt ? Math.max(0, endsAt - (paused ? serverNow : now - skew)) : 0;
  const label = endsAt ? formatMmSs(remain) : '-';
  return (
    <div className={`text-center ${large ? 'mt-4' : ''}`}>
      <p className="text-meta">Lobby countdown</p>
      <p
        className={large ? 'text-display mt-1 tabular-nums' : 'text-heading mt-1 tabular-nums'}
        aria-live="polite"
        aria-label={`Lobby countdown ${label}`}
      >
        {label}
      </p>
      {waitingForPlayers && (
        <p className="text-body mt-2">{LOBBY_WAITING_FOR_PLAYERS}</p>
      )}
    </div>
  );
}
