import { useState } from 'react';
import type { MurderClue, PublicPlayer } from '@shared/types';
import { NamedPlayer } from './FeedText';

export default function CluesPanel({
  clues,
  players = [],
  compact = false,
}: {
  clues: MurderClue[];
  players?: PublicPlayer[];
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className={compact ? '' : 'w-full'}>
      <button
        type="button"
        className="btn btn-ghost w-full"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        Clues ({clues.length})
      </button>
      {open && (
        <div className="mt-2 space-y-1.5 rounded-2xl border border-zinc-200 bg-white px-3 py-2">
          {clues.length === 0 && <p className="text-body">No murders yet</p>}
          {clues.map((clue, i) => {
            const victim = players.find((player) => player.id === clue.victimId);
            return (
              <p key={`${clue.victimId}-${clue.round}-${i}`} className="flex flex-wrap items-center gap-1.5 text-body">
                <span>R{clue.round}:</span>
                {victim ? <NamedPlayer player={victim} /> : <span>{clue.victimName}</span>}
                <span>on hex {clue.hexLabel}</span>
              </p>
            );
          })}
        </div>
      )}
    </div>
  );
}
