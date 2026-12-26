import { useEffect, useState } from 'react';
import type { MysteryChoice, MysteryOutcome } from '@shared/types';
import { sfx } from '../lib/audio';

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
  onFlip,
  onSkip,
}: {
  submitted: boolean;
  choice: MysteryChoice | null;
  outcome: MysteryOutcome | null;
  onFlip: () => void;
  onSkip: () => void;
}) {
  const [pending, setPending] = useState(false);
  const [flipping, setFlipping] = useState(false);
  const [landed, setLanded] = useState(() => Boolean(submitted && outcome));
  const reduced = prefersReducedMotion();

  useEffect(() => {
    if (!submitted || !outcome || landed) return;
    if (reduced || outcome === 'skip') {
      setFlipping(false);
      setLanded(true);
      return;
    }
    setFlipping(true);
    const timer = window.setTimeout(() => {
      setFlipping(false);
      setLanded(true);
      if (outcome === 'resources') sfx.win();
      else sfx.warn();
    }, FLIP_MS);
    return () => window.clearTimeout(timer);
  }, [submitted, outcome, landed, reduced]);

  const face = faceFor(landed ? outcome : null, flipping);
  const locked = submitted || pending || flipping;
  const status =
    flipping ? 'Flipping…'
      : outcome === 'resources' && landed ? 'Reward!'
        : outcome === 'challenge' && landed ? 'Challenge!'
          : outcome === 'skip' || choice === 'skip' ? 'Skipped'
            : 'Tap the coin or Flip';

  const startFlip = () => {
    if (locked) return;
    setPending(true);
    if (!reduced) {
      setFlipping(true);
      sfx.flip();
    }
    onFlip();
  };

  const startSkip = () => {
    if (locked) return;
    setPending(true);
    onSkip();
  };

  return (
    <div className="flex flex-col items-center gap-4">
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
        <button type="button" className="btn btn-primary disabled:opacity-35" disabled={locked} onClick={startFlip}>
          Flip
        </button>
        <button type="button" className="btn btn-ghost disabled:opacity-35" disabled={locked} onClick={startSkip}>
          Skip
        </button>
      </div>
    </div>
  );
}
