import { useState } from 'react';
import type { MurderClue } from '@shared/types';

export default function CluesPanel({
  clues,
  compact = false,
}: {
  clues: MurderClue[];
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
          {clues.map((clue, i) => (
            <p key={`${clue.victimId}-${clue.round}-${i}`} className="text-body">
              R{clue.round}: {clue.victimName} on hex {clue.hexLabel}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
