import type { ReactNode } from 'react';
import { CRAFT_COSTS } from '@shared/gameRules';
import { trustOrTrickChoiceLabel } from '@shared/gameRules';
import type { MiniGameKind, Phase, PlayerPrompt, PublicHex, SplitOrStealChoice } from '@shared/types';
import { CloakIcon, FoodIcon, HeartIcon, IronIcon, ShieldIcon, StarIcon, TrapIcon, WoodIcon } from './Icons';

const FONT = 'Fredoka, Comic Neue, Trebuchet MS, sans-serif';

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

function MiniAvatar({ x, y, fill = '#efe6c8', ink = '#111111' }: { x: number; y: number; fill?: string; ink?: string }) {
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
      {look.picked && (
        <g transform={`translate(${cx + size * 0.42}, ${cy - size * 0.42}) scale(${Math.max(1, size / 18)})`}>
          <circle r="5.2" fill="#111111" />
          <path d="M-2.1 0.1 -0.6 1.6 2.2 -1.6" fill="none" stroke="#FFFFFF" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
        </g>
      )}
    </svg>
  );
}

const TILE_LOOK: Record<string, HexLook> = {
  wood: { fill: '#3DDC64', stroke: '#111111', ink: '#053d14', glyph: 'wood' },
  food: { fill: '#FFC107', stroke: '#111111', ink: '#5c2200', glyph: 'food' },
  iron: { fill: '#8AA4C8', stroke: '#111111', ink: '#12203a', glyph: 'iron' },
};

