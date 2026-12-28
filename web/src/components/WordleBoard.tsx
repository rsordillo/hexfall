import type { WordleTile } from '@shared/types';
import { WORDLE_KEYBOARD_ROWS, WORDLE_LENGTH, WORDLE_MAX_GUESSES } from '@shared/wordle';
import { tapPressHandlers } from '../minigames/tapPress';

const TILE_FILL: Record<WordleTile, string> = {
  green: '#3ddc64',
  yellow: '#ffc107',
  gray: '#9ca3af',
};

export function WordleGrid({
  rows,
  current = '',
  hideLetters = false,
}: {
  rows: Array<Array<WordleTile | null> | { word: string; tiles: WordleTile[] }>;
  current?: string;
  hideLetters?: boolean;
}) {
  const normalized = Array.from({ length: WORDLE_MAX_GUESSES }, (_, row) => {
    const entry = rows[row];
    if (!entry) return { letters: ['', '', '', ''], tiles: [null, null, null, null] as Array<WordleTile | null> };
    if (Array.isArray(entry)) {
      return { letters: ['', '', '', ''], tiles: entry };
    }
    return {
      letters: entry.word.padEnd(WORDLE_LENGTH, ' ').slice(0, WORDLE_LENGTH).split(''),
      tiles: entry.tiles,
    };
  });
  const currentRow = rows.length;
  if (current && currentRow < WORDLE_MAX_GUESSES) {
    const letters = current.toUpperCase().padEnd(WORDLE_LENGTH, ' ').slice(0, WORDLE_LENGTH).split('');
    normalized[currentRow] = { letters, tiles: [null, null, null, null] };
  }

  return (
    <div className="wordle-grid" data-wordle-grid="true">
      {normalized.map((row, rowIndex) => (
        <div key={rowIndex} className="wordle-row">
          {row.tiles.map((tile, col) => (
            <div
              key={`${rowIndex}-${col}`}
              className={`wordle-tile ${tile ? `is-${tile}` : ''}`}
              style={{ background: tile ? TILE_FILL[tile] : '#fff', color: tile === 'gray' ? '#fff' : '#111111' }}
            >
              {hideLetters ? '' : (row.letters[col] ?? '').trim()}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

export function WordleKeyboard({
  keys,
  disabled,
  onKey,
}: {
  keys: Record<string, WordleTile>;
  disabled?: boolean;
  onKey: (key: string) => void;
}) {
  return (
    <div className="wordle-keyboard" data-wordle-keyboard="true">
      {WORDLE_KEYBOARD_ROWS.map((row) => (
        <div key={row.join('')} className="wordle-keyboard-row">
          {row.map((key) => {
            const tone = keys[key];
            return (
              <button
                key={key}
                type="button"
                className={`wordle-key tap-target ${key === 'ENTER' || key === 'BACK' ? 'is-wide' : ''} ${tone ? `is-${tone}` : ''}`}
                disabled={disabled}
                {...tapPressHandlers(() => onKey(key))}
              >
                {key === 'BACK' ? '⌫' : key}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
