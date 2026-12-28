export default function PausedBanner({
  paused,
  host = false,
  onResume,
}: {
  paused: boolean;
  host?: boolean;
  onResume?: () => void;
}) {
  if (!paused) return null;
  return (
    <div
      className="paused-overlay"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="paused-heading"
      data-paused-banner="true"
    >
      <div className="paused-card">
        <p id="paused-heading" className="text-display">Paused</p>
        <p className="text-body mt-2">The host paused the match. Timers are frozen.</p>
        {host && onResume && (
          <button type="button" className="btn btn-primary mt-4" onClick={onResume} data-host-resume="true">
            Resume
          </button>
        )}
      </div>
    </div>
  );
}