export function HexStateLegend({ compact = false, showMoveStates = false }: { compact?: boolean; showMoveStates?: boolean }) {
  const items: { label: string; look: HexLook; wrapClass?: string }[] = [
    { label: 'Wood', look: TILE_LOOK.wood! },
    { label: 'Food', look: TILE_LOOK.food! },
    { label: 'Iron', look: TILE_LOOK.iron! },
    { label: 'Out', look: { fill: '#d5d9e4', stroke: '#111111', ink: '#3a4154' } },
    { label: 'Falls this round', look: { fill: '#d5d9e4', stroke: '#E11D2E', strokeWidth: 2.8, crack: true }, wrapClass: 'hex-cracking' },
    { label: 'Mass Brawl', look: { fill: '#d8b4fe', stroke: '#111111', strokeWidth: 2.4 } },
  ];
  if (showMoveStates) {
    items.push(
      { label: 'Can move', look: { fill: '#3DDC64', stroke: '#111111', strokeWidth: 2.4, pulse: true }, wrapClass: 'hex-legal' },
      { label: 'You', look: { fill: '#3DDC64', stroke: '#111111', you: true } },
      { label: 'Picked', look: { fill: '#3DDC64', stroke: '#111111', strokeWidth: 2.8, picked: true } },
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
  if (game.cardHigherLower) return game.cardHigherLower.phase === 'answer' && !game.cardHigherLower.locked;
  if (game.hotPotato) return game.hotPotato.youHold && !game.hotPotato.exploding;
  if (game.cutTheWire) return game.cutTheWire.yourTurn && !game.cutTheWire.exploding;
  if (game.hexSnipe) {
    if (game.hexSnipe.revealed) return false;
    return game.hexSnipe.phase === 'hide' ? !game.hexSnipe.hideLocked : !game.hexSnipe.fireLocked;
  }
  if (game.wordle) return !game.wordle.locked && !game.wordle.revealed;
  if (game.hexTap) return !game.hexTap.locked;
  if (game.speedTap) return !game.speedTap.locked;
  if (game.quickDraw) return !game.quickDraw.locked && game.quickDraw.phase !== 'done';
  if (game.locked || submittedMiniGame) return false;
  return true;
}

export function phoneNeedsAction({
  prompt,
  submittedPoison,
  submittedMiniGame,
  ready,
  alive,
  serverNow,
}: {
  prompt: PlayerPrompt;
  submittedPoison: boolean;
  submittedMiniGame: boolean;
  ready: boolean;
  alive: boolean;
  serverNow: number;
}): boolean {
  if (!alive || prompt.type === 'spectate' || prompt.type === 'summary' || prompt.type === 'wait') return false;
  if (prompt.type === 'lobby' || prompt.type === 'ready' || prompt.type === 'role') return !ready;
  if (prompt.type === 'move') return true;
  if (prompt.type === 'poison') return !submittedPoison;
  if (prompt.type === 'duel_request') return true;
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
        background: lookAtTv ? '#111111' : '#053d14',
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
        background: watchHere ? '#111111' : '#053d14',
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
        <polygon points={hexPoints(46, 46, 28)} fill="#3DDC64" stroke="#16A34A" strokeWidth="2.4" />
        <MiniAvatar x={38} y={50} fill="#ff8a8a" ink="#6b0f0f" />
        <MiniAvatar x={54} y={50} fill="#dbeafe" ink="#12203a" />
        <g transform="translate(92, 46)">
          <PoisonDrop size={22} />
        </g>
        <path d="M118 46h28" stroke="#111111" strokeWidth="2" markerEnd="url(#poison-arrow)" />
        <defs>
          <marker id="poison-arrow" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
            <path d="M0 0 8 4 0 8Z" fill="#111111" />
          </marker>
        </defs>
        <rect x="152" y="22" width="156" height="48" rx="12" fill="#fff" stroke="#111111" />
        <text x="230" y="42" textAnchor="middle" fontSize="11" fontWeight="700" fill="#111111" fontFamily={FONT}>Next round</text>
        <g transform="translate(198, 54)">
          <path d="M0 8S-7 4-7-.4C-7-2.6-5.3-4.2-3.2-4.2c1.2 0 2.2.6 3.2 1.6 1-1 2-1.6 3.2-1.6 2.1 0 3.8 1.6 3.8 3.8C7 4 0 8 0 8Z" fill="#e11d48" />
        </g>
        <text x="214" y="62" fontSize="13" fontWeight="800" fill="#6b0f0f" fontFamily={FONT}>-1 heart</text>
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
      <span className="inline-flex items-center gap-1 text-body font-bold" style={{ color: '#6b0f0f' }}>
        Next round <HeartIcon filled size={16} /> -1
      </span>
    </div>
  );
}

export function AccuseStakeStrip() {
  return (
    <div className="grid grid-cols-2 gap-2" aria-label="Accusation outcomes">
      <div className="rounded-2xl px-2 py-2 text-center" style={{ background: '#3ddc64', color: '#053d14' }}>
        <p className="text-meta" style={{ color: '#053d14' }}>Right</p>
        <p className="text-body font-bold">they -1, you +1</p>
      </div>
      <div className="rounded-2xl px-2 py-2 text-center" style={{ background: '#ff8a8a', color: '#6b0f0f' }}>
        <p className="text-meta" style={{ color: '#6b0f0f' }}>Wrong</p>
        <p className="text-body font-bold">you -1</p>
        <p className="text-meta" style={{ textTransform: 'none', letterSpacing: 0, color: '#6b0f0f' }}>once, bypasses shield</p>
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
    `${rowLabel} Trust and ${colLabel} Trust: both hearts stay.`,
    `${rowLabel} Trust and ${colLabel} Trick: ${rowLabel} loses 1 heart, ${colLabel} keeps theirs.`,
    `${rowLabel} Trick and ${colLabel} Trust: ${rowLabel} keeps their heart, ${colLabel} loses 1 heart.`,
    `${rowLabel} Trick and ${colLabel} Trick: both lose 1 heart.`,
  ].join(' ');
  const result = highlight
    ? ` Result: ${rowLabel} ${trustOrTrickChoiceLabel(youChoice)}, ${colLabel} ${trustOrTrickChoiceLabel(themChoice)}.`
    : '';
  const description = `${payoff}${result}`;
  return (
    <div className="overflow-x-hidden" aria-label="Trust or Trick payoff grid">
      <p className="sr-only">{description}</p>
      <svg viewBox="0 0 280 196" className="mx-auto h-auto w-full max-w-[280px]" role="img" aria-label={description}>
        <text x="168" y="16" textAnchor="middle" fontSize="11" fontWeight="700" fill="#71717a" fontFamily={FONT}>{colLabel}</text>
        <text x="132" y="34" textAnchor="middle" fontSize="11" fontWeight="700" fill="#053d14" fontFamily={FONT}>Trust</text>
        <text x="214" y="34" textAnchor="middle" fontSize="11" fontWeight="700" fill="#6b0f0f" fontFamily={FONT}>Trick</text>
        <text x="18" y="118" textAnchor="middle" fontSize="11" fontWeight="700" fill="#71717a" fontFamily={FONT} transform="rotate(-90 18 118)">{rowLabel}</text>
        <text x="48" y="86" textAnchor="middle" fontSize="11" fontWeight="700" fill="#053d14" fontFamily={FONT}>Trust</text>
        <text x="48" y="154" textAnchor="middle" fontSize="11" fontWeight="700" fill="#6b0f0f" fontFamily={FONT}>Trick</text>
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
                fill={active ? '#ffc107' : '#ffffff'}
                stroke={active ? '#111111' : '#111111'}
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
          <g transform="translate(50, 26)" color="#5c2200"><StarIcon size={16} /></g>
          <text x="58" y="70" textAnchor="middle" fontSize="12" fontWeight="800" fill="#053d14" fontFamily={FONT}>+1</text>
          <polygon points={hexPoints(182, 36, 26)} fill="#f87171" stroke="#6b0f0f" strokeWidth="2" />
          <g transform="translate(174, 26)" color="#7f1d1d"><TrapIcon size={16} /></g>
          <text x="182" y="70" textAnchor="middle" fontSize="12" fontWeight="800" fill="#6b0f0f" fontFamily={FONT}>-1</text>
        </svg>
      </DiagramFrame>
    );
  }
  if (kind === 'quick_draw') {
    return (
      <DiagramFrame label="Quick Draw diagram">
        <svg viewBox="0 0 280 78" className="mx-auto h-auto w-full max-w-[280px]" role="img" aria-label="Wait then tap. Early tap is minus one and adds a two second delay.">
          <rect x="8" y="16" width="78" height="40" rx="10" fill="#ff8a8a" />
          <text x="47" y="41" textAnchor="middle" fontSize="14" fontWeight="800" fill="#6b0f0f" fontFamily={FONT}>WAIT</text>
          <path d="M94 36h28" stroke="#111111" strokeWidth="2.2" />
          <path d="M116 30 126 36 116 42" fill="none" stroke="#111111" strokeWidth="2.2" />
          <rect x="134" y="16" width="78" height="40" rx="10" fill="#3ddc64" />
          <text x="173" y="41" textAnchor="middle" fontSize="14" fontWeight="800" fill="#053d14" fontFamily={FONT}>TAP!</text>
          <rect x="220" y="22" width="52" height="28" rx="8" fill="#ffc107" />
          <text x="246" y="40" textAnchor="middle" fontSize="10" fontWeight="800" fill="#5c2200" fontFamily={FONT}>-1/+2s</text>
        </svg>
      </DiagramFrame>
    );
  }
  if (kind === 'blind') {
    return (
      <DiagramFrame label="Blind Clock diagram">
        <svg viewBox="0 0 280 78" className="mx-auto h-auto w-full max-w-[280px]" role="img" aria-label="Hidden clock from GO to 7.0 second stop">
          <g transform="translate(22, 28)" color="#3f3f46"><HiddenEyeIcon size={22} /></g>
          <text x="58" y="44" fontSize="14" fontWeight="800" fill="#053d14" fontFamily={FONT}>GO</text>
          <path d="M86 38h18" stroke="#111111" strokeWidth="2" />
          <path d="M118 50a28 28 0 0 1 56 0" fill="none" stroke="#a1a1aa" strokeWidth="4" strokeLinecap="round" />
          <text x="196" y="44" fontSize="13" fontWeight="800" fill="#111111" fontFamily={FONT}>7.0s STOP</text>
        </svg>
      </DiagramFrame>
    );
  }
  if (kind === 'precision') {
    return (
      <DiagramFrame label="Precision Stop diagram">
        <svg viewBox="0 0 240 56" className="mx-auto h-auto w-full max-w-[240px]" role="img" aria-label="Slider with gold target zone">
          <rect x="16" y="18" width="208" height="20" rx="10" fill="#d5d9e4" stroke="#111111" strokeWidth="2" />
          <rect x="96" y="18" width="48" height="20" rx="8" fill="#ffc107" />
          <rect x="116" y="12" width="4" height="32" rx="1" fill="#111111" />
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
              <rect x={18 + i * 52} y="12" width="40" height="40" rx="10" fill={i === 1 ? '#16A34A' : '#efe6c8'} />
              <text x={38 + i * 52} y="38" textAnchor="middle" fontSize="16" fontWeight="800" fill={i === 1 ? '#fff' : '#111111'} fontFamily={FONT}>{n}</text>
            </g>
          ))}
          <g transform="translate(186, 22)" color="#111111"><FingerIcon size={24} /></g>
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
          <circle cx="130" cy="30" r="12" fill="#111111" />
          <path d="M138 20c2-6 8-8 12-8" fill="none" stroke="#111111" strokeWidth="2" />
          <path d="M62 34h48" stroke="#111111" strokeWidth="2" />
          <path d="M150 34h48" stroke="#111111" strokeWidth="2" />
          <text x="130" y="68" textAnchor="middle" fontSize="12" fontWeight="800" fill="#6b0f0f" fontFamily={FONT}>-1 heart</text>
        </svg>
      </DiagramFrame>
    );
  }
  if (kind === 'speed_tap') {
    return (
      <DiagramFrame label="Speed Tap diagram">
        <svg viewBox="0 0 220 64" className="mx-auto h-auto w-full max-w-[220px]" role="img" aria-label="Tap the button many times">
          <rect x="50" y="10" width="120" height="36" rx="12" fill="#111111" />
          <text x="110" y="34" textAnchor="middle" fontSize="16" fontWeight="800" fill="#fff" fontFamily={FONT}>TAP!</text>
          <g transform="translate(176, 18)" color="#111111"><FingerIcon size={22} /></g>
        </svg>
      </DiagramFrame>
    );
  }
  if (kind === 'reaction') {
    return (
      <DiagramFrame label="Reaction Duel diagram">
        <svg viewBox="0 0 240 64" className="mx-auto h-auto w-full max-w-[240px]" role="img" aria-label="Wait on red then tap on green">
          <rect x="12" y="12" width="90" height="40" rx="10" fill="#ff8a8a" />
          <text x="57" y="37" textAnchor="middle" fontSize="14" fontWeight="800" fill="#6b0f0f" fontFamily={FONT}>WAIT</text>
          <path d="M110 32h20" stroke="#111111" strokeWidth="2.2" />
          <rect x="138" y="12" width="90" height="40" rx="10" fill="#3ddc64" />
          <text x="183" y="37" textAnchor="middle" fontSize="14" fontWeight="800" fill="#053d14" fontFamily={FONT}>GO!</text>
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
              <rect x={12 + i * 76} y="12" width="68" height="40" rx="10" fill="#efe6c8" />
              <text x={46 + i * 76} y="37" textAnchor="middle" fontSize="12" fontWeight="800" fill="#111111" fontFamily={FONT}>{label}</text>
            </g>
          ))}
        </svg>
      </DiagramFrame>
    );
  }
  if (kind === 'card_higher_lower') {
    return (
      <DiagramFrame label="Higher or Lower diagram">
        <svg viewBox="0 0 220 70" className="mx-auto h-auto w-full max-w-[220px]" role="img" aria-label="Guess if the next card is higher or lower. 2 is low, Ace is high.">
          <rect x="78" y="8" width="64" height="40" rx="8" fill="#fff" stroke="#111111" />
          <text x="110" y="34" textAnchor="middle" fontSize="16" fontWeight="800" fill="#111111" fontFamily={FONT}>7</text>
          <text x="48" y="62" textAnchor="middle" fontSize="12" fontWeight="800" fill="#053d14" fontFamily={FONT}>Higher</text>
          <text x="172" y="62" textAnchor="middle" fontSize="12" fontWeight="800" fill="#6b0f0f" fontFamily={FONT}>Lower</text>
        </svg>
      </DiagramFrame>
    );
  }
  if (kind === 'pointless') {
    return (
      <DiagramFrame label="Obscure diagram">
        <svg viewBox="0 0 240 78" className="mx-auto h-auto w-full max-w-[240px]" role="img" aria-label="Score bar burning down from 100. Lowest score wins.">
          <rect x="98" y="8" width="44" height="52" rx="10" fill="#efe6c8" stroke="#111111" strokeWidth="2" />
          <rect x="98" y="28" width="44" height="32" rx="8" fill="#3ddc64" />
          <text x="120" y="72" textAnchor="middle" fontSize="11" fontWeight="800" fill="#111111" fontFamily={FONT}>lowest wins</text>
        </svg>
      </DiagramFrame>
    );
  }
  if (kind === 'estimate' || kind === 'guess_nearest') {
    return (
      <DiagramFrame label="Estimate diagram">
        <svg viewBox="0 0 240 56" className="mx-auto h-auto w-full max-w-[240px]" role="img" aria-label="Guess close to the hidden answer">
          <rect x="16" y="20" width="208" height="16" rx="8" fill="#d5d9e4" stroke="#111111" strokeWidth="2" />
          <rect x="96" y="20" width="48" height="16" rx="8" fill="#3ddc64" />
          <circle cx="120" cy="28" r="5" fill="#111111" />
          <text x="120" y="50" textAnchor="middle" fontSize="11" fontWeight="700" fill="#3f3f46" fontFamily={FONT}>close wins</text>
        </svg>
      </DiagramFrame>
    );
  }
  if (kind === 'trivia') {
    return (
      <DiagramFrame label="Trivia diagram">
        <svg viewBox="0 0 220 70" className="mx-auto h-auto w-full max-w-[220px]" role="img" aria-label="Pick the correct answer">
          <rect x="20" y="8" width="180" height="22" rx="8" fill="#3ddc64" />
          <text x="110" y="24" textAnchor="middle" fontSize="12" fontWeight="800" fill="#053d14" fontFamily={FONT}>Correct</text>
          <rect x="20" y="38" width="180" height="22" rx="8" fill="#efe6c8" />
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
          <text x="100" y="36" textAnchor="middle" fontSize="22" fontWeight="800" fill="#111111" fontFamily={FONT}>3 + 4 = ?</text>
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
          <text x="163" y="33" textAnchor="middle" fontSize="12" fontWeight="800" fill="#12203a" fontFamily={FONT}>Right</text>
        </svg>
      </DiagramFrame>
    );
  }
  if (kind === 'tic_tac_toe') {
    return (
      <DiagramFrame label="Tic-Tac-Toe diagram">
        <svg viewBox="0 0 90 90" className="mx-auto h-[72px] w-[72px]" role="img" aria-label="Three in a row">
          {[0, 1, 2].flatMap((row) => [0, 1, 2].map((col) => (
            <rect key={`${row}-${col}`} x={6 + col * 28} y={6 + row * 28} width="24" height="24" rx="4" fill={row === col ? '#ff8a8a' : '#efe6c8'} />
          )))}
        </svg>
      </DiagramFrame>
    );
  }
  if (kind === 'cut_the_wire') {
    return (
      <DiagramFrame label="Cut the Wire diagram">
        <svg viewBox="0 0 240 70" className="mx-auto h-auto w-full max-w-[240px]" role="img" aria-label="Colored bomb wires. One wire is live.">
          {['#ef4444', '#3b82f6', '#facc15', '#22c55e', '#a855f7'].map((fill, i) => (
            <rect key={fill} x={16 + i * 44} y="22" width="36" height="12" rx="6" fill={fill} stroke="#111111" />
          ))}
          <text x="120" y="58" textAnchor="middle" fontSize="12" fontWeight="800" fill="#6b0f0f" fontFamily={FONT}>1 live wire</text>
        </svg>
      </DiagramFrame>
    );
  }
  if (kind === 'hex_snipe') {
    return (
      <DiagramFrame label="Hex Snipe diagram">
        <svg viewBox="0 0 160 78" className="mx-auto h-auto w-full max-w-[160px]" role="img" aria-label="Seven hex mini battleship">
          <polygon points={hexPoints(80, 38, 16)} fill="#ffc107" stroke="#111111" strokeWidth="2" />
          {[0, 1, 2, 3, 4, 5].map((i) => {
            const angle = (Math.PI / 180) * (60 * i);
            return <polygon key={i} points={hexPoints(80 + 28 * Math.cos(angle) * 1.05, 38 + 28 * Math.sin(angle) * 1.05, 14)} fill="#efe6c8" stroke="#111111" strokeWidth="2" />;
          })}
        </svg>
      </DiagramFrame>
    );
  }
  if (kind === 'wordle') {
    return (
      <DiagramFrame label="Four Letter Dash diagram">
        <svg viewBox="0 0 200 56" className="mx-auto h-auto w-full max-w-[200px]" role="img" aria-label="Four letter tiles">
          {['W', 'O', 'R', 'D'].map((letter, i) => (
            <g key={letter}>
              <rect x={28 + i * 38} y="8" width="32" height="32" rx="6" fill={i === 0 ? '#3ddc64' : i === 1 ? '#ffc107' : '#efe6c8'} stroke="#111111" />
              <text x={44 + i * 38} y="30" textAnchor="middle" fontSize="14" fontWeight="800" fill="#111111" fontFamily={FONT}>{letter}</text>
            </g>
          ))}
        </svg>
      </DiagramFrame>
    );
  }
  if (kind === 'connect_four') {
    return (
      <DiagramFrame label="Four in a Row diagram">
        <svg viewBox="0 0 140 70" className="mx-auto h-auto w-full max-w-[140px]" role="img" aria-label="Four discs in a row">
          {[0, 1, 2, 3].map((i) => (
            <circle key={i} cx={22 + i * 32} cy="35" r="12" fill={i < 3 ? '#fb7185' : '#efe6c8'} />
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
            <rect x={step.x} y="8" width="82" height="92" rx="16" fill="#ffffff" stroke="#111111" />
            {i === 0 && (
              <>
                <polygon points={hexPoints(step.x + 41, 40, 16)} fill="#3DDC64" stroke="#16A34A" strokeWidth="1.8" />
                <g transform={`translate(${step.x + 32}, 50)`} color="#053d14"><FootprintIcon size={16} /></g>
              </>
            )}
            {i === 1 && (
              <>
                <text x={step.x + 41} y="36" textAnchor="middle" fontSize="12" fontWeight="800" fill="#6D28D9" fontFamily={FONT}>1 ?</text>
                <text x={step.x + 41} y="52" textAnchor="middle" fontSize="12" fontWeight="800" fill="#053d14" fontFamily={FONT}>2 Duel</text>
                <text x={step.x + 41} y="68" textAnchor="middle" fontSize="12" fontWeight="800" fill="#6b0f0f" fontFamily={FONT}>3+ Brawl</text>
              </>
            )}
            {i === 2 && (
              <g transform={`translate(${step.x + 29}, 26)`} color="#111111"><PhoneIcon size={26} /></g>
            )}
            {i === 3 && (
              <polygon className="hex-face" points={hexPoints(step.x + 41, 42, 18)} fill="#d5d9e4" stroke="#DC2626" strokeWidth="2.4" />
            )}
            <text x={step.x + 41} y="90" textAnchor="middle" fontSize={labelSize} fontWeight="800" fill="#111111" fontFamily={FONT}>{step.label}</text>
            {i < 3 && (
              <path d={`M${step.x + 86} 50h24`} stroke="#111111" strokeWidth="2.4" />
            )}
          </g>
        ))}
        <path d="M363 108c0 16-306 16-306 0" fill="none" stroke="#a1a1aa" strokeWidth="2" />
        <path d="M52 112 58 102 64 112" fill="none" stroke="#a1a1aa" strokeWidth="2" />
      </svg>
    </div>
  );
}

