export default function AwayBadge({ compact = false }: { compact?: boolean }) {
  return (
    <span
      className="away-badge"
      data-away-badge="true"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        borderRadius: 999,
        padding: compact ? '1px 7px' : '2px 8px',
        background: '#fef3c7',
        color: '#92400e',
        fontSize: compact ? 11 : 12,
        fontWeight: 700,
        letterSpacing: 0,
        textTransform: 'none',
      }}
    >
      Away / Reconnecting
    </span>
  );
}
