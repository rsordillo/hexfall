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
        ? 'flex h-10 min-w-10 items-center justify-center rounded-full border border-zinc-200 bg-white px-2 text-meta'
        : 'btn btn-ghost'}
      onClick={onToggle}
      aria-pressed={muted}
      aria-label={muted ? 'Unmute sound' : 'Mute sound'}
    >
      {muted ? 'Sound' : 'Mute'}
    </button>
  );
}
