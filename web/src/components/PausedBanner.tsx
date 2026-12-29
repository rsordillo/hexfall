import { useEffect, useRef } from 'react';

export default function PausedBanner({
  paused,
  host = false,
  onResume,
}: {
  paused: boolean;
  host?: boolean;
  onResume?: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const resumeRef = useRef<HTMLButtonElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (paused) {
      previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      if (!dialog.open) dialog.showModal();
      (resumeRef.current ?? dialog).focus();
      return () => {
        if (dialog.open) dialog.close();
        previousFocus.current?.focus();
      };
    }
    if (dialog.open) dialog.close();
    return undefined;
  }, [paused]);

  if (!paused) return null;
  return (
    <dialog
      ref={dialogRef}
      className="paused-overlay"
      aria-labelledby="paused-heading"
      data-paused-banner="true"
      onCancel={(event) => event.preventDefault()}
    >
      <div className="paused-card">
        <p id="paused-heading" className="text-display">Paused</p>
        <p className="text-body mt-2">The host paused the match. Timers are frozen until the host resumes.</p>
        {host && onResume && (
          <button ref={resumeRef} type="button" className="btn btn-primary mt-4" onClick={onResume} data-host-resume="true">
            Resume
          </button>
        )}
      </div>
    </dialog>
  );
}
