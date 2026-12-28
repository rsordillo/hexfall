import { HEX_SNIPE_CELLS, hexSnipePixel, hexSnipePoints } from '@shared/hexSnipe';

export default function HexSnipeBoard({
  selected = [],
  tokens = [],
  shots = [],
  revealed = false,
  interactive = false,
  onToggle,
  label,
}: {
  selected?: number[];
  tokens?: number[];
  shots?: number[];
  revealed?: boolean;
  interactive?: boolean;
  onToggle?: (index: number) => void;
  label: string;
}) {
  const size = 28;
  const centers = HEX_SNIPE_CELLS.map((cell) => ({ ...cell, ...hexSnipePixel(cell.q, cell.r, size) }));
  const xs = centers.map((cell) => cell.x);
  const ys = centers.map((cell) => cell.y);
  const pad = size + 8;
  const minX = Math.min(...xs) - pad;
  const minY = Math.min(...ys) - pad;
  const width = Math.max(...xs) - Math.min(...xs) + pad * 2;
  const height = Math.max(...ys) - Math.min(...ys) + pad * 2;

  return (
    <svg
      className="hex-snipe-board"
      viewBox={`${minX} ${minY} ${width} ${height}`}
      role={interactive ? 'group' : 'img'}
      aria-label={label}
    >
      {centers.map((cell) => {
        const picked = selected.includes(cell.index);
        const token = tokens.includes(cell.index);
        const shot = shots.includes(cell.index);
        const hit = revealed && token && shot;
        const miss = revealed && shot && !token;
        const fill = hit ? '#ff8a8a' : miss ? '#d5d9e4' : picked || token ? '#ffc107' : '#efe6c8';
        const ink = hit ? '#6b0f0f' : '#111111';
        const cellLabel = hit ? `Hex ${cell.index + 1}, hit` : miss ? `Hex ${cell.index + 1}, miss` : `Hex ${cell.index + 1}${picked ? ', selected' : ''}`;
        return (
          <g key={cell.index}>
            <polygon
              points={hexSnipePoints(cell.x, cell.y, size - 2)}
              fill={fill}
              stroke="#111111"
              strokeWidth="2.4"
              className={interactive ? 'hex-snipe-cell is-live' : 'hex-snipe-cell'}
              role={interactive ? 'button' : undefined}
              tabIndex={interactive ? 0 : undefined}
              aria-pressed={interactive ? picked : undefined}
              aria-label={interactive ? cellLabel : undefined}
              onClick={() => interactive && onToggle?.(cell.index)}
              onKeyDown={(event) => {
                if (!interactive) return;
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  onToggle?.(cell.index);
                }
              }}
            />
            <text
              x={cell.x}
              y={cell.y + 5}
              textAnchor="middle"
              fontSize="13"
              fontWeight="800"
              fill={ink}
              pointerEvents="none"
            >
              {hit ? 'HIT' : miss ? 'MISS' : revealed && token ? '●' : picked ? '●' : ''}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
