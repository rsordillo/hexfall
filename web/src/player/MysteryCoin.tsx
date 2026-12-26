import { useEffect, useRef, useState } from 'react';
import type { MysteryChoice, MysteryOutcome } from '@shared/types';
import { gameSounds } from '../lib/gameSounds';

const FLIP_MS = 1050;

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
  settledRef.current = onSettled;
  const reduced = prefersReducedMotion();

  useEffect(() => {
    if (submitted || outcome) return;
    setPending(false);
    setFlipping(false);
    setLanded(false);
  }, [submitted, outcome, resetToken]);

  useEffect(() => {
    if (!outcome || landed) return;
    if (!submitted && !pending && !flipping) return;
    if (reduced || outcome === 'skip') {
      setFlipping(false);
      setLanded(true);
      if (outcome === 'resources') gameSounds.mysteryReward();
      else if (outcome === 'challenge') gameSounds.mysteryBust();
      settledRef.current?.();
      return;
    }
    setFlipping(true);
    const timer = window.setTimeout(() => {
      setFlipping(false);
      setLanded(true);
      if (outcome === 'resources') gameSounds.mysteryReward();
      else gameSounds.mysteryBust();
      settledRef.current?.();
    }, FLIP_MS);
    return () => window.clearTimeout(timer);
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
