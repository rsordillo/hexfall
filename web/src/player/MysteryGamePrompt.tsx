import { useEffect, useState } from 'react';
import type { MiniGameKind, MysteryChoice, MysteryOutcome } from '@shared/types';
import { GAME_TITLES } from '@shared/gameRules';
import { MysteryOutcomeTiles } from '../components/GameVisuals';

export default function MysteryGamePrompt({
  submitted,
  choice,
  outcome,
  kind,
  winCondition,
  onPlay,
  onSkip,
}: {
  submitted: boolean;
  choice: MysteryChoice | null;
  outcome: MysteryOutcome | null;
  kind: MiniGameKind | null;
  winCondition: string;
  onPlay: () => void;
  onSkip: () => void;
}) {
  const [pending, setPending] = useState(false);
  const locked = submitted || pending;
  const title = kind ? GAME_TITLES[kind] : 'Mystery Game';
  const status = !submitted
    ? 'Win to earn this hex’s reward'
    : choice === 'skip' || outcome === 'skip'
      ? 'Skipped'
      : 'Starting Mystery Game…';

  useEffect(() => {
    if (!submitted) setPending(false);
  }, [submitted]);

  return (
    <div className="mystery-reveal flex flex-col gap-3">
      <p className="text-meta">{title}</p>
      <p className="text-body whitespace-pre-line">{winCondition}</p>
      <MysteryOutcomeTiles />
      <p className="text-body" aria-live="polite">{status}</p>
      <div className="grid gap-2">
        <button
          type="button"
          className="btn btn-primary spring-pop min-h-12 disabled:opacity-100"
          disabled={locked}
          onClick={() => {
            if (locked) return;
            setPending(true);
            onPlay();
          }}
        >
          Play Mystery Game
        </button>
        <button
          type="button"
          className="btn btn-ghost spring-pop min-h-12 disabled:opacity-100"
          disabled={locked}
          onClick={() => {
            if (locked) return;
            setPending(true);
            onSkip();
          }}
        >
          Skip
        </button>
      </div>
    </div>
  );
}
