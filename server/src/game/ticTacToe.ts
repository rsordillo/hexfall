export type TicTacToeMark = 'X' | 'O';
export type TicTacToeCell = TicTacToeMark | null;

export const TIC_TAC_TOE_TURN_MS = 18_000;

const LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

export function emptyTicTacToeBoard(): TicTacToeCell[] {
  return Array.from({ length: 9 }, () => null);
}

export function ticTacToeWinner(board: TicTacToeCell[]): TicTacToeMark | null {
  for (const [a, b, c] of LINES) {
    const mark = board[a!];
    if (mark && mark === board[b!] && mark === board[c!]) return mark;
  }
  return null;
}

export function ticTacToeOpenCells(board: TicTacToeCell[]): number[] {
  return board.map((cell, index) => (cell ? -1 : index)).filter((index) => index >= 0);
}

export function ticTacToeDraw(board: TicTacToeCell[]): boolean {
  return !ticTacToeWinner(board) && ticTacToeOpenCells(board).length === 0;
}

export function applyTicTacToeMove(board: TicTacToeCell[], index: number, mark: TicTacToeMark): TicTacToeCell[] {
  if (!Number.isInteger(index) || index < 0 || index > 8) throw new Error('Invalid square');
  if (board[index]) throw new Error('Square is taken');
  const next = [...board];
  next[index] = mark;
  return next;
}

function findWinningMove(board: TicTacToeCell[], mark: TicTacToeMark): number | null {
  for (const index of ticTacToeOpenCells(board)) {
    const next = applyTicTacToeMove(board, index, mark);
    if (ticTacToeWinner(next) === mark) return index;
  }
  return null;
}

export function chooseTicTacToeMove(
  board: TicTacToeCell[],
  mark: TicTacToeMark,
  rng: { pick<T>(items: T[]): T; next(): number },
): number {
  const win = findWinningMove(board, mark);
  if (win !== null) return win;
  const opponent: TicTacToeMark = mark === 'X' ? 'O' : 'X';
  const block = findWinningMove(board, opponent);
  if (block !== null) return block;
  if (!board[4]) return 4;
  const open = ticTacToeOpenCells(board);
  return rng.pick(open);
}

export function randomOpenCell(board: TicTacToeCell[], rng: { pick<T>(items: T[]): T }): number {
  return rng.pick(ticTacToeOpenCells(board));
}
