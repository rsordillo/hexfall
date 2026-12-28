import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from '../lib/motion';
import {
  detectLifeLoss,
  lifeLossBaselineAction,
  lifeLossCallout,
  lifeLossDurationMs,
  type LifeLossEvent,
  type LifeSnapshot,
} from './lifeLoss';
import './life-loss.css';

function LifeLossHeart({ lost, dropIndex }: { lost: boolean; dropIndex: number }) {
  return (
    <span
      className={`life-loss-heart ${lost ? 'is-lost' : 'is-kept'}`}
      style={lost ? { ['--drop-i' as string]: dropIndex } : undefined}
      aria-hidden
    >
      <svg viewBox="0 0 24 24">
        <path
          d="M12 20.4s-7.4-4.6-7.4-9.6C4.6 7.6 6.6 5.8 9.1 5.8c1.4 0 2.6.7 2.9 1.8.3-1.1 1.5-1.8 2.9-1.8 2.5 0 4.5 1.8 4.5 5 0 5-7.4 9.6-7.4 9.6Z"
          fill={lost ? '#fb7185' : '#e11d48'}
          stroke="#18181b"
          strokeWidth="1.7"
        />
        {lost && <path className="life-loss-crack" d="M12.1 7.2 10.4 11.1 13.2 13.2 11.3 17.4" />}
      </svg>
    </span>
  );
}

export default function LifeLossOverlay({
  event,
  onDismiss,
}: {
  event: LifeLossEvent;
  onDismiss: () => void;
}) {
  const reduced = prefersReducedMotion();
  const copy = lifeLossCallout(event.lost, event.remainingLives);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const restoreFocus = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    restoreFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    dialog?.focus();
    return () => {
      if (dialog?.open) dialog.close();
      if (restoreFocus.current?.isConnected) restoreFocus.current.focus();
    };
  }, [event]);

  useEffect(() => {
    const timer = window.setTimeout(onDismiss, lifeLossDurationMs(reduced));
    return () => window.clearTimeout(timer);
  }, [event, onDismiss, reduced]);

  return (
    <dialog
      ref={dialogRef}
      className={`life-loss-overlay ${reduced ? 'is-reduced' : ''} ${event.eliminated ? 'is-eliminated' : ''}`}
      data-life-loss-overlay="true"
      data-lives-lost={event.lost}
      data-lives-left={event.remainingLives}
      aria-live="assertive"
      aria-label={`${copy.headline}. ${copy.detail}. Tap to dismiss.`}
      tabIndex={-1}
      onClick={onDismiss}
      onCancel={(cancelEvent) => {
        cancelEvent.preventDefault();
        onDismiss();
      }}
    >
      <p className="life-loss-kicker">{event.eliminated ? 'Eliminated' : 'Hit!'}</p>
      <p className="life-loss-headline">{copy.headline}</p>
      <div className="life-loss-hearts" aria-hidden>
        {Array.from({ length: event.previousLives }, (_, index) => {
          const lost = index >= event.remainingLives;
          return (
            <LifeLossHeart
              key={`${event.previousLives}-${event.remainingLives}-${index}`}
              lost={lost}
              dropIndex={lost ? index - event.remainingLives : 0}
            />
          );
        })}
      </div>
      <p className="life-loss-detail">{copy.detail}</p>
      <p className="life-loss-hint">Tap to skip</p>
    </dialog>
  );
}

export function useLifeLossOverlay({
  lives,
  phase,
  playerId,
  roomCode,
  connected,
  syncSeq,
}: {
  lives: number | undefined;
  phase: string | undefined;
  playerId: string | undefined;
  roomCode: string | undefined;
  connected: boolean;
  syncSeq: number;
}): { event: (LifeLossEvent & { id: number }) | null; dismiss: () => void } {
  const snapshot = useRef<LifeSnapshot | null>(null);
  const primed = useRef(false);
  const staleSeq = useRef<number | null>(null);
  const eventId = useRef(0);
  const [event, setEvent] = useState<(LifeLossEvent & { id: number }) | null>(null);
  const dismiss = useCallback(() => setEvent(null), []);

  useEffect(() => {
    const action = lifeLossBaselineAction({
      connected,
      hasSnapshotData: lives != null && Boolean(phase) && Boolean(playerId) && Boolean(roomCode),
      primed: primed.current,
      syncSeq,
      staleSeq: staleSeq.current,
    });
    if (action === 'reset') {
      snapshot.current = null;
      primed.current = false;
      staleSeq.current = syncSeq;
      setEvent(null);
      return;
    }
    if (action === 'wait' || lives == null || !phase || !playerId || !roomCode) return;
    const next: LifeSnapshot = { lives, phase, playerId, roomCode };
    if (action === 'prime') {
      snapshot.current = next;
      primed.current = true;
      staleSeq.current = null;
      return;
    }
    const loss = detectLifeLoss(snapshot.current, next);
    snapshot.current = next;
    if (phase === 'LOBBY') {
      setEvent(null);
      return;
    }
    if (!loss) return;
    eventId.current += 1;
    setEvent({ ...loss, id: eventId.current });
  }, [lives, phase, playerId, roomCode, connected, syncSeq]);

  return { event, dismiss };
}
