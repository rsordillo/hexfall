import type { DamageEvent } from '@shared/types';

export default function FeedCard({ event, delayMs = 0 }: { event: DamageEvent; delayMs?: number }) {
  const murder = event.kind === 'murder' || event.severity === 'danger';
  return (
    <div
      className="event-card rounded-xl px-3 py-2 text-body"
      data-feed-kind={event.kind}
      style={{
        animationDelay: `${delayMs}ms`,
        background: murder ? '#FEE2E2' : undefined,
        border: murder ? '1.5px solid #DC2626' : '1px solid #e4e4e7',
        color: murder ? '#991B1B' : undefined,
        fontWeight: murder ? 650 : undefined,
      }}
    >
      {event.text}
    </div>
  );
}
