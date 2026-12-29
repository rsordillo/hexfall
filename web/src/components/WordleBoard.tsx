import type { WordleTile } from '@shared/types';
import { WORDLE_KEYBOARD_ROWS, WORDLE_LENGTH, WORDLE_MAX_GUESSES } from '@shared/wordle';

const TILE_FILL: Record<WordleTile, string> = {
  green: '#3ddc64',
  yellow: '#ffc107',
  gray: '#6b7280',
};

const TILE_MARK: Record<WordleTile, string> = {
  green: '✓',
  yellow: '~',
  gray: '×',
};

const TILE_LABEL: Record<WordleTile, string> = {
  green: 'exact',
  yellow: 'wrong spot',
  gray: 'miss',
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
          {row.tiles.map((tile, col) => {
            const letter = hideLetters ? '' : (row.letters[col] ?? '').trim();
            const result = tile ? TILE_LABEL[tile] : 'empty';
            return (
              <div
                key={`${rowIndex}-${col}`}
                className={`wordle-tile ${tile ? `is-${tile}` : ''}`}
                style={{ background: tile ? TILE_FILL[tile] : '#fff', color: '#111111' }}
                aria-label={`Row ${rowIndex + 1} column ${col + 1}${letter ? ` ${letter}` : ''} ${result}`}
              >
                <span>{letter}</span>
                {tile && <span className="wordle-tile-mark" aria-hidden>{TILE_MARK[tile]}</span>}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

export function WordleKeyboard({
  keys,
  disabled,
  enterReady = false,
  onKey,
}: {
  keys: Record<string, WordleTile>;
  disabled?: boolean;
  enterReady?: boolean;
  onKey: (key: string) => void;
}) {
  return (
    <div className="wordle-keyboard" data-wordle-keyboard="true">
      {WORDLE_KEYBOARD_ROWS.map((row) => (
        <div key={row.join('')} className="wordle-keyboard-row">
          {row.map((key) => {
            const tone = keys[key];
            const isEnter = key === 'ENTER';
            const keyDisabled = Boolean(disabled || (isEnter && !enterReady));
            return (
              <button
                key={key}
                type="button"
                className={`wordle-key tap-target ${key === 'ENTER' || key === 'BACK' ? 'is-wide' : ''} ${isEnter ? 'is-enter' : ''} ${isEnter && enterReady && !disabled ? 'is-ready' : ''} ${tone ? `is-${tone}` : ''}`}
                disabled={keyDisabled}
                aria-label={isEnter ? (enterReady ? 'Enter word' : 'Enter, type 4 letters first') : key === 'BACK' ? 'Backspace' : key}
                data-wordle-enter={isEnter ? 'true' : undefined}
                data-wordle-enter-ready={isEnter ? String(Boolean(enterReady && !disabled)) : undefined}
                onClick={() => onKey(key)}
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
