import { useEffect, useRef, useState } from 'react';
import type { MysteryChoice, MysteryOutcome } from '@shared/types';
import { gameSounds } from '../lib/gameSounds';

const FLIP_MS = 1050;
const RESULT_HOLD_MS = 800;
const SKIP_HOLD_MS = 450;

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function faceFor(outcome: MysteryOutcome | null, flipping: boolean): 'idle' | 'reward' | 'challenge' | 'skip' {
  if (flipping) return 'idle';
  if (outcome === 'resources') return 'reward';
  if (outcome === 'challenge') return 'challenge';
  if (outcome === 'skip') return 'skip';
  return 'idle';
}

export default function MysteryCoin({
  submitted,
  choice,
  outcome,
  resetToken = 0,
  onFlip,
  onSkip,
  onSettled,
}: {
  submitted: boolean;
  choice: MysteryChoice | null;
  outcome: MysteryOutcome | null;
  resetToken?: number;
  onFlip: () => void;
  onSkip: () => void;
  onSettled?: () => void;
}) {
  const [pending, setPending] = useState(false);
  const [flipping, setFlipping] = useState(false);
  const [landed, setLanded] = useState(() => Boolean(submitted && outcome));
  const settledRef = useRef(onSettled);
  const settledOnce = useRef(false);
  settledRef.current = onSettled;
  const reduced = prefersReducedMotion();

  const finish = () => {
    if (settledOnce.current) return;
    settledOnce.current = true;
    settledRef.current?.();
  };

  useEffect(() => {
    if (submitted || outcome) return;
    settledOnce.current = false;
    setPending(false);
    setFlipping(false);
    setLanded(false);
  }, [submitted, outcome, resetToken]);

  useEffect(() => {
    if (!outcome) return;
    if (!submitted && !pending && !flipping && !landed) return;

    let cancelled = false;
    const timers: number[] = [];
    const later = (fn: () => void, ms: number) => {
      timers.push(window.setTimeout(() => {
        if (!cancelled) fn();
      }, ms));
    };
    const holdMs = outcome === 'skip' ? SKIP_HOLD_MS : RESULT_HOLD_MS;
    const playOutcomeSound = () => {
      if (outcome === 'resources') gameSounds.mysteryReward();
      else if (outcome === 'challenge') gameSounds.mysteryBust();
    };

    if (landed) {
      later(finish, holdMs);
    } else if (reduced || outcome === 'skip') {
      setFlipping(false);
      setLanded(true);
      playOutcomeSound();
      later(finish, holdMs);
    } else {
      setFlipping(true);
      later(() => {
        setFlipping(false);
        setLanded(true);
        playOutcomeSound();
        later(finish, RESULT_HOLD_MS);
      }, FLIP_MS);
    }

    return () => {
      cancelled = true;
      for (const timer of timers) window.clearTimeout(timer);
    };
  }, [submitted, outcome, landed, reduced, pending, flipping]);

  const face = faceFor(landed ? outcome : null, flipping);
  const locked = submitted || pending || flipping || landed;
  const status =
    flipping ? 'Flipping…'
      : outcome === 'resources' && landed ? 'Reward!'
        : outcome === 'challenge' && landed ? 'Challenge!'
          : landed && (outcome === 'skip' || choice === 'skip') ? 'Skipped'
            : 'Tap the coin or Flip';

  const startFlip = () => {
    if (locked) return;
    setPending(true);
    if (!reduced) {
      setFlipping(true);
      gameSounds.coinFlip();
    }
    onFlip();
  };

  const startSkip = () => {
    if (locked) return;
    setPending(true);
    onSkip();
  };

  return (
    <div className="mystery-card flex flex-col items-center gap-2">
      <button
        type="button"
        className={`mystery-coin ${flipping ? 'is-flipping' : ''} ${landed ? `is-landed is-${face}` : ''}`}
        onClick={startFlip}
        disabled={locked}
        aria-label={locked ? status : 'Flip coin'}
      >
        <span className="mystery-coin-lift">
          <span className="mystery-coin-inner">
            <span className="mystery-coin-face mystery-coin-front" aria-hidden>
              <span className="mystery-coin-shine" />
              {face === 'reward' ? (
                <>
                  <span className="mystery-coin-kicker">Win</span>
                  <span className="mystery-coin-mark">+2</span>
                </>
              ) : face === 'challenge' ? (
                <>
                  <span className="mystery-coin-kicker">Play</span>
                  <span className="mystery-coin-mark">Go</span>
                </>
              ) : face === 'skip' ? (
                <>
                  <span className="mystery-coin-kicker">Safe</span>
                  <span className="mystery-coin-mark">Skip</span>
                </>
              ) : (
                <>
                  <span className="mystery-coin-kicker">50/50</span>
                  <span className="mystery-coin-mark">Flip</span>
                </>
              )}
            </span>
            <span className="mystery-coin-face mystery-coin-back" aria-hidden>
              <span className="mystery-coin-shine" />
              <span className="mystery-coin-kicker">Edge</span>
              <span className="mystery-coin-mark">★</span>
            </span>
          </span>
        </span>
      </button>
      <p className="text-body" aria-live="polite">{status}</p>
      <div className="grid w-full grid-cols-2 gap-2">
        <button type="button" className="btn btn-primary min-h-12 disabled:opacity-100" disabled={locked} onClick={startFlip}>
          Flip
        </button>
        <button type="button" className="btn btn-ghost min-h-12 disabled:opacity-100" disabled={locked} onClick={startSkip}>
          Skip
        </button>
      </div>
    </div>
  );
}
