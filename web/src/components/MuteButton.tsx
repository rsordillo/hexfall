export default function MuteButton({
  muted,
  onToggle,
  compact = false,
}: {
  muted: boolean;
  onToggle: () => void;
  compact?: boolean;
}) {
  return (
    <button
      type="button"
      className={compact
        ? 'phone-utility-btn px-2 text-meta'
        : 'btn btn-ghost'}
      onClick={onToggle}
      aria-pressed={muted}
      aria-label={muted ? 'Unmute sound' : 'Mute sound'}
    >
      {muted ? 'Sound' : 'Mute'}
    </button>
  );
}
