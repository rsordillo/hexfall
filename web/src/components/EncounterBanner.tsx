export default function EncounterBanner({
  kind,
  count,
}: {
  kind: 'duel' | 'brawl' | 'mystery';
  count?: number;
}) {
  const label = kind === 'brawl' ? 'Brawl' : kind === 'mystery' ? 'Mystery' : 'Duel';
  const detail = count == null
    ? null
    : `${count} ${count === 1 ? 'encounter' : 'encounters'}`;
  return (
    <div className={`encounter-banner is-${kind}`} role="status">
      {detail ? `${label} · ${detail}` : label}
    </div>
  );
}
