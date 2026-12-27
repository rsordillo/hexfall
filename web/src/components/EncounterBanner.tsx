export default function EncounterBanner({
  kind,
  count,
}: {
  kind: 'duel' | 'brawl';
  count?: number;
}) {
  const label = kind === 'brawl' ? 'Brawl' : 'Duel';
  const detail = count == null
    ? null
    : `${count} ${count === 1 ? 'encounter' : 'encounters'}`;
  return (
    <div className={`encounter-banner is-${kind}`} role="status">
      {detail ? `${label} · ${detail}` : label}
    </div>
  );
}
