export type ConnectFourDisc = 'R' | 'Y';
export type ConnectFourCell = ConnectFourDisc | null;

export const CONNECT_FOUR_COLS = 5;
export const CONNECT_FOUR_ROWS = 4;
export const CONNECT_FOUR_TURN_MS = 15_000;
export const CONNECT_FOUR_SIZE = CONNECT_FOUR_COLS * CONNECT_FOUR_ROWS;

export function emptyConnectFourBoard(): ConnectFourCell[] {
  return Array.from({ length: CONNECT_FOUR_SIZE }, () => null);
}

export function connectFourIndex(col: number, row: number): number {
  return row * CONNECT_FOUR_COLS + col;
}

export function connectFourDropRow(board: ConnectFourCell[], col: number): number | null {
  if (!Number.isInteger(col) || col < 0 || col >= CONNECT_FOUR_COLS) return null;
  for (let row = 0; row < CONNECT_FOUR_ROWS; row++) {
    if (!board[connectFourIndex(col, row)]) return row;
  }
  return null;
}

export function connectFourOpenColumns(board: ConnectFourCell[]): number[] {
  return Array.from({ length: CONNECT_FOUR_COLS }, (_, col) => col).filter((col) => connectFourDropRow(board, col) !== null);
}

export function applyConnectFourDrop(board: ConnectFourCell[], col: number, disc: ConnectFourDisc): ConnectFourCell[] {
  const row = connectFourDropRow(board, col);
  if (row === null) throw new Error('Column is full');
  const next = [...board];
  next[connectFourIndex(col, row)] = disc;
  return next;
}

const DIRECTIONS: Array<[number, number]> = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
];

export function connectFourWinner(board: ConnectFourCell[]): ConnectFourDisc | null {
  for (let row = 0; row < CONNECT_FOUR_ROWS; row++) {
    for (let col = 0; col < CONNECT_FOUR_COLS; col++) {
      const disc = board[connectFourIndex(col, row)];
      if (!disc) continue;
      for (const [dc, dr] of DIRECTIONS) {
        let count = 1;
        for (let step = 1; step < 4; step++) {
          const nc = col + dc * step;
          const nr = row + dr * step;
          if (nc < 0 || nc >= CONNECT_FOUR_COLS || nr < 0 || nr >= CONNECT_FOUR_ROWS) break;
          if (board[connectFourIndex(nc, nr)] !== disc) break;
          count += 1;
        }
        if (count >= 4) return disc;
      }
    }
  }
  return null;
}

export function connectFourDraw(board: ConnectFourCell[]): boolean {
  return !connectFourWinner(board) && connectFourOpenColumns(board).length === 0;
}

function findWinningColumn(board: ConnectFourCell[], disc: ConnectFourDisc): number | null {
  for (const col of connectFourOpenColumns(board)) {
    const next = applyConnectFourDrop(board, col, disc);
    if (connectFourWinner(next) === disc) return col;
  }
  return null;
}

export function chooseConnectFourMove(
  board: ConnectFourCell[],
  disc: ConnectFourDisc,
  rng: { pick<T>(items: T[]): T },
): number {
  const win = findWinningColumn(board, disc);
  if (win !== null) return win;
  const opponent: ConnectFourDisc = disc === 'R' ? 'Y' : 'R';
  const block = findWinningColumn(board, opponent);
  if (block !== null) return block;
  const open = connectFourOpenColumns(board);
  const preferred = [2, 1, 3, 0, 4].filter((col) => open.includes(col));
  return preferred[0] ?? rng.pick(open);
}

export function randomOpenColumn(board: ConnectFourCell[], rng: { pick<T>(items: T[]): T }): number {
  return rng.pick(connectFourOpenColumns(board));
}
