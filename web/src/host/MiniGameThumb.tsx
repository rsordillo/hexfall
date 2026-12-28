import type { ReactNode } from 'react';
import type { MiniGameKind } from '@shared/types';

const GOLD = '#ffc107';
const CYAN = '#3de0ff';
const PINK = '#ff4fa3';
const CREAM = '#fff6d8';
const INK = '#111111';
const NIGHT = '#0b1020';

function Frame({ children, label }: { children: ReactNode; label: string }) {
  return (
    <svg viewBox="0 0 160 96" className="host-game-thumb" role="img" aria-label={label}>
      <rect x="1.5" y="1.5" width="157" height="93" rx="14" fill={NIGHT} stroke={GOLD} strokeWidth="3" />
      {children}
    </svg>
  );
}

function Hex({ cx, cy, r, fill, stroke = GOLD }: { cx: number; cy: number; r: number; fill: string; stroke?: string }) {
  const points = Array.from({ length: 6 }, (_, i) => {
    const angle = (Math.PI / 180) * (60 * i - 30);
    return `${cx + r * Math.cos(angle)},${cy + r * Math.sin(angle)}`;
  }).join(' ');
  return <polygon points={points} fill={fill} stroke={stroke} strokeWidth="2" />;
}

export default function MiniGameThumb({ kind }: { kind: MiniGameKind }) {
  if (kind === 'tic_tac_toe') {
    return (
      <Frame label="Tic-Tac-Toe board">
        <rect x="46" y="14" width="68" height="68" rx="8" fill="#151c33" stroke={CREAM} strokeWidth="2" />
        <path d="M68 18v60M92 18v60M50 36h60M50 60h60" stroke={GOLD} strokeWidth="2.4" />
        <path d="M54 22l10 10M64 22L54 32" stroke={CYAN} strokeWidth="3" strokeLinecap="round" />
        <circle cx="80" cy="48" r="7" fill="none" stroke={PINK} strokeWidth="3" />
        <path d="M98 66l10 10M108 66L98 76" stroke={CYAN} strokeWidth="3" strokeLinecap="round" />
      </Frame>
    );
  }
  if (kind === 'connect_four') {
    return (
      <Frame label="Connect Four rack">
        <rect x="38" y="16" width="84" height="64" rx="10" fill="#182445" stroke={CYAN} strokeWidth="2.5" />
        {[0, 1, 2, 3].map((col) =>
          [0, 1, 2].map((row) => (
            <circle
              key={`${col}-${row}`}
              cx={54 + col * 18}
              cy={32 + row * 18}
              r="6.5"
              fill={row === 2 && col < 3 ? GOLD : row === 2 && col === 3 ? PINK : '#0b1020'}
              stroke={CREAM}
              strokeWidth="1.4"
            />
          )),
        )}
      </Frame>
    );
  }
  if (kind === 'guess_nearest') {
    return (
      <Frame label="Guess the Nearest scale">
        <rect x="24" y="42" width="112" height="12" rx="6" fill="#243056" stroke={CREAM} strokeWidth="1.5" />
        <rect x="70" y="42" width="28" height="12" rx="6" fill={GOLD} />
        <circle cx="84" cy="48" r="8" fill={PINK} stroke={CREAM} strokeWidth="2" />
        <text x="80" y="30" textAnchor="middle" fill={CYAN} fontSize="16" fontWeight="700">?</text>
      </Frame>
    );
  }
  if (kind === 'card_higher_lower') {
    return (
      <Frame label="Higher or Lower cards">
        <rect x="38" y="18" width="40" height="58" rx="6" fill={CREAM} stroke={INK} strokeWidth="2" transform="rotate(-12 58 47)" />
        <rect x="82" y="18" width="40" height="58" rx="6" fill={GOLD} stroke={INK} strokeWidth="2" transform="rotate(10 102 47)" />
        <text x="56" y="54" textAnchor="middle" fill={INK} fontSize="18" fontWeight="800">7</text>
        <text x="104" y="54" textAnchor="middle" fill={INK} fontSize="18" fontWeight="800">A</text>
      </Frame>
    );
  }
  if (kind === 'split_or_steal') {
    return (
      <Frame label="Split or Steal bags">
        <rect x="28" y="28" width="46" height="42" rx="10" fill="#1d3b2a" stroke={CYAN} strokeWidth="2" />
        <rect x="86" y="28" width="46" height="42" rx="10" fill="#3b1d2a" stroke={PINK} strokeWidth="2" />
        <text x="51" y="54" textAnchor="middle" fill={CREAM} fontSize="11" fontWeight="800">SPLIT</text>
        <text x="109" y="54" textAnchor="middle" fill={GOLD} fontSize="11" fontWeight="800">STEAL</text>
      </Frame>
    );
  }
  if (kind === 'rps') {
    return (
      <Frame label="Rock Paper Scissors">
        <circle cx="46" cy="50" r="16" fill="#2a334d" stroke={CREAM} strokeWidth="2" />
        <rect x="68" y="32" width="24" height="34" rx="4" fill={CREAM} stroke={INK} strokeWidth="2" />
        <path d="M118 34l14 28h-28z" fill={GOLD} stroke={INK} strokeWidth="2" />
      </Frame>
    );
  }
  if (kind === 'memory') {
    return (
      <Frame label="Memory Flash tiles">
        {[0, 1, 2].map((i) => (
          <rect
            key={i}
            x={28 + i * 38}
            y="26"
            width="30"
            height="44"
            rx="8"
            fill={i === 1 ? GOLD : '#1b2544'}
            stroke={i === 1 ? CREAM : CYAN}
            strokeWidth="2"
          />
        ))}
      </Frame>
    );
  }
  if (kind === 'precision') {
    return (
      <Frame label="Precision Stop slider">
        <rect x="22" y="42" width="116" height="14" rx="7" fill="#243056" stroke={CREAM} strokeWidth="1.6" />
        <rect x="68" y="42" width="28" height="14" rx="6" fill={GOLD} />
        <rect x="80" y="34" width="5" height="30" rx="2" fill={PINK} />
      </Frame>
    );
  }
  if (kind === 'blind') {
    return (
      <Frame label="Blind Clock dial">
        <circle cx="80" cy="50" r="26" fill="#151c33" stroke={GOLD} strokeWidth="3" />
        <circle cx="80" cy="50" r="3" fill={CREAM} />
        <path d="M80 50V32" stroke={CYAN} strokeWidth="3" strokeLinecap="round" />
        <path d="M80 50l14 8" stroke={PINK} strokeWidth="3" strokeLinecap="round" />
        <path d="M62 28c8-10 28-10 36 0" fill="none" stroke={CREAM} strokeWidth="2" />
      </Frame>
    );
  }
  if (kind === 'reaction') {
    return (
      <Frame label="Reaction lights">
        <rect x="24" y="28" width="50" height="40" rx="10" fill="#7f1d1d" stroke={PINK} strokeWidth="2" />
        <rect x="86" y="28" width="50" height="40" rx="10" fill="#14532d" stroke="#3ddc64" strokeWidth="2" />
        <text x="49" y="53" textAnchor="middle" fill={CREAM} fontSize="11" fontWeight="800">WAIT</text>
        <text x="111" y="53" textAnchor="middle" fill={GOLD} fontSize="12" fontWeight="800">GO</text>
      </Frame>
    );
  }
  if (kind === 'hot_potato') {
    return (
      <Frame label="Hot Potato bomb">
        <ellipse cx="80" cy="56" rx="24" ry="20" fill="#3b2412" stroke={GOLD} strokeWidth="2.5" />
        <path d="M80 36c4-10 16-14 22-8" fill="none" stroke={PINK} strokeWidth="3" strokeLinecap="round" />
        <circle cx="104" cy="26" r="5" fill={GOLD} />
        <circle cx="72" cy="52" r="3" fill={CREAM} />
        <circle cx="88" cy="52" r="3" fill={CREAM} />
      </Frame>
    );
  }
  if (kind === 'hex_tap') {
    return (
      <Frame label="Hex Tap tiles">
        <Hex cx={58} cy={50} r={20} fill={GOLD} stroke="#a16207" />
        <Hex cx={102} cy={50} r={20} fill="#f87171" stroke="#6b0f0f" />
        <text x="58" y="55" textAnchor="middle" fill={INK} fontSize="14" fontWeight="800">+1</text>
        <text x="102" y="55" textAnchor="middle" fill={INK} fontSize="14" fontWeight="800">-1</text>
      </Frame>
    );
  }
  if (kind === 'quick_draw') {
    return (
      <Frame label="Quick Draw flash">
        <rect x="28" y="30" width="46" height="36" rx="10" fill="#7f1d1d" />
        <rect x="86" y="30" width="46" height="36" rx="10" fill="#14532d" />
        <text x="51" y="53" textAnchor="middle" fill={CREAM} fontSize="11" fontWeight="800">WAIT</text>
        <text x="109" y="53" textAnchor="middle" fill={GOLD} fontSize="12" fontWeight="800">TAP</text>
      </Frame>
    );
  }
  if (kind === 'speed_tap') {
    return (
      <Frame label="Speed Tap button">
        <rect x="40" y="28" width="80" height="40" rx="14" fill={GOLD} stroke={INK} strokeWidth="3" />
        <text x="80" y="54" textAnchor="middle" fill={INK} fontSize="16" fontWeight="800">TAP!</text>
      </Frame>
    );
  }
  if (kind === 'trivia') {
    return (
      <Frame label="Trivia card">
        <rect x="40" y="18" width="80" height="60" rx="10" fill={CREAM} stroke={INK} strokeWidth="2" />
        <text x="80" y="56" textAnchor="middle" fill={INK} fontSize="32" fontWeight="800">?</text>
      </Frame>
    );
  }
  if (kind === 'cut_the_wire') {
    return (
      <Frame label="Cut the Wire bomb">
        <circle cx="62" cy="54" r="20" fill="#1b2544" stroke={GOLD} strokeWidth="2.5" />
        <path d="M62 34c3-8 12-12 18-8" fill="none" stroke={PINK} strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="82" cy="24" r="4" fill={GOLD} />
        <path d="M82 40c18-10 28-4 40 2" fill="none" stroke="#f87171" strokeWidth="3" strokeLinecap="round" />
        <path d="M82 50c20-2 30 4 42 8" fill="none" stroke={CYAN} strokeWidth="3" strokeLinecap="round" />
        <path d="M80 60c18 6 30 4 42 0" fill="none" stroke="#3ddc64" strokeWidth="3" strokeLinecap="round" />
        <path d="M78 70c16 10 28 8 40 2" fill="none" stroke={GOLD} strokeWidth="3" strokeLinecap="round" />
      </Frame>
    );
  }
  if (kind === 'hex_snipe') {
    return (
      <Frame label="Hex Snipe grid">
        <Hex cx={80} cy={48} r={14} fill="#1b2544" />
        <Hex cx={56} cy={48} r={14} fill="#1b2544" />
        <Hex cx={104} cy={48} r={14} fill="#1b2544" />
        <Hex cx={68} cy={28} r={14} fill={GOLD} stroke="#a16207" />
        <Hex cx={92} cy={28} r={14} fill="#1b2544" />
        <Hex cx={68} cy={68} r={14} fill="#1b2544" />
        <Hex cx={92} cy={68} r={14} fill={PINK} stroke="#9d174d" />
        <circle cx="80" cy="48" r="7" fill="none" stroke={CYAN} strokeWidth="2" />
        <path d="M80 38v20M70 48h20" stroke={CYAN} strokeWidth="1.6" />
      </Frame>
    );
  }
  if (kind === 'pointless') {
    return (
      <Frame label="Pointless burndown bar">
        <rect x="68" y="14" width="24" height="68" rx="10" fill="#1b2544" stroke={GOLD} strokeWidth="2" />
        <rect x="72" y="46" width="16" height="32" rx="6" fill={PINK} />
        <text x="104" y="28" fill={CREAM} fontSize="11" fontWeight="800">100</text>
        <text x="104" y="78" fill={GOLD} fontSize="11" fontWeight="800">0</text>
        <path d="M48 22v52" stroke={CYAN} strokeWidth="2" />
        <path d="M44 22h8M44 48h8M44 74h8" stroke={CYAN} strokeWidth="2" />
      </Frame>
    );
  }
  if (kind === 'wordle') {
    return (
      <Frame label="4-Letter Wordle tiles">
        {[
          { x: 28, fill: '#16a34a', letter: 'W' },
          { x: 56, fill: GOLD, letter: 'O' },
          { x: 84, fill: '#3f3f46', letter: 'R' },
          { x: 112, fill: '#16a34a', letter: 'D' },
        ].map((tile) => (
          <g key={tile.letter}>
            <rect x={tile.x} y="28" width="24" height="40" rx="5" fill={tile.fill} stroke={CREAM} strokeWidth="1.5" />
            <text x={tile.x + 12} y="54" textAnchor="middle" fill={tile.fill === GOLD ? INK : CREAM} fontSize="14" fontWeight="800">{tile.letter}</text>
          </g>
        ))}
      </Frame>
    );
  }
  return (
    <Frame label="Mini-game">
      <Hex cx={80} cy={48} r={22} fill="#1b2544" />
    </Frame>
  );
}