export function DuelStakeStrip({ challengeLabel, skipLabel }: { challengeLabel: string; skipLabel: string }) {
  return (
    <div className="mb-3 grid grid-cols-2 gap-2" aria-label="Duel stakes">
      <div className="rounded-2xl border border-red-200 bg-white px-2 py-2 text-center">
        <p className="text-heading" style={{ color: '#6b0f0f' }}>VS</p>
        <p className="text-meta" style={{ color: '#6b0f0f' }}>{challengeLabel}</p>
        <p className="text-body font-bold" style={{ color: '#6b0f0f' }}>Loser -1 heart</p>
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
              fill={justFell ? '#ff8a8a' : collapsedNow ? '#d5d9e4' : '#3DDC64'}
              stroke={justFell ? '#DC2626' : '#111111'}
              strokeWidth={justFell ? 2.6 : 2}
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
  const woodInk = '#053d14';
  const foodInk = '#5c2200';
  const ironInk = '#12203a';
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
    outcome === 'winner' ? { background: '#3ddc64', color: '#053d14', label: 'Winner' }
      : outcome === 'tie' ? { background: '#ffc107', color: '#5c2200', label: 'Tie' }
        : outcome === 'loser' ? { background: '#ff8a8a', color: '#6b0f0f', label: 'Loser' }
          : outcome === 'safe' || outcome === 'passed' ? { background: '#d5d9e4', color: '#16120c', label: outcome === 'safe' ? 'Safe' : 'Passed' }
            : { background: '#ff8a8a', color: '#6b0f0f', label: outcome === 'failed' ? 'Failed' : 'Out before scoring' };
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
        <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5" style={{ background: '#3DDC64', color: '#053d14' }}>
          <WoodIcon size={18} />{wood}
        </span>
      )}
      {food > 0 && (
        <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5" style={{ background: '#FFC107', color: '#5c2200' }}>
          <FoodIcon size={18} />{food}
        </span>
      )}
      {iron > 0 && (
        <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5" style={{ background: '#8AA4C8', color: '#12203a' }}>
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
              <MiniHex look={{ fill: '#3DDC64', stroke: '#16A34A', strokeWidth: 2.6, ink: '#053d14', glyph: 'wood' }} size={42} glyphSize={26} title="Move to a hex" />
            )}
            {step.key === 'meet' && (
              <div className="flex flex-col items-center gap-0.5 text-center font-extrabold leading-tight">
                <span style={{ color: '#6D28D9', fontSize: 22 }}>1 · ?</span>
                <span style={{ color: '#053d14', fontSize: 22 }}>2 · Duel</span>
                <span style={{ color: '#6b0f0f', fontSize: 22 }}>3+ · Brawl</span>
              </div>
            )}
            {step.key === 'play' && (
              <span className="text-zinc-900"><PhoneIcon size={64} /></span>
            )}
            {step.key === 'fall' && (
              <MiniHex look={{ fill: '#d5d9e4', stroke: '#DC2626', strokeWidth: 3.4, crack: true }} size={42} title="Red border falls next round" />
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
    { label: 'Wood', look: { fill: '#3DDC64', stroke: '#111111', ink: '#053d14', glyph: 'wood' } },
    { label: 'Food', look: { fill: '#FFC107', stroke: '#111111', ink: '#5c2200', glyph: 'food' } },
    { label: 'Iron', look: { fill: '#8AA4C8', stroke: '#111111', ink: '#12203a', glyph: 'iron' } },
    { label: 'Out', look: { fill: '#d5d9e4', stroke: '#111111', ink: '#A1A1AA' } },
    { label: 'Falls next', look: { fill: '#3DDC64', stroke: '#DC2626', strokeWidth: 3.2, ink: '#053d14', glyph: 'wood', crack: true } },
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
      <p className="lobby-howto-caption mt-3 text-center">Red border falls next round</p>
      <p className="lobby-howto-caption mt-1 text-center">End on Wood, Food, or Iron to earn +1</p>
      <div className="mt-4 grid gap-2 md:grid-cols-2 xl:grid-cols-4">
        <div className="lobby-howto-craft">
          <span className="inline-flex items-center gap-1.5 font-extrabold" style={{ color: '#12203a' }}>
            <ShieldIcon size={22} /> Shield
          </span>
          <TvCost {...CRAFT_COSTS.shield} />
          <span className="lobby-howto-hex-label">Lasts until it saves you</span>
        </div>
        <div className="lobby-howto-craft">
          <span className="inline-flex items-center gap-1.5 font-extrabold" style={{ color: '#053d14' }}>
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
        <div className="lobby-howto-craft">
          <span className="inline-flex items-center gap-1.5 font-extrabold" style={{ color: '#312e81' }}>
            <CloakIcon size={22} /> Invisibility Cloak
          </span>
          <TvCost {...CRAFT_COSTS.cloak} />
          <span className="lobby-howto-hex-label">Hide · skip duels 1 round</span>
        </div>
      </div>
    </div>
  );
}

