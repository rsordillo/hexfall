import type { ReactNode } from 'react';
import { CRAFT_COSTS } from '@shared/gameRules';
import type { MiniGameKind, Phase, PlayerPrompt, PublicHex, SplitOrStealChoice } from '@shared/types';
import { FoodIcon, HeartIcon, IronIcon, ShieldIcon, StarIcon, TrapIcon, WoodIcon } from './Icons';

const FONT = 'Plus Jakarta Sans, sans-serif';

function hexPoints(cx: number, cy: number, size: number) {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i);
    pts.push(`${cx + size * Math.cos(angle)},${cy + size * Math.sin(angle)}`);
  }
  return pts.join(' ');
}

function axialToPixel(q: number, r: number, size: number) {
  return {
    x: size * (1.5 * q),
    y: size * ((Math.sqrt(3) / 2) * q + Math.sqrt(3) * r),
  };
}

export function PhoneIcon({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <rect x="7" y="2.5" width="10" height="19" rx="2.2" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="12" cy="18.4" r="0.9" fill="currentColor" />
    </svg>
  );
}

export function TvIcon({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <rect x="3" y="5" width="18" height="12.5" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M8 20h8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M12 17.5V20" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function UpArrowIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <path d="M12 19V6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M6.5 11.2 12 5.6l5.5 5.6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function EyeIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <path d="M2.8 12s3.4-6.2 9.2-6.2S21.2 12 21.2 12 17.8 18.2 12 18.2 2.8 12 2.8 12Z" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <circle cx="12" cy="12" r="2.4" fill="currentColor" />
    </svg>
  );
}

function HiddenEyeIcon({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <path d="M2.8 12s3.4-6.2 9.2-6.2S21.2 12 21.2 12 17.8 18.2 12 18.2 2.8 12 2.8 12Z" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <circle cx="12" cy="12" r="2.4" fill="currentColor" />
      <path d="M4 19 20 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function PoisonDrop({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <path d="M12 3.2c0 0-6.4 7.2-6.4 11.1A6.4 6.4 0 0 0 12 20.8a6.4 6.4 0 0 0 6.4-6.5C18.4 10.4 12 3.2 12 3.2Z" fill="#7c3aed" />
      <circle cx="10.2" cy="13.4" r="1.3" fill="#ede9fe" />
    </svg>
  );
}

function FootprintIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <ellipse cx="9" cy="14.5" rx="3.1" ry="4.4" fill="currentColor" />
      <ellipse cx="15.4" cy="9.2" rx="2.5" ry="3.6" fill="currentColor" />
    </svg>
  );
}

function FingerIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <path d="M10 11V5.6a1.6 1.6 0 0 1 3.2 0V11" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M13.2 11.2V8.4a1.5 1.5 0 0 1 3 0V14" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M16.2 12.2v-1.4a1.4 1.4 0 0 1 2.8 0V16c0 3-2.2 5-5.2 5H11c-2.4 0-4.2-1.5-4.8-3.6L5 14.2a1.5 1.5 0 0 1 2.7-1.3L10 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function MiniAvatar({ x, y, fill = '#f4f4f5', ink = '#18181b' }: { x: number; y: number; fill?: string; ink?: string }) {
  return (
    <g transform={`translate(${x}, ${y})`}>
      <circle r="9" fill={fill} stroke={ink} strokeWidth="1.5" />
      <circle cy="-2.2" r="2.4" fill={ink} />
      <path d="M-4.4 5.4c.6-2.4 2.2-3.4 4.4-3.4s3.8 1 4.4 3.4" fill={ink} />
    </g>
  );
}

function HeartPair({
  left,
  right,
  x,
  y,
}: {
  left: boolean;
  right: boolean;
  x: number;
  y: number;
}) {
  return (
    <g transform={`translate(${x}, ${y})`}>
      <g transform="translate(-11, 0)">
        <path
          d="M0 6.4S-5.2 3.2-5.2-.2C-5.2-2-3.9-3.2-2.3-3.2c.9 0 1.7.4 2.3 1.1.6-.7 1.4-1.1 2.3-1.1 1.6 0 2.9 1.2 2.9 3C2.9 3.2 0 6.4 0 6.4Z"
          fill={left ? '#e11d48' : 'none'}
          stroke={left ? '#e11d48' : '#a1a1aa'}
          strokeWidth="1.3"
        />
      </g>
      <g transform="translate(11, 0)">
        <path
          d="M0 6.4S-5.2 3.2-5.2-.2C-5.2-2-3.9-3.2-2.3-3.2c.9 0 1.7.4 2.3 1.1.6-.7 1.4-1.1 2.3-1.1 1.6 0 2.9 1.2 2.9 3C2.9 3.2 0 6.4 0 6.4Z"
          fill={right ? '#e11d48' : 'none'}
          stroke={right ? '#e11d48' : '#a1a1aa'}
          strokeWidth="1.3"
        />
      </g>
    </g>
  );
}

type HexLook = {
  fill: string;
  stroke: string;
  strokeWidth?: number;
  ink?: string;
  you?: boolean;
  picked?: boolean;
  pulse?: boolean;
  crack?: boolean;
  mystery?: boolean;
  glyph?: 'wood' | 'food' | 'iron' | 'star' | 'none';
};

