import { useEffect, useState } from 'react';
import type { MiniGameKind, MysteryChoice, MysteryOutcome } from '@shared/types';
import { GAME_TITLES } from '@shared/gameRules';
import { MysteryOutcomeTiles } from '../components/GameVisuals';
import { useUnlockUnconfirmed } from '../lib/useUnlockOnError';

export default function MysteryGamePrompt({
  submitted,
  choice,
  outcome,
  kind,
  winCondition,
  playable,
  reason,
  rewardPreview,
  onPlay,
  onSkip,
}: {
  submitted: boolean;
  choice: MysteryChoice | null;
  outcome: MysteryOutcome | null;
  kind: MiniGameKind | null;
  winCondition: string;
  playable: boolean;
  reason: string | null;
  rewardPreview: string | null;
  onPlay: () => void;
  onSkip: () => void;
}) {
  const [pending, setPending] = useState(false);
  useUnlockUnconfirmed(submitted, () => setPending(false));
  const locked = submitted || pending || !playable;
  const title = kind ? GAME_TITLES[kind] : 'Mystery Game';
  const status = !playable && !submitted
    ? (reason ?? 'You cannot play this Mystery Game right now')
    : !submitted
      ? (reason ?? 'You can play: alone on a ? hex')
      : choice === 'skip' || outcome === 'skip'
        ? (reason ?? 'Skipped')
        : (reason ?? 'Starting Mystery Game…');

  useEffect(() => {
    if (!submitted) setPending(false);
  }, [submitted]);

  return (
    <div className="mystery-reveal flex flex-col gap-3">
      <p className="text-meta">{title}</p>
      {rewardPreview && (
        <p className="rounded-xl px-3 py-2 text-body font-bold" style={{ background: '#f5f3ff', color: '#5b21b6' }} data-mystery-reward="true">
          {rewardPreview}
        </p>
      )}
      {playable && <p className="text-body whitespace-pre-line">{winCondition}</p>}
      {playable && <MysteryOutcomeTiles />}
      <p className="text-body font-bold" aria-live="polite" data-mystery-status="true">{status}</p>
      {playable ? (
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
      ) : (
        <p className="rounded-xl px-3 py-2 text-body" style={{ background: '#f4f4f5' }} data-mystery-locked="true">
          Mystery Game locked. {reason ?? 'You cannot play right now.'}
        </p>
      )}
    </div>
  );
}