export function LobbyEncounterInfographic() {
  return (
    <div className="lobby-howto-panel" aria-label="Encounter types and stakes">
      <div className="grid gap-3 md:grid-cols-2">
        <div className="lobby-howto-stake" style={{ background: '#ECFDF5' }}>
          <svg width="92" height="36" viewBox="0 0 92 36" aria-hidden>
            <MiniAvatar x={18} y={18} fill="#ff8a8a" ink="#6b0f0f" />
            <text x="46" y="23" textAnchor="middle" fontSize="14" fontWeight="800" fill="#111111" fontFamily={FONT}>VS</text>
            <MiniAvatar x={74} y={18} fill="#dbeafe" ink="#12203a" />
          </svg>
          <p className="lobby-howto-stake-title" style={{ color: '#053d14' }}>2 · Duel</p>
          <p className="lobby-howto-stake-line inline-flex items-center justify-center gap-1" style={{ color: '#6b0f0f' }}>
            Loser <TvHeart size={22} /> -1
          </p>
        </div>
        <div className="lobby-howto-stake" style={{ background: '#FEF2F2' }}>
          <svg width="92" height="36" viewBox="0 0 92 36" aria-hidden>
            <MiniAvatar x={18} y={18} fill="#ff8a8a" ink="#6b0f0f" />
            <MiniAvatar x={46} y={18} fill="#dbeafe" ink="#12203a" />
            <MiniAvatar x={74} y={18} fill="#ffc107" ink="#5c2200" />
          </svg>
          <p className="lobby-howto-stake-title" style={{ color: '#6b0f0f' }}>3+ · Brawl</p>
          <p className="lobby-howto-stake-line inline-flex items-center justify-center gap-1" style={{ color: '#6b0f0f' }}>
            Wrong / last <TvHeart size={22} /> -1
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
        <span className="rounded-2xl px-4 py-2 text-xl font-extrabold" style={{ background: '#ff8a8a', color: '#6b0f0f' }}>1 hidden Murderer · 4+ players</span>
        <span className="rounded-2xl px-4 py-2 text-xl font-extrabold" style={{ background: '#3ddc64', color: '#053d14' }}>Everyone else Survivors</span>
        <span className="rounded-2xl px-4 py-2 text-body font-extrabold" style={{ background: '#ede9fe', color: '#5b21b6' }}>8+ players: Recruit at 4 lives</span>
      </div>
      <svg viewBox="0 0 640 168" className="mx-auto mt-3 h-auto w-full max-w-[860px]" role="img" aria-label="Sharing a hex lets the Murderer poison a neighbour. Damage lands next round. Survivors get a clue.">
        <polygon points={hexPoints(78, 78, 46)} fill="#3DDC64" stroke="#16A34A" strokeWidth="3" />
        <MiniAvatar x={64} y={84} fill="#ff8a8a" ink="#6b0f0f" />
        <MiniAvatar x={92} y={84} fill="#dbeafe" ink="#12203a" />
        <text x="78" y="148" textAnchor="middle" fontSize="16" fontWeight="800" fill="#111111" fontFamily={FONT}>Same hex</text>
        <g transform="translate(148, 66)">
          <PoisonDrop size={28} />
        </g>
        <path d="M188 78h46" stroke="#111111" strokeWidth="3" />
        <path d="M226 70 240 78 226 86" fill="none" stroke="#111111" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="252" y="36" width="168" height="84" rx="16" fill="#fff" stroke="#111111" strokeWidth="2" />
        <text x="336" y="68" textAnchor="middle" fontSize="18" fontWeight="800" fill="#111111" fontFamily={FONT}>Next round</text>
        <g transform="translate(292, 96)">
          <path d="M0 12S-10 6-10-.6C-10-3.8-7.6-6.2-4.6-6.2c1.8 0 3.2.8 4.6 2.2 1.4-1.4 2.8-2.2 4.6-2.2 3 0 5.4 2.4 5.4 5.6C10.8 6 0 12 0 12Z" fill="#e11d48" />
        </g>
        <text x="312" y="104" fontSize="22" fontWeight="800" fill="#6b0f0f" fontFamily={FONT}>-1 heart</text>
        <path d="M432 78h36" stroke="#111111" strokeWidth="3" />
        <path d="M460 70 474 78 460 86" fill="none" stroke="#111111" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="484" y="36" width="140" height="84" rx="16" fill="#fff" stroke="#111111" strokeWidth="2" />
        <g transform="translate(498, 58)" color="#3f3f46">
          <EyeIcon size={22} />
        </g>
        <text x="556" y="74" textAnchor="middle" fontSize="18" fontWeight="800" fill="#111111" fontFamily={FONT}>Clue</text>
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
        <div className="lobby-howto-stake" style={{ background: '#3ddc64' }}>
          <p className="lobby-howto-stake-title" style={{ color: '#053d14' }}>Right guess</p>
          <p className="lobby-howto-stake-line inline-flex items-center justify-center gap-2" style={{ color: '#053d14' }}>
            Murderer <TvHeart size={26} /> -1
          </p>
          <p className="lobby-howto-stake-line inline-flex items-center justify-center gap-2" style={{ color: '#053d14' }}>
            You <TvHeart size={26} /> +1
          </p>
        </div>
        <div className="lobby-howto-stake" style={{ background: '#ff8a8a' }}>
          <p className="lobby-howto-stake-title" style={{ color: '#6b0f0f' }}>Wrong guess</p>
          <p className="lobby-howto-stake-line inline-flex items-center justify-center gap-2" style={{ color: '#6b0f0f' }}>
            You <TvHeart size={26} /> -1
          </p>
          <p className="lobby-howto-stake-line" style={{ color: '#6b0f0f' }}>Shield cannot block</p>
        </div>
      </div>
    </div>
  );
}

export function LobbyRoundUpInfographic() {
  return (
    <div className="lobby-howto-panel" aria-label="Mass Brawl mystery boxes">
      <p className="lobby-howto-caption text-center">Two Mass Brawl boxes per match</p>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
        <span className="rounded-2xl px-4 py-2 text-xl font-extrabold" style={{ background: '#d8b4fe', color: '#2e1065' }}>Mass Brawl</span>
        <span className="rounded-2xl px-4 py-2 text-body font-extrabold" style={{ background: '#ffc107', color: '#5c2200' }}>Empty hex, not centre</span>
      </div>
      <p className="lobby-howto-caption mt-4 text-center">Stepper sits out. Everyone else brawls at the centre.</p>
    </div>
  );
}
