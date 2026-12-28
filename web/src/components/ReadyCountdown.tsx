import { useEffect, useMemo, useState } from 'react';

export default function ReadyCountdown({
  endsAt,
  serverNow,
  paused = false,
  prefix,
  className,
}: {
  endsAt: number;
  serverNow: number;
  paused?: boolean;
  prefix: string;
  className?: string;
}) {
  const [now, setNow] = useState(Date.now());
  const skew = useMemo(() => Date.now() - serverNow, [serverNow]);
  useEffect(() => {
    if (paused) return;
    const id = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(id);
  }, [paused, endsAt, serverNow]);
  const localNow = paused ? serverNow : now - skew;
  const seconds = Math.max(0, Math.ceil((endsAt - localNow) / 1000));
  return (
    <p className={className} data-ready-countdown="true" role="status">
      {prefix} {seconds}s
    </p>
  );
}