export function MiniHex({
  look,
  size = 18,
  title,
  glyphSize,
}: {
  look: HexLook;
  size?: number;
  title?: string;
  glyphSize?: number;
}) {
  const pad = look.you ? 5 : 3;
  const box = (size + pad) * 2;
  const cx = box / 2;
  const cy = box / 2;
  const icon = glyphSize ?? 14;
  const Glyph =
    look.glyph === 'wood' ? WoodIcon
      : look.glyph === 'food' ? FoodIcon
        : look.glyph === 'iron' ? IronIcon
          : look.glyph === 'star' ? StarIcon
            : null;
  return (
    <svg width={box} height={box} viewBox={`0 0 ${box} ${box}`} aria-hidden={title ? undefined : true} role={title ? 'img' : undefined} aria-label={title}>
      <polygon
        className={look.pulse ? 'hex-face' : undefined}
        points={hexPoints(cx, cy, size - 1)}
        fill={look.fill}
        stroke={look.stroke}
        strokeWidth={look.strokeWidth ?? 1.6}
        strokeLinejoin="round"
      />
      {look.you && (
        <polygon
          className="hex-you-ring"
          points={hexPoints(cx, cy, size + 1.4)}
          fill="none"
          stroke="#16A34A"
          strokeWidth="2.4"
        />
      )}
      {Glyph && (
        <g transform={`translate(${cx - icon / 2}, ${cy - icon / 2 - 1})`} color={look.ink ?? '#3f3f46'}>
          <Glyph size={icon} />
        </g>
      )}
      {look.crack && (
        <g transform={`translate(${cx + size * 0.42}, ${cy - size * 0.42}) scale(${Math.max(1, size / 18)})`}>
          <circle r="5.2" fill="#FEF2F2" stroke="#DC2626" strokeWidth="1.1" />
          <path d="M-1.8 -2.2 0.2 -0.2 -1.1 0.5 1.7 2.4" fill="none" stroke="#DC2626" strokeWidth="1.2" strokeLinecap="round" />
        </g>
      )}
      {look.mystery && (
        <g transform={`translate(${cx - size * 0.42}, ${cy - size * 0.42}) scale(${Math.max(1, size / 18)})`}>
          <circle r="5" fill="#F5F3FF" stroke="#7C3AED" strokeWidth="1.1" />
          <text textAnchor="middle" y="2.6" fontSize="7" fontWeight="800" fill="#6D28D9" fontFamily={FONT}>?</text>
        </g>
      )}
      {look.picked && (
        <g transform={`translate(${cx + size * 0.42}, ${cy - size * 0.42}) scale(${Math.max(1, size / 18)})`}>
          <circle r="5.2" fill="#18181B" />
          <path d="M-2.1 0.1 -0.6 1.6 2.2 -1.6" fill="none" stroke="#FFFFFF" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
    </svg>
  );
}

const TILE_LOOK: Record<string, HexLook> = {
  wood: { fill: '#BBF7D0', stroke: '#E4E4E7', ink: '#166534', glyph: 'wood' },
  food: { fill: '#FEF08A', stroke: '#E4E4E7', ink: '#713F12', glyph: 'food' },
  iron: { fill: '#BFDBFE', stroke: '#E4E4E7', ink: '#1E40AF', glyph: 'iron' },
};

export function HexStateLegend({ compact = false, showMoveStates = false }: { compact?: boolean; showMoveStates?: boolean }) {
  const items: { label: string; look: HexLook; wrapClass?: string }[] = [
    { label: 'Wood', look: TILE_LOOK.wood! },
    { label: 'Food', look: TILE_LOOK.food! },
    { label: 'Iron', look: TILE_LOOK.iron! },
    { label: 'Out', look: { fill: '#F4F4F5', stroke: '#E4E4E7', ink: '#A1A1AA' } },
    { label: 'Mystery', look: { fill: '#FEF08A', stroke: '#E4E4E7', mystery: true } },
    { label: 'Falls this round', look: { fill: '#F4F4F5', stroke: '#DC2626', strokeWidth: 2.4, crack: true }, wrapClass: 'hex-cracking' },
  ];
  if (showMoveStates) {
    items.push(
      { label: 'Can move', look: { fill: '#BBF7D0', stroke: '#3F3F46', strokeWidth: 2, pulse: true }, wrapClass: 'hex-legal' },
      { label: 'You', look: { fill: '#BBF7D0', stroke: '#E4E4E7', you: true } },
      { label: 'Picked', look: { fill: '#BBF7D0', stroke: '#18181B', strokeWidth: 2.4, picked: true } },
    );
  }
  return (
    <div className={`flex flex-wrap items-center ${compact ? 'justify-center gap-1' : 'gap-1.5'}`} aria-label="Tile colours">
      {items.map(({ label, look, wrapClass }) => (
        <span
          key={label}
          className={`inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-white ${compact ? 'px-1.5 py-0.5' : 'px-2 py-1'} ${wrapClass ?? ''}`}
        >
          <MiniHex look={look} size={compact ? 10 : 13} />
          <span className="text-meta" style={{ textTransform: 'none', letterSpacing: 0, color: '#3f3f46', fontSize: compact ? 10 : undefined }}>{label}</span>
        </span>
      ))}
    </div>
  );
}

export function minigameNeedsInput(
  prompt: PlayerPrompt,
  submittedMiniGame: boolean,
  serverNow: number,
): boolean {
  const game = prompt.miniGame;
  if (!game) return false;
  if (serverNow < game.playStartsAt) return serverNow < game.readyEndsAt;
  if (game.splitOrSteal) return !game.splitOrSteal.youChose && !game.splitOrSteal.revealed;
  if (game.rps) return !game.rps.youThrow && !game.rps.revealed && !game.rps.winnerId && !game.rps.draw;
  if (game.ticTacToe) return game.ticTacToe.yourTurn && !game.ticTacToe.winner && !game.ticTacToe.draw;
  if (game.connectFour) return game.connectFour.yourTurn && !game.connectFour.winnerId && !game.connectFour.draw;
  if (game.cardHigherLower) return game.cardHigherLower.yourTurn && !game.cardHigherLower.loserId;
  if (game.hotPotato) return game.hotPotato.youHold && !game.hotPotato.exploding;
  if (game.hexTap) return !game.hexTap.locked;
  if (game.speedTap) return !game.speedTap.locked;
  if (game.quickDraw) return !game.quickDraw.locked && game.quickDraw.phase !== 'done';
  if (game.locked || submittedMiniGame) return false;
  return true;
}

export function phoneNeedsAction({
  prompt,
  submittedMystery,
  submittedPoison,
  submittedMiniGame,
  ready,
  alive,
  serverNow,
}: {
  prompt: PlayerPrompt;
  submittedMystery: boolean;
  submittedPoison: boolean;
  submittedMiniGame: boolean;
  ready: boolean;
  alive: boolean;
  serverNow: number;
}): boolean {
  if (!alive || prompt.type === 'spectate' || prompt.type === 'summary' || prompt.type === 'wait') return false;
  if (prompt.type === 'lobby' || prompt.type === 'ready' || prompt.type === 'role') return !ready;
  if (prompt.type === 'move') return true;
  if (prompt.type === 'mystery') return !submittedMystery;
  if (prompt.type === 'poison') return !submittedPoison;
  if (prompt.type === 'duel_request') return prompt.message !== 'Waiting for a duel answer';
  if (prompt.type === 'duel_challenge') return true;
  if (prompt.type === 'minigame') return minigameNeedsInput(prompt, submittedMiniGame, serverNow);
  if (prompt.type === 'encounter') return false;
  return false;
}

export function hostWatchPhase(phase: Phase, cinematic: boolean): boolean {
  return cinematic || phase === 'ROUND_SUMMARY_AND_COLLAPSE' || phase === 'GAME_OVER';
}

export function PhoneAttentionBanner({ lookAtTv }: { lookAtTv: boolean }) {
  return (
    <div
      className="phone-attention sticky top-0 z-10 mb-2 flex items-center justify-center gap-2 rounded-2xl px-3 py-2"
      style={{
        background: lookAtTv ? '#18181b' : '#166534',
        color: '#ffffff',
      }}
      role="status"
    >
      {lookAtTv ? (
        <>
          <TvIcon size={22} />
          <UpArrowIcon size={18} />
          <span className="text-body font-bold tracking-wide">LOOK AT TV</span>
        </>
      ) : (
        <>
          <PhoneIcon size={22} />
          <span className="text-body font-bold tracking-wide">YOUR MOVE</span>
        </>
      )}
    </div>
  );
}

export function HostAttentionBadge({ watchHere }: { watchHere: boolean }) {
  return (
    <div
      className="host-attention-badge inline-flex items-center gap-2 rounded-2xl px-3 py-2"
      style={{
        background: watchHere ? '#18181b' : '#166534',
        color: '#ffffff',
      }}
      role="status"
    >
      {watchHere ? <TvIcon size={22} /> : <PhoneIcon size={22} />}
      <span className="text-heading" style={{ color: '#ffffff', fontSize: 18 }}>{watchHere ? 'WATCH HERE' : 'PHONES NOW'}</span>
    </div>
  );
}

export function RolePoisonDiagram({ role }: { role: 'MURDERER' | 'SURVIVOR' | null }) {
  const survivor = role !== 'MURDERER';
  return (
    <div className="overflow-x-hidden rounded-2xl bg-zinc-50 px-2 py-2" aria-label={survivor ? 'Survivor poison warning' : 'Murderer poison diagram'}>
      <svg viewBox="0 0 320 92" className="h-auto w-full" role="img" aria-label="Two players share a hex. Poison lands next round as minus one heart.">
        <polygon points={hexPoints(46, 46, 28)} fill="#BBF7D0" stroke="#16A34A" strokeWidth="2.4" />
        <MiniAvatar x={38} y={50} fill="#fecaca" ink="#991b1b" />
        <MiniAvatar x={54} y={50} fill="#dbeafe" ink="#1e3a8a" />
        <g transform="translate(92, 46)">
          <PoisonDrop size={22} />
        </g>
        <path d="M118 46h28" stroke="#18181b" strokeWidth="2" markerEnd="url(#poison-arrow)" />
        <defs>
          <marker id="poison-arrow" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
            <path d="M0 0 8 4 0 8Z" fill="#18181b" />
          </marker>
        </defs>
        <rect x="152" y="22" width="156" height="48" rx="12" fill="#fff" stroke="#e4e4e7" />
        <text x="230" y="42" textAnchor="middle" fontSize="11" fontWeight="700" fill="#18181b" fontFamily={FONT}>Next round</text>
        <g transform="translate(198, 54)">
          <path d="M0 8S-7 4-7-.4C-7-2.6-5.3-4.2-3.2-4.2c1.2 0 2.2.6 3.2 1.6 1-1 2-1.6 3.2-1.6 2.1 0 3.8 1.6 3.8 3.8C7 4 0 8 0 8Z" fill="#e11d48" />
        </g>
        <text x="214" y="62" fontSize="13" fontWeight="800" fill="#991b1b" fontFamily={FONT}>-1 heart</text>
      </svg>
      {survivor && (
        <p className="mt-1 flex items-center justify-center gap-1.5 text-meta" style={{ textTransform: 'none', letterSpacing: 0, color: '#3f3f46' }}>
          <EyeIcon size={16} />
          Watch Clues
        </p>
      )}
    </div>
  );
}

export function PoisonStakeStrip() {
  return (
    <div className="mb-3 flex items-center justify-center gap-2 rounded-2xl bg-violet-50 px-2 py-2" aria-label="Poison lands next round for minus one heart">
      <PoisonDrop size={22} />
      <span className="text-heading" aria-hidden>→</span>
      <span className="inline-flex items-center gap-1 text-body font-bold" style={{ color: '#991b1b' }}>
        Next round <HeartIcon filled size={16} /> -1
      </span>
    </div>
  );
}

export function AccuseStakeStrip() {
  return (
    <div className="grid grid-cols-2 gap-2" aria-label="Accusation outcomes">
      <div className="rounded-2xl px-2 py-2 text-center" style={{ background: '#bbf7d0', color: '#166534' }}>
        <p className="text-meta" style={{ color: '#166534' }}>Right</p>
        <p className="text-body font-bold">they -1, you +1</p>
      </div>
      <div className="rounded-2xl px-2 py-2 text-center" style={{ background: '#fecaca', color: '#991b1b' }}>
        <p className="text-meta" style={{ color: '#991b1b' }}>Wrong</p>
        <p className="text-body font-bold">you -1</p>
        <p className="text-meta" style={{ textTransform: 'none', letterSpacing: 0, color: '#991b1b' }}>once, bypasses shield</p>
      </div>
    </div>
  );
}

const SPLIT_CELLS: {
  you: SplitOrStealChoice;
  them: SplitOrStealChoice;
  youHeart: boolean;
  themHeart: boolean;
}[] = [
  { you: 'split', them: 'split', youHeart: true, themHeart: true },
  { you: 'split', them: 'steal', youHeart: false, themHeart: true },
  { you: 'steal', them: 'split', youHeart: true, themHeart: false },
  { you: 'steal', them: 'steal', youHeart: false, themHeart: false },
];

export function SplitOrStealGrid({
  youChoice = null,
  themChoice = null,
  rowLabel = 'You',
  colLabel = 'Them',
}: {
  youChoice?: SplitOrStealChoice | null;
  themChoice?: SplitOrStealChoice | null;
  rowLabel?: string;
  colLabel?: string;
}) {
  const highlight = youChoice && themChoice ? `${youChoice}-${themChoice}` : null;
  const payoff = [
    `${rowLabel} Split and ${colLabel} Split: both hearts stay.`,
    `${rowLabel} Split and ${colLabel} Steal: ${rowLabel} loses 1 heart, ${colLabel} keeps theirs.`,
    `${rowLabel} Steal and ${colLabel} Split: ${rowLabel} keeps their heart, ${colLabel} loses 1 heart.`,
    `${rowLabel} Steal and ${colLabel} Steal: both lose 1 heart.`,
  ].join(' ');
  const result = highlight
    ? ` Result: ${rowLabel} ${youChoice}, ${colLabel} ${themChoice}.`
    : '';
  const description = `${payoff}${result}`;
  return (
    <div className="overflow-x-hidden" aria-label="Split or Steal payoff grid">
      <p className="sr-only">{description}</p>
      <svg viewBox="0 0 280 196" className="mx-auto h-auto w-full max-w-[280px]" role="img" aria-label={description}>
        <text x="168" y="16" textAnchor="middle" fontSize="11" fontWeight="700" fill="#71717a" fontFamily={FONT}>{colLabel}</text>
        <text x="132" y="34" textAnchor="middle" fontSize="11" fontWeight="700" fill="#166534" fontFamily={FONT}>Split</text>
        <text x="214" y="34" textAnchor="middle" fontSize="11" fontWeight="700" fill="#991b1b" fontFamily={FONT}>Steal</text>
        <text x="18" y="118" textAnchor="middle" fontSize="11" fontWeight="700" fill="#71717a" fontFamily={FONT} transform="rotate(-90 18 118)">{rowLabel}</text>
        <text x="48" y="86" textAnchor="middle" fontSize="11" fontWeight="700" fill="#166534" fontFamily={FONT}>Split</text>
        <text x="48" y="154" textAnchor="middle" fontSize="11" fontWeight="700" fill="#991b1b" fontFamily={FONT}>Steal</text>
        {SPLIT_CELLS.map((cell, index) => {
          const col = index % 2;
          const row = Math.floor(index / 2);
          const x = 78 + col * 82;
          const y = 44 + row * 70;
          const active = highlight === `${cell.you}-${cell.them}`;
          return (
            <g key={`${cell.you}-${cell.them}`}>
              <rect
                x={x}
                y={y}
                width="74"
                height="62"
                rx="12"
                fill={active ? '#fef08a' : '#ffffff'}
                stroke={active ? '#18181b' : '#e4e4e7'}
                strokeWidth={active ? 2.6 : 1.4}
              />
              <HeartPair left={cell.youHeart} right={cell.themHeart} x={x + 37} y={y + 28} />
              <text x={x + 22} y={y + 52} textAnchor="middle" fontSize="9" fontWeight="700" fill="#3f3f46" fontFamily={FONT}>You</text>
              <text x={x + 52} y={y + 52} textAnchor="middle" fontSize="9" fontWeight="700" fill="#3f3f46" fontFamily={FONT}>Them</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function DiagramFrame({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div className="overflow-x-hidden rounded-2xl bg-zinc-50 px-2 py-2" aria-label={label}>
      {children}
    </div>
  );
}

export function MinigameDiagram({ kind }: { kind: MiniGameKind }) {
  if (kind === 'hex_tap') {
    return (
      <DiagramFrame label="Hex Tap diagram">
        <svg viewBox="0 0 240 78" className="mx-auto h-auto w-full max-w-[240px]" role="img" aria-label="Gold star hex plus one beside red bomb hex minus one">
          <polygon points={hexPoints(58, 36, 26)} fill="#facc15" stroke="#a16207" strokeWidth="2" />
          <g transform="translate(50, 26)" color="#713f12"><StarIcon size={16} /></g>
          <text x="58" y="70" textAnchor="middle" fontSize="12" fontWeight="800" fill="#166534" fontFamily={FONT}>+1</text>
          <polygon points={hexPoints(182, 36, 26)} fill="#f87171" stroke="#991b1b" strokeWidth="2" />
          <g transform="translate(174, 26)" color="#7f1d1d"><TrapIcon size={16} /></g>
          <text x="182" y="70" textAnchor="middle" fontSize="12" fontWeight="800" fill="#991b1b" fontFamily={FONT}>-1</text>
        </svg>
      </DiagramFrame>
    );
  }
  if (kind === 'quick_draw') {
    return (
      <DiagramFrame label="Quick Draw diagram">
        <svg viewBox="0 0 280 78" className="mx-auto h-auto w-full max-w-[280px]" role="img" aria-label="Wait then tap. Early tap adds one second.">
          <rect x="8" y="16" width="78" height="40" rx="10" fill="#fecaca" />
          <text x="47" y="41" textAnchor="middle" fontSize="14" fontWeight="800" fill="#991b1b" fontFamily={FONT}>WAIT</text>
          <path d="M94 36h28" stroke="#18181b" strokeWidth="2.2" />
          <path d="M116 30 126 36 116 42" fill="none" stroke="#18181b" strokeWidth="2.2" />
          <rect x="134" y="16" width="78" height="40" rx="10" fill="#bbf7d0" />
          <text x="173" y="41" textAnchor="middle" fontSize="14" fontWeight="800" fill="#166534" fontFamily={FONT}>TAP!</text>
          <rect x="220" y="22" width="52" height="28" rx="8" fill="#fef08a" />
          <text x="246" y="40" textAnchor="middle" fontSize="10" fontWeight="800" fill="#713f12" fontFamily={FONT}>+1s</text>
        </svg>
      </DiagramFrame>
    );
  }
  if (kind === 'blind') {
    return (
      <DiagramFrame label="Blind Clock diagram">
        <svg viewBox="0 0 280 78" className="mx-auto h-auto w-full max-w-[280px]" role="img" aria-label="Hidden clock from GO to 7.0 second stop">
          <g transform="translate(22, 28)" color="#3f3f46"><HiddenEyeIcon size={22} /></g>
          <text x="58" y="44" fontSize="14" fontWeight="800" fill="#166534" fontFamily={FONT}>GO</text>
          <path d="M86 38h18" stroke="#18181b" strokeWidth="2" />
          <path d="M118 50a28 28 0 0 1 56 0" fill="none" stroke="#a1a1aa" strokeWidth="4" strokeLinecap="round" />
          <text x="196" y="44" fontSize="13" fontWeight="800" fill="#18181b" fontFamily={FONT}>7.0s STOP</text>
        </svg>
      </DiagramFrame>
    );
  }
  if (kind === 'precision') {
    return (
      <DiagramFrame label="Precision Stop diagram">
        <svg viewBox="0 0 240 56" className="mx-auto h-auto w-full max-w-[240px]" role="img" aria-label="Slider with gold target zone">
          <rect x="16" y="18" width="208" height="20" rx="10" fill="#e4e4e7" />
          <rect x="96" y="18" width="48" height="20" rx="8" fill="#fef08a" />
          <rect x="116" y="12" width="4" height="32" rx="1" fill="#18181b" />
        </svg>
      </DiagramFrame>
    );
  }
  if (kind === 'memory') {
    return (
      <DiagramFrame label="Memory Flash diagram">
        <svg viewBox="0 0 240 70" className="mx-auto h-auto w-full max-w-[240px]" role="img" aria-label="Three numbered boxes in flash order">
          {[1, 2, 3].map((n, i) => (
            <g key={n}>
              <rect x={18 + i * 52} y="12" width="40" height="40" rx="10" fill={i === 1 ? '#16A34A' : '#f4f4f5'} />
              <text x={38 + i * 52} y="38" textAnchor="middle" fontSize="16" fontWeight="800" fill={i === 1 ? '#fff' : '#18181b'} fontFamily={FONT}>{n}</text>
            </g>
          ))}
          <g transform="translate(186, 22)" color="#18181b"><FingerIcon size={24} /></g>
        </svg>
      </DiagramFrame>
    );
  }
  if (kind === 'hot_potato') {
    return (
      <DiagramFrame label="Hot Potato diagram">
        <svg viewBox="0 0 260 78" className="mx-auto h-auto w-full max-w-[260px]" role="img" aria-label="Bomb passes between two players. Holder loses a heart.">
          <MiniAvatar x={40} y={34} />
          <MiniAvatar x={220} y={34} />
          <circle cx="130" cy="30" r="12" fill="#18181b" />
          <path d="M138 20c2-6 8-8 12-8" fill="none" stroke="#18181b" strokeWidth="2" />
          <path d="M62 34h48" stroke="#18181b" strokeWidth="2" />
          <path d="M150 34h48" stroke="#18181b" strokeWidth="2" />
          <text x="130" y="68" textAnchor="middle" fontSize="12" fontWeight="800" fill="#991b1b" fontFamily={FONT}>-1 heart</text>
        </svg>
      </DiagramFrame>
    );
  }
  if (kind === 'speed_tap') {
    return (
      <DiagramFrame label="Speed Tap diagram">
        <svg viewBox="0 0 220 64" className="mx-auto h-auto w-full max-w-[220px]" role="img" aria-label="Tap the button many times">
          <rect x="50" y="10" width="120" height="36" rx="12" fill="#18181b" />
          <text x="110" y="34" textAnchor="middle" fontSize="16" fontWeight="800" fill="#fff" fontFamily={FONT}>TAP!</text>
          <g transform="translate(176, 18)" color="#18181b"><FingerIcon size={22} /></g>
        </svg>
      </DiagramFrame>
    );
  }
  if (kind === 'reaction') {
    return (
      <DiagramFrame label="Reaction Duel diagram">
        <svg viewBox="0 0 240 64" className="mx-auto h-auto w-full max-w-[240px]" role="img" aria-label="Wait on red then tap on green">
          <rect x="12" y="12" width="90" height="40" rx="10" fill="#fecaca" />
          <text x="57" y="37" textAnchor="middle" fontSize="14" fontWeight="800" fill="#991b1b" fontFamily={FONT}>WAIT</text>
          <path d="M110 32h20" stroke="#18181b" strokeWidth="2.2" />
          <rect x="138" y="12" width="90" height="40" rx="10" fill="#bbf7d0" />
          <text x="183" y="37" textAnchor="middle" fontSize="14" fontWeight="800" fill="#166534" fontFamily={FONT}>GO!</text>
        </svg>
      </DiagramFrame>
    );
  }
  if (kind === 'rps') {
    return (
      <DiagramFrame label="Rock Paper Scissors diagram">
        <svg viewBox="0 0 240 64" className="mx-auto h-auto w-full max-w-[240px]" role="img" aria-label="Rock paper scissors throws">
          {['Rock', 'Paper', 'Scissors'].map((label, i) => (
            <g key={label}>
              <rect x={12 + i * 76} y="12" width="68" height="40" rx="10" fill="#f4f4f5" />
              <text x={46 + i * 76} y="37" textAnchor="middle" fontSize="12" fontWeight="800" fill="#18181b" fontFamily={FONT}>{label}</text>
            </g>
          ))}
        </svg>
      </DiagramFrame>
    );
  }
  if (kind === 'card_higher_lower') {
    return (
      <DiagramFrame label="Card Higher or Lower diagram">
        <svg viewBox="0 0 220 70" className="mx-auto h-auto w-full max-w-[220px]" role="img" aria-label="Guess if the next card is higher or lower">
          <rect x="78" y="8" width="64" height="40" rx="8" fill="#fff" stroke="#e4e4e7" />
          <text x="110" y="34" textAnchor="middle" fontSize="16" fontWeight="800" fill="#18181b" fontFamily={FONT}>7</text>
          <text x="48" y="62" textAnchor="middle" fontSize="12" fontWeight="800" fill="#166534" fontFamily={FONT}>Higher</text>
          <text x="172" y="62" textAnchor="middle" fontSize="12" fontWeight="800" fill="#991b1b" fontFamily={FONT}>Lower</text>
        </svg>
      </DiagramFrame>
    );
  }
  if (kind === 'estimate') {
    return (
      <DiagramFrame label="Estimate diagram">
        <svg viewBox="0 0 240 56" className="mx-auto h-auto w-full max-w-[240px]" role="img" aria-label="Guess close to the hidden answer">
          <rect x="16" y="20" width="208" height="16" rx="8" fill="#e4e4e7" />
          <rect x="96" y="20" width="48" height="16" rx="8" fill="#bbf7d0" />
          <circle cx="120" cy="28" r="5" fill="#18181b" />
          <text x="120" y="50" textAnchor="middle" fontSize="11" fontWeight="700" fill="#3f3f46" fontFamily={FONT}>close wins</text>
        </svg>
      </DiagramFrame>
    );
  }
  if (kind === 'trivia') {
    return (
      <DiagramFrame label="Trivia diagram">
        <svg viewBox="0 0 220 70" className="mx-auto h-auto w-full max-w-[220px]" role="img" aria-label="Pick the correct answer">
          <rect x="20" y="8" width="180" height="22" rx="8" fill="#bbf7d0" />
          <text x="110" y="24" textAnchor="middle" fontSize="12" fontWeight="800" fill="#166534" fontFamily={FONT}>Correct</text>
          <rect x="20" y="38" width="180" height="22" rx="8" fill="#f4f4f5" />
          <text x="110" y="54" textAnchor="middle" fontSize="12" fontWeight="800" fill="#3f3f46" fontFamily={FONT}>Other</text>
        </svg>
      </DiagramFrame>
    );
  }
  if (kind === 'split_or_steal') {
    return <SplitOrStealGrid />;
  }
  if (kind === 'math') {
    return (
      <DiagramFrame label="Math Sprint diagram">
        <svg viewBox="0 0 200 56" className="mx-auto h-auto w-full max-w-[200px]" role="img" aria-label="Solve the math problem">
          <text x="100" y="36" textAnchor="middle" fontSize="22" fontWeight="800" fill="#18181b" fontFamily={FONT}>3 + 4 = ?</text>
        </svg>
      </DiagramFrame>
    );
  }
  if (kind === 'higher_lower') {
    return (
      <DiagramFrame label="Higher or Lower diagram">
        <svg viewBox="0 0 220 56" className="mx-auto h-auto w-full max-w-[220px]" role="img" aria-label="Pick the higher or lower side">
          <rect x="12" y="10" width="90" height="36" rx="10" fill="#ffedd5" />
          <text x="57" y="33" textAnchor="middle" fontSize="12" fontWeight="800" fill="#9a3412" fontFamily={FONT}>Left</text>
          <rect x="118" y="10" width="90" height="36" rx="10" fill="#dbeafe" />
          <text x="163" y="33" textAnchor="middle" fontSize="12" fontWeight="800" fill="#1e3a8a" fontFamily={FONT}>Right</text>
        </svg>
      </DiagramFrame>
    );
  }
  if (kind === 'tic_tac_toe') {
    return (
      <DiagramFrame label="Tic-Tac-Toe diagram">
        <svg viewBox="0 0 90 90" className="mx-auto h-[72px] w-[72px]" role="img" aria-label="Three in a row">
          {[0, 1, 2].flatMap((row) => [0, 1, 2].map((col) => (
            <rect key={`${row}-${col}`} x={6 + col * 28} y={6 + row * 28} width="24" height="24" rx="4" fill={row === col ? '#fecaca' : '#f4f4f5'} />
          )))}
        </svg>
      </DiagramFrame>
    );
  }
  if (kind === 'connect_four') {
    return (
      <DiagramFrame label="Connect 4 diagram">
        <svg viewBox="0 0 140 70" className="mx-auto h-auto w-full max-w-[140px]" role="img" aria-label="Four discs in a row">
          {[0, 1, 2, 3].map((i) => (
            <circle key={i} cx={22 + i * 32} cy="35" r="12" fill={i < 3 ? '#fb7185' : '#f4f4f5'} />
          ))}
        </svg>
      </DiagramFrame>
    );
  }
  return null;
}

export function RoundLoopDiagram({ compact = false }: { compact?: boolean }) {
  const labelSize = compact ? 12 : 15;
  return (
    <div className="overflow-x-hidden" aria-label="Round loop">
      <svg viewBox="0 0 420 132" className={`mx-auto w-full ${compact ? 'h-[118px]' : 'h-[200px]'}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label="Move, Meet, Play, Tiles fall, then repeat">
        {[
          { x: 16, label: 'Move' },
          { x: 118, label: 'Meet' },
          { x: 220, label: 'Play' },
          { x: 322, label: 'Fall' },
        ].map((step, i) => (
          <g key={step.label}>
            <rect x={step.x} y="8" width="82" height="92" rx="16" fill="#ffffff" stroke="#e4e4e7" />
            {i === 0 && (
              <>
                <polygon points={hexPoints(step.x + 41, 40, 16)} fill="#BBF7D0" stroke="#16A34A" strokeWidth="1.8" />
                <g transform={`translate(${step.x + 32}, 50)`} color="#166534"><FootprintIcon size={16} /></g>
              </>
            )}
            {i === 1 && (
              <>
                <text x={step.x + 41} y="36" textAnchor="middle" fontSize="12" fontWeight="800" fill="#6D28D9" fontFamily={FONT}>1 ?</text>
                <text x={step.x + 41} y="52" textAnchor="middle" fontSize="12" fontWeight="800" fill="#166534" fontFamily={FONT}>2 Duel</text>
                <text x={step.x + 41} y="68" textAnchor="middle" fontSize="12" fontWeight="800" fill="#991b1b" fontFamily={FONT}>3+ Brawl</text>
              </>
            )}
            {i === 2 && (
              <g transform={`translate(${step.x + 29}, 26)`} color="#18181b"><PhoneIcon size={26} /></g>
            )}
            {i === 3 && (
              <polygon className="hex-face" points={hexPoints(step.x + 41, 42, 18)} fill="#F4F4F5" stroke="#DC2626" strokeWidth="2.4" />
            )}
            <text x={step.x + 41} y="90" textAnchor="middle" fontSize={labelSize} fontWeight="800" fill="#18181b" fontFamily={FONT}>{step.label}</text>
            {i < 3 && (
              <path d={`M${step.x + 86} 50h24`} stroke="#18181b" strokeWidth="2.4" />
            )}
          </g>
        ))}
        <path d="M363 108c0 16-306 16-306 0" fill="none" stroke="#a1a1aa" strokeWidth="2" />
        <path d="M52 112 58 102 64 112" fill="none" stroke="#a1a1aa" strokeWidth="2" />
      </svg>
    </div>
  );
}

export function MysteryOutcomeTiles() {
  return (
    <div className="grid grid-cols-2 gap-2" aria-label="Mystery Game outcomes">
      <div className="rounded-2xl border border-emerald-200 bg-white px-2 py-2 text-center">
        <p className="text-meta" style={{ color: '#166534' }}>If you Play</p>
        <p className="text-body font-bold" style={{ color: '#166534' }}>Win +reward</p>
        <p className="text-meta" style={{ textTransform: 'none', letterSpacing: 0, color: '#166534' }}>Lose: safe</p>
      </div>
      <div className="rounded-2xl border border-zinc-200 bg-white px-2 py-2 text-center">
        <p className="text-meta">If you Skip</p>
        <p className="text-body font-bold">leave ? on hex</p>
      </div>
    </div>
  );
}

export function DuelStakeStrip({ challengeLabel, skipLabel }: { challengeLabel: string; skipLabel: string }) {
  return (
    <div className="mb-3 grid grid-cols-2 gap-2" aria-label="Duel stakes">
      <div className="rounded-2xl border border-red-200 bg-white px-2 py-2 text-center">
        <p className="text-heading" style={{ color: '#991b1b' }}>VS</p>
        <p className="text-meta" style={{ color: '#991b1b' }}>{challengeLabel}</p>
        <p className="text-body font-bold" style={{ color: '#991b1b' }}>Loser -1 heart</p>
      </div>
      <div className="rounded-2xl border border-zinc-200 bg-white px-2 py-2 text-center">
        <p className="text-meta">{skipLabel}</p>
        <p className="text-body font-bold">No duel</p>
      </div>
    </div>
  );
}

export function WashupHexMap({ map, collapsed }: { map: PublicHex[]; collapsed: string[] }) {
  const size = 16;
  const fallen = new Set(collapsed);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const placed = map.map((hex) => {
    const { x, y } = axialToPixel(hex.q, hex.r, size);
    minX = Math.min(minX, x - size);
    maxX = Math.max(maxX, x + size);
    minY = Math.min(minY, y - size);
    maxY = Math.max(maxY, y + size);
    return { hex, x, y };
  });
  const pad = 8;
  const vb = `${minX - pad} ${minY - pad} ${maxX - minX + pad * 2} ${maxY - minY + pad * 2}`;
  return (
    <svg viewBox={vb} className="mx-auto h-auto w-full max-w-[280px]" role="img" aria-label="Tiles that collapsed this round">
      {placed.map(({ hex, x, y }) => {
        const justFell = fallen.has(hex.label) || (hex.collapsed && fallen.has(hex.label));
        const collapsedNow = hex.collapsed || fallen.has(hex.label);
        return (
          <g key={`${hex.q},${hex.r}`}>
            <polygon
              points={hexPoints(x, y, size - 1.5)}
              fill={justFell ? '#fecaca' : collapsedNow ? '#F4F4F5' : '#BBF7D0'}
              stroke={justFell ? '#DC2626' : collapsedNow ? '#E4E4E7' : '#86efac'}
              strokeWidth={justFell ? 2.4 : 1.2}
              opacity={collapsedNow && !justFell ? 0.45 : 1}
            />
            <text x={x} y={y + 3} textAnchor="middle" fontSize="7" fontWeight="700" fill={justFell ? '#DC2626' : '#3F3F46'} fontFamily={FONT}>
              {hex.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function CraftCost({
  wood = 0,
  food = 0,
  iron = 0,
  light = false,
}: {
  wood?: number;
  food?: number;
  iron?: number;
  light?: boolean;
}) {
  const woodInk = light ? '#dcfce7' : '#166534';
  const foodInk = light ? '#fef08a' : '#713f12';
  const ironInk = light ? '#dbeafe' : '#1e40af';
  return (
    <span className="mt-0.5 inline-flex items-center justify-center gap-1" aria-hidden>
      {wood > 0 && (
        <span className="inline-flex items-center gap-0.5" style={{ color: woodInk }}>
          <WoodIcon size={11} />{wood}
        </span>
      )}
      {food > 0 && (
        <span className="inline-flex items-center gap-0.5" style={{ color: foodInk }}>
          <FoodIcon size={11} />{food}
        </span>
      )}
      {iron > 0 && (
        <span className="inline-flex items-center gap-0.5" style={{ color: ironInk }}>
          <IronIcon size={11} />{iron}
        </span>
      )}
    </span>
  );
}

export function OutcomeBadge({ outcome }: { outcome: 'winner' | 'loser' | 'tie' | 'safe' | 'passed' | 'failed' | 'out' }) {
  const style =
    outcome === 'winner' ? { background: '#bbf7d0', color: '#166534', label: 'Winner' }
      : outcome === 'tie' ? { background: '#fef08a', color: '#713f12', label: 'Tie' }
        : outcome === 'loser' ? { background: '#fecaca', color: '#991b1b', label: 'Loser' }
          : outcome === 'safe' || outcome === 'passed' ? { background: '#e4e4e7', color: '#3f3f46', label: outcome === 'safe' ? 'Safe' : 'Passed' }
            : { background: '#fecaca', color: '#991b1b', label: outcome === 'failed' ? 'Failed' : 'Out before scoring' };
  return (
    <span className="inline-flex flex-col items-start gap-0.5">
      <span className="rounded-full px-2.5 py-1 text-body font-bold" style={{ background: style.background, color: style.color }}>
        {style.label}
      </span>
    </span>
  );
}

function TvHeart({ filled = true, size = 28 }: { filled?: boolean; size?: number }) {
  return <HeartIcon filled={filled} size={size} />;
}

function TvCost({
  wood = 0,
  food = 0,
  iron = 0,
}: {
  wood?: number;
  food?: number;
  iron?: number;
}) {
  return (
    <span className="inline-flex items-center gap-2 text-lg font-extrabold">
      {wood > 0 && (
        <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5" style={{ background: '#BBF7D0', color: '#166534' }}>
          <WoodIcon size={18} />{wood}
        </span>
      )}
      {food > 0 && (
        <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5" style={{ background: '#FEF08A', color: '#713F12' }}>
          <FoodIcon size={18} />{food}
        </span>
      )}
      {iron > 0 && (
        <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5" style={{ background: '#BFDBFE', color: '#1E40AF' }}>
          <IronIcon size={18} />{iron}
        </span>
      )}
    </span>
  );
}

export function LobbyRoundLoopInfographic() {
  const steps = [
    { key: 'move', label: 'Move' },
    { key: 'meet', label: 'Meet' },
    { key: 'play', label: 'Play' },
    { key: 'fall', label: 'Fall' },
  ] as const;
  return (
    <div className="lobby-howto-panel" aria-label="Round loop and survival">
      <div className="lobby-howto-loop grid grid-cols-4 gap-2 xl:gap-3">
        {steps.map((step) => (
          <div key={step.key} className="lobby-howto-step">
            {step.key === 'move' && (
              <MiniHex look={{ fill: '#BBF7D0', stroke: '#16A34A', strokeWidth: 2.6, ink: '#166534', glyph: 'wood' }} size={42} glyphSize={26} title="Move to a hex" />
            )}
            {step.key === 'meet' && (
              <div className="flex flex-col items-center gap-0.5 text-center font-extrabold leading-tight">
                <span style={{ color: '#6D28D9', fontSize: 22 }}>1 · ?</span>
                <span style={{ color: '#166534', fontSize: 22 }}>2 · Duel</span>
                <span style={{ color: '#991b1b', fontSize: 22 }}>3+ · Brawl</span>
              </div>
            )}
            {step.key === 'play' && (
              <span className="text-zinc-900"><PhoneIcon size={64} /></span>
            )}
            {step.key === 'fall' && (
              <MiniHex look={{ fill: '#F4F4F5', stroke: '#DC2626', strokeWidth: 3.4, crack: true }} size={42} title="Red border falls next round" />
            )}
            <p className="lobby-howto-step-label">{step.label}</p>
          </div>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
        <span className="inline-flex items-center gap-1" aria-hidden>
          <TvHeart /><TvHeart /><TvHeart />
        </span>
        <p className="lobby-howto-caption">Last with hearts survive</p>
      </div>
    </div>
  );
}

export function LobbyHexCraftInfographic() {
  const hexes: { label: string; look: HexLook }[] = [
    { label: 'Wood', look: { fill: '#BBF7D0', stroke: '#E4E4E7', ink: '#166534', glyph: 'wood' } },
    { label: 'Food', look: { fill: '#FEF08A', stroke: '#E4E4E7', ink: '#713F12', glyph: 'food' } },
    { label: 'Iron', look: { fill: '#BFDBFE', stroke: '#E4E4E7', ink: '#1E40AF', glyph: 'iron' } },
    { label: 'Out', look: { fill: '#F4F4F5', stroke: '#E4E4E7', ink: '#A1A1AA' } },
    { label: 'Mystery', look: { fill: '#FEF08A', stroke: '#E4E4E7', mystery: true } },
    { label: 'Falls next', look: { fill: '#BBF7D0', stroke: '#DC2626', strokeWidth: 3.2, ink: '#166534', glyph: 'wood', crack: true } },
  ];
  return (
    <div className="lobby-howto-panel" aria-label="Hex types, falling borders, and crafting">
      <div className="flex flex-wrap items-end justify-center gap-3 xl:gap-5">
        {hexes.map(({ label, look }) => (
          <div key={label} className="flex flex-col items-center gap-1">
            <MiniHex look={look} size={38} glyphSize={24} title={label} />
            <span className="lobby-howto-hex-label">{label}</span>
          </div>
        ))}
      </div>
      <p className="lobby-howto-caption mt-3 text-center">Red border = greys out next round</p>
      <p className="lobby-howto-caption mt-1 text-center">Finish a round on Wood, Food, or Iron to earn +1 of that resource</p>
      <div className="mt-4 grid gap-2 md:grid-cols-3">
        <div className="lobby-howto-craft">
          <span className="inline-flex items-center gap-1.5 font-extrabold" style={{ color: '#1e3a8a' }}>
            <ShieldIcon size={22} /> Shield
          </span>
          <TvCost {...CRAFT_COSTS.shield} />
          <span className="lobby-howto-hex-label">Blocks 1 hit</span>
        </div>
        <div className="lobby-howto-craft">
          <span className="inline-flex items-center gap-1.5 font-extrabold" style={{ color: '#166534' }}>
            <HeartIcon filled size={22} /> Extra Life
          </span>
          <TvCost {...CRAFT_COSTS.extraLife} />
          <span className="lobby-howto-hex-label">+1 heart · max 4</span>
        </div>
        <div className="lobby-howto-craft">
          <span className="font-extrabold" style={{ color: '#5b21b6' }}>Double Move</span>
          <TvCost {...CRAFT_COSTS.doubleMove} />
          <span className="lobby-howto-hex-label">Move 2 hexes</span>
        </div>
      </div>
    </div>
  );
}

export function LobbyEncounterInfographic() {
  return (
    <div className="lobby-howto-panel" aria-label="Encounter types and stakes">
      <div className="grid gap-3 md:grid-cols-3">
        <div className="lobby-howto-stake" style={{ background: '#F5F3FF' }}>
          <MiniHex look={{ fill: '#FEF08A', stroke: '#7C3AED', strokeWidth: 2.4, mystery: true }} size={40} title="Mystery" />
          <p className="lobby-howto-stake-title" style={{ color: '#6D28D9' }}>1 · Mystery</p>
          <p className="lobby-howto-stake-line" style={{ color: '#166534' }}>Win = hex resource or Extra Life</p>
          <p className="lobby-howto-stake-line" style={{ color: '#3f3f46' }}>See reward, then Play or Skip</p>
        </div>
        <div className="lobby-howto-stake" style={{ background: '#ECFDF5' }}>
          <svg width="92" height="36" viewBox="0 0 92 36" aria-hidden>
            <MiniAvatar x={18} y={18} fill="#fecaca" ink="#991b1b" />
            <text x="46" y="23" textAnchor="middle" fontSize="14" fontWeight="800" fill="#18181b" fontFamily={FONT}>VS</text>
            <MiniAvatar x={74} y={18} fill="#dbeafe" ink="#1e3a8a" />
          </svg>
          <p className="lobby-howto-stake-title" style={{ color: '#166534' }}>2 · Duel</p>
          <p className="lobby-howto-stake-line inline-flex items-center justify-center gap-1" style={{ color: '#991b1b' }}>
            Loser <TvHeart size={22} /> -1
          </p>
        </div>
        <div className="lobby-howto-stake" style={{ background: '#FEF2F2' }}>
          <svg width="92" height="36" viewBox="0 0 92 36" aria-hidden>
            <MiniAvatar x={18} y={18} fill="#fecaca" ink="#991b1b" />
            <MiniAvatar x={46} y={18} fill="#dbeafe" ink="#1e3a8a" />
            <MiniAvatar x={74} y={18} fill="#fef08a" ink="#713f12" />
          </svg>
          <p className="lobby-howto-stake-title" style={{ color: '#991b1b' }}>3+ · Brawl</p>
          <p className="lobby-howto-stake-line inline-flex items-center justify-center gap-1" style={{ color: '#991b1b' }}>
            Sole last <TvHeart size={22} /> -1
          </p>
        </div>
      </div>
    </div>
  );
}

export function LobbyMurdererInfographic() {
  return (
    <div className="lobby-howto-panel" aria-label="Secret Murderer and poison">
      <div className="flex flex-wrap items-center justify-center gap-3">
        <span className="rounded-2xl px-4 py-2 text-xl font-extrabold" style={{ background: '#fecaca', color: '#991b1b' }}>1 hidden Murderer</span>
        <span className="rounded-2xl px-4 py-2 text-xl font-extrabold" style={{ background: '#bbf7d0', color: '#166534' }}>Everyone else Survivors</span>
      </div>
      <svg viewBox="0 0 640 168" className="mx-auto mt-3 h-auto w-full max-w-[860px]" role="img" aria-label="Sharing a hex lets the Murderer poison a neighbour. Damage lands next round. Survivors get a clue.">
        <polygon points={hexPoints(78, 78, 46)} fill="#BBF7D0" stroke="#16A34A" strokeWidth="3" />
        <MiniAvatar x={64} y={84} fill="#fecaca" ink="#991b1b" />
        <MiniAvatar x={92} y={84} fill="#dbeafe" ink="#1e3a8a" />
        <text x="78" y="148" textAnchor="middle" fontSize="16" fontWeight="800" fill="#18181b" fontFamily={FONT}>Same hex</text>
        <g transform="translate(148, 66)">
          <PoisonDrop size={28} />
        </g>
        <path d="M188 78h46" stroke="#18181b" strokeWidth="3" />
        <path d="M226 70 240 78 226 86" fill="none" stroke="#18181b" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="252" y="36" width="168" height="84" rx="16" fill="#fff" stroke="#e4e4e7" strokeWidth="2" />
        <text x="336" y="68" textAnchor="middle" fontSize="18" fontWeight="800" fill="#18181b" fontFamily={FONT}>Next round</text>
        <g transform="translate(292, 96)">
          <path d="M0 12S-10 6-10-.6C-10-3.8-7.6-6.2-4.6-6.2c1.8 0 3.2.8 4.6 2.2 1.4-1.4 2.8-2.2 4.6-2.2 3 0 5.4 2.4 5.4 5.6C10.8 6 0 12 0 12Z" fill="#e11d48" />
        </g>
        <text x="312" y="104" fontSize="22" fontWeight="800" fill="#991b1b" fontFamily={FONT}>-1 heart</text>
        <path d="M432 78h36" stroke="#18181b" strokeWidth="3" />
        <path d="M460 70 474 78 460 86" fill="none" stroke="#18181b" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="484" y="36" width="140" height="84" rx="16" fill="#fff" stroke="#e4e4e7" strokeWidth="2" />
        <g transform="translate(498, 58)" color="#3f3f46">
          <EyeIcon size={22} />
        </g>
        <text x="556" y="74" textAnchor="middle" fontSize="18" fontWeight="800" fill="#18181b" fontFamily={FONT}>Clue</text>
        <text x="554" y="100" textAnchor="middle" fontSize="14" fontWeight="700" fill="#3f3f46" fontFamily={FONT}>victim + hex</text>
      </svg>
    </div>
  );
}

export function LobbyAccuseInfographic() {
  return (
    <div className="lobby-howto-panel" aria-label="Accusation stakes">
      <p className="lobby-howto-caption text-center">Survivors accuse once per game</p>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <div className="lobby-howto-stake" style={{ background: '#bbf7d0' }}>
          <p className="lobby-howto-stake-title" style={{ color: '#166534' }}>Right guess</p>
          <p className="lobby-howto-stake-line inline-flex items-center justify-center gap-2" style={{ color: '#166534' }}>
            Murderer <TvHeart size={26} /> -1
          </p>
          <p className="lobby-howto-stake-line inline-flex items-center justify-center gap-2" style={{ color: '#166534' }}>
            You <TvHeart size={26} /> +1
          </p>
        </div>
        <div className="lobby-howto-stake" style={{ background: '#fecaca' }}>
          <p className="lobby-howto-stake-title" style={{ color: '#991b1b' }}>Wrong guess</p>
          <p className="lobby-howto-stake-line inline-flex items-center justify-center gap-2" style={{ color: '#991b1b' }}>
            You <TvHeart size={26} /> -1
          </p>
          <p className="lobby-howto-stake-line" style={{ color: '#991b1b' }}>Shield cannot block</p>
        </div>
      </div>
    </div>
  );
}
