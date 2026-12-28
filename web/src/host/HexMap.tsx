import { memo, useEffect, useId, useRef, useState } from 'react';
import type { Axial, PublicHex, PublicPlayer, TileKind } from '@shared/types';
import { FoodIcon, IronIcon, WoodIcon } from '../components/Icons';
import { prefersReducedMotion } from '../lib/motion';
import { POP } from '../lib/popArt';

const SIZE = 46;
const MOVE_MS = 1000;

function hexPixel(q: number, r: number, ox: number, oy: number, size: number) {
  const { x, y } = axialToPixel(q, r, size);
  return { x: ox + x, y: oy + y };
}

function moved(player: PublicPlayer): boolean {
  return player.prevQ != null && player.prevR != null && player.q != null && player.r != null
    && (player.prevQ !== player.q || player.prevR !== player.r);
}

export function axialToPixel(q: number, r: number, size = SIZE) {
  const x = size * (1.5 * q);
  const y = size * ((Math.sqrt(3) / 2) * q + Math.sqrt(3) * r);
  return { x, y };
}

function hexPoints(cx: number, cy: number, size: number) {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i);
    pts.push(`${cx + size * Math.cos(angle)},${cy + size * Math.sin(angle)}`);
  }
  return pts.join(' ');
}

function sameHex(a: Axial | null | undefined, b: Axial | null | undefined) {
  return Boolean(a && b && a.q === b.q && a.r === b.r);
}

const TILE_STYLE: Record<TileKind, { fill: string; ink: string }> = {
  wood: { fill: POP.woodFill, ink: POP.woodInk },
  food: { fill: POP.foodFill, ink: POP.foodInk },
  iron: { fill: POP.ironFill, ink: POP.ironInk },
};

function TileGlyph({ tile, x, y, ink }: { tile: TileKind; x: number; y: number; ink: string }) {
  const Icon = tile === 'wood' ? WoodIcon : tile === 'food' ? FoodIcon : IronIcon;
  return (
    <g transform={`translate(${x - 8}, ${y - 18})`} color={ink} pointerEvents="none">
      <Icon size={16} />
    </g>
  );
}

function fittedViewBox(size: number) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let q = -2; q <= 2; q++) {
    const rMin = Math.max(-2, -q - 2);
    const rMax = Math.min(2, -q + 2);
    for (let r = rMin; r <= rMax; r++) {
      const { x, y } = axialToPixel(q, r, size);
      minX = Math.min(minX, x - size);
      maxX = Math.max(maxX, x + size);
      minY = Math.min(minY, y - size);
      maxY = Math.max(maxY, y + size);
    }
  }
  const pad = 10;
  return {
    x: minX - pad,
    y: minY - pad,
    w: maxX - minX + pad * 2,
    h: maxY - minY + pad * 2,
    ox: 0,
    oy: 0,
  };
}

function HexMap({
  map,
  players,
  suddenDeath,
  fit = false,
  fill = false,
  interactive = false,
  here = null,
  legalMoves = [],
  selected = null,
  onHexTap,
  youId = null,
}: {
  map: PublicHex[];
  players: PublicPlayer[];
  suddenDeath: boolean;
  fit?: boolean;
  fill?: boolean;
  interactive?: boolean;
  here?: Axial | null;
  legalMoves?: Axial[];
  selected?: Axial | null;
  onHexTap?: (hex: Axial) => void;
  youId?: string | null;
}) {
  const reactId = useId().replace(/:/g, '');
  const size = SIZE;
  const fitted = fit ? fittedViewBox(size) : null;
  const width = fitted ? fitted.w : 640;
  const height = fitted ? fitted.h : 560;
  const ox = fitted ? fitted.ox : width / 2;
  const oy = fitted ? fitted.oy : height / 2;
  const viewBox = fitted ? `${fitted.x} ${fitted.y} ${fitted.w} ${fitted.h}` : `0 0 ${width} ${height}`;
  const [tokens, setTokens] = useState<Record<string, { x: number; y: number }>>({});
  const [fallingKeys, setFallingKeys] = useState<Set<string>>(new Set());
  const frame = useRef<number>(0);
  const prevCollapsed = useRef<Set<string>>(new Set());
  const primedCollapse = useRef(false);
  const legalKeys = new Set(legalMoves.map((h) => `${h.q},${h.r}`));
  const moveKey = players
    .map((p) => `${p.id}:${p.isAlive ? 1 : 0}:${p.prevQ ?? ''},${p.prevR ?? ''}->${p.q ?? ''},${p.r ?? ''}`)
    .join('|');

  useEffect(() => {
    const reduced = prefersReducedMotion();
    const starts: Record<string, { x: number; y: number }> = {};
    const targets: Record<string, { x: number; y: number }> = {};
    for (const p of players) {
      if (!p.isAlive || p.q === null || p.r === null) continue;
      targets[p.id] = hexPixel(p.q, p.r, ox, oy, size);
      starts[p.id] = moved(p) && p.prevQ != null && p.prevR != null
        ? hexPixel(p.prevQ, p.prevR, ox, oy, size)
        : targets[p.id]!;
    }
    const stationary = Object.keys(targets).every((id) => {
      const src = starts[id];
      const dest = targets[id];
      return Boolean(src && dest && src.x === dest.x && src.y === dest.y);
    });
    if (reduced || stationary) {
      setTokens(targets);
      return;
    }
    setTokens(starts);
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / MOVE_MS);
      const eased = 1 - (1 - t) ** 3;
      const hop = Math.sin(Math.PI * t) * 16;
      const next: Record<string, { x: number; y: number }> = {};
      for (const [id, dest] of Object.entries(targets)) {
        const src = starts[id] ?? dest;
        next[id] = { x: src.x + (dest.x - src.x) * eased, y: src.y + (dest.y - src.y) * eased - hop };
      }
      setTokens(next);
      if (t < 1) frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
    const onVis = () => {
      if (document.visibilityState === 'hidden') cancelAnimationFrame(frame.current);
      else if (performance.now() - start < MOVE_MS) frame.current = requestAnimationFrame(tick);
      else setTokens(targets);
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelAnimationFrame(frame.current);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [moveKey, ox, oy, size]);

  useEffect(() => {
    const next = new Set(map.filter((hex) => hex.collapsed).map((hex) => `${hex.q},${hex.r}`));
    if (!primedCollapse.current) {
      primedCollapse.current = true;
      prevCollapsed.current = next;
      return;
    }
    const newly = [...next].filter((key) => !prevCollapsed.current.has(key));
    prevCollapsed.current = next;
    if (!newly.length || prefersReducedMotion()) return;
    setFallingKeys(new Set(newly));
    const timer = window.setTimeout(() => setFallingKeys(new Set()), 920);
    return () => window.clearTimeout(timer);
  }, [map]);

  const herePix = here ? axialToPixel(here.q, here.r, size) : null;
  const selectedPix = selected ? axialToPixel(selected.q, selected.r, size) : null;

  return (
    <svg
      viewBox={viewBox}
      className={`${fit && !fill ? 'h-auto w-full' : 'h-full w-full max-h-full max-w-full'} hex-map-svg`}
      preserveAspectRatio="xMidYMid meet"
      role={interactive ? 'group' : undefined}
      aria-label={interactive ? 'Move map' : 'Hex map'}
    >
      {map.map((hex) => {
        const { x, y } = axialToPixel(hex.q, hex.r, size);
        const cx = ox + x;
        const cy = oy + y;
        const style = hex.tile ? TILE_STYLE[hex.tile] : null;
        const fill = hex.collapsed ? POP.emptyFill : style ? style.fill : POP.emptyFill;
        const ink = hex.collapsed ? POP.emptyInk : style ? style.ink : POP.emptyInk;
        const isHere = sameHex(here, hex);
        const isLegal = legalKeys.has(`${hex.q},${hex.r}`);
        const isSelected = sameHex(selected, hex);
        const canTap = interactive && isLegal && !hex.collapsed;
        const cracking = Boolean(hex.cracking || hex.warning) && !hex.collapsed;
        const showYou = Boolean(here) && isHere && !hex.collapsed;
        const stroke = cracking
          ? '#E11D2E'
          : isSelected
            ? '#111111'
            : hex.collapsed
              ? '#6B7280'
              : isLegal && interactive
                ? '#111111'
                : suddenDeath && hex.ring === 0
                  ? '#6D28D9'
                  : '#111111';
        const strokeWidth = cracking ? 3.6 : isSelected ? 3.6 : isLegal && interactive ? 2.8 : 2.6;
        const unreachable = interactive && !hex.collapsed && !isLegal;
        return (
          <g
            key={`${hex.q},${hex.r}`}
            data-hex={`${hex.q},${hex.r}`}
            data-cracking={cracking ? 'true' : undefined}
            data-here={showYou ? 'true' : undefined}
            data-round-up={hex.roundUp && !hex.collapsed ? 'true' : undefined}
            className={`${cracking ? 'hex-cracking' : ''} ${hex.roundUp && !hex.collapsed ? 'hex-roundup' : ''} ${fallingKeys.has(`${hex.q},${hex.r}`) ? 'hex-falling' : ''} ${canTap ? 'hex-tappable' : ''} ${canTap && !isHere && !cracking ? 'hex-legal' : ''}`.trim()}
            opacity={hex.collapsed ? 0.55 : unreachable ? 0.6 : 1}
            role={canTap ? 'button' : undefined}
            tabIndex={canTap ? 0 : undefined}
            aria-label={canTap ? (isHere ? 'Stay on your hex' : `Move to hex ${hex.q},${hex.r}`) : undefined}
            aria-pressed={canTap ? isSelected : undefined}
            onPointerDown={
              canTap
                ? (event) => {
                    if (event.pointerType === 'mouse' && event.button !== 0) return;
                    event.preventDefault();
                    onHexTap?.({ q: hex.q, r: hex.r });
                  }
                : undefined
            }
            onClick={
              canTap
                ? (event) => {
                    if (event.detail !== 0) return;
                    onHexTap?.({ q: hex.q, r: hex.r });
                  }
                : undefined
            }
            onKeyDown={
              canTap
                ? (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onHexTap?.({ q: hex.q, r: hex.r });
                    }
                  }
                : undefined
            }
            style={{ cursor: canTap ? 'pointer' : 'default' }}
          >
            <polygon
              className="hex-hit"
              points={hexPoints(cx, cy, size + 2)}
              fill="transparent"
              stroke="none"
            />
            <polygon
              className="hex-face"
              points={hexPoints(cx, cy, size - 3)}
              fill={fill}
              stroke={stroke}
              strokeWidth={strokeWidth}
              strokeLinejoin="round"
            />
            {hex.collapsed ? (
              <text x={cx} y={cy + 4} textAnchor="middle" fill={POP.emptyInk} fontSize="12" fontFamily={POP.fontBody}>
                ·
              </text>
            ) : hex.tile ? (
              <TileGlyph tile={hex.tile} x={cx} y={cy} ink={ink} />
            ) : null}
            <text
              x={cx}
              y={cy + size - 16}
              textAnchor="middle"
              fill={hex.collapsed ? POP.emptyInk : '#111111'}
              fontSize="10"
              fontWeight="700"
              fontFamily={POP.fontBody}
              pointerEvents="none"
            >
              {hex.label}
            </text>
            {cracking && (
              <g transform={`translate(${cx + 13}, ${cy - 15})`} pointerEvents="none" aria-hidden>
                <circle r="8" fill="#FEF2F2" stroke="#DC2626" strokeWidth="1.4" />
                <path d="M-2.6 -3.2 0.2 -0.4 -1.6 0.6 2.4 3.4" fill="none" stroke="#DC2626" strokeWidth="1.5" strokeLinecap="round" />
              </g>
            )}
            {hex.roundUp && !hex.collapsed && (
              <g className="hex-roundup-mark" transform={`translate(${cx}, ${cy - 2})`} pointerEvents="none" data-round-up="true">
                <rect x="-28" y="-18" width="56" height="16" rx="4" fill="#7c3aed" stroke="#111" strokeWidth="1.6" />
                <text textAnchor="middle" y="-6.5" fontSize="7" fontWeight="800" fill="#FFFFFF" fontFamily={POP.fontBody}>
                  Mass Brawl
                </text>
              </g>
            )}
            {isSelected && (
              <g transform={`translate(${cx + 14}, ${cy - 16})`} pointerEvents="none">
                <circle r="8" fill="#111111" />
                <path d="M-3.2 0.2  -1 2.4  3.4 -2.4" fill="none" stroke="#FFFFFF" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
              </g>
            )}
            {showYou && (
              <>
                <polygon
                  className="hex-you-ring"
                  points={hexPoints(cx, cy, size + 1.5)}
                  fill="none"
                  stroke="#16A34A"
                  strokeWidth="3.4"
                  aria-hidden
                />
                <g className="hex-you-pill" transform={`translate(${cx}, ${cy - size + 11})`} aria-hidden>
                  <rect x="-12" y="-6.5" width="24" height="13" rx="3" fill="#111111" />
                  <text textAnchor="middle" y="3.2" fontSize="7.5" fontWeight="800" fill="#FFE14A" fontFamily={POP.fontBody}>
                    YOU
                  </text>
                </g>
              </>
            )}
          </g>
        );
      })}
      {interactive && herePix && selectedPix && !sameHex(here, selected) && (
        <g pointerEvents="none">
          <line
            x1={ox + herePix.x}
            y1={oy + herePix.y}
            x2={ox + selectedPix.x}
            y2={oy + selectedPix.y}
            stroke="#111111"
            strokeWidth="2"
            strokeDasharray="4 4"
            opacity="0.7"
          />
        </g>
      )}
      {players.filter((p) => p.isAlive && moved(p)).map((p) => {
        const from = hexPixel(p.prevQ!, p.prevR!, ox, oy, size);
        const to = hexPixel(p.q!, p.r!, ox, oy, size);
        return (
          <g key={`trail-${p.id}`} pointerEvents="none" data-move-trail={`${p.prevQ},${p.prevR}->${p.q},${p.r}`}>
            <line
              className="hex-move-trail"
              x1={from.x}
              y1={from.y + 10}
              x2={to.x}
              y2={to.y + 10}
            />
          </g>
        );
      })}
      {Object.values(
        players
          .filter((p) => p.isAlive && p.q !== null && p.r !== null)
          .reduce<Record<string, PublicPlayer[]>>((acc, p) => {
            const key = `${p.q},${p.r}`;
            acc[key] = acc[key] ?? [];
            acc[key]!.push(p);
            return acc;
          }, {}),
      ).map((group) => {
        const lead = group[0]!;
        const visible = group.slice(0, 3);
        const extra = group.length - visible.length;
        const dest = hexPixel(lead.q!, lead.r!, ox, oy, size);
        return (
          <g key={`${lead.q},${lead.r}`} pointerEvents="none">
            {visible.map((p, idx) => {
              const isYou = Boolean(youId) && p.id === youId;
              const scale = youId ? (isYou ? 1.5 : 0.78) : 1;
              const radius = 11 * scale;
              const oxOff = (idx - (visible.length - 1) / 2) * (13 * (youId ? 1.15 : 1));
              const clipId = `av-${reactId}-${p.id}`;
              const pos = tokens[p.id] ?? dest;
              return (
                <g
                  key={p.id}
                  data-you-avatar={isYou ? 'true' : undefined}
                  data-player-token={p.id}
                  transform={`translate(${pos.x + oxOff}, ${pos.y + 10})`}
                  style={undefined}
                >
                  {p.avatar.type === 'photo' ? (
                    <>
                      <defs>
                        <clipPath id={clipId}>
                          <circle r={radius - 1} />
                        </clipPath>
                      </defs>
                      <circle r={radius} fill="#FFF6D8" stroke={isYou ? '#FFE14A' : '#111111'} strokeWidth={isYou ? 3.4 : 2.2} />
                      <image
                        href={p.avatar.dataUrl}
                        x={-(radius - 1)}
                        y={-(radius - 1)}
                        width={(radius - 1) * 2}
                        height={(radius - 1) * 2}
                        clipPath={`url(#${clipId})`}
                        preserveAspectRatio="xMidYMid slice"
                      />
                    </>
                  ) : (
                    <>
                      <circle r={radius} fill="#FFF6D8" stroke={isYou ? '#FFE14A' : '#111111'} strokeWidth={isYou ? 3.4 : 2.2} />
                      <text textAnchor="middle" y={4 * scale} fontSize={11 * scale}>
                        {p.avatar.value}
                      </text>
                    </>
                  )}
                </g>
              );
            })}
            {extra > 0 && (
              <g transform={`translate(${dest.x + 16}, ${dest.y + 22})`}>
                <rect x="-12" y="-8" width="24" height="16" rx="4" fill="#111111" />
                <text textAnchor="middle" y="4" fontSize="10" fill="#FFE14A" fontFamily={POP.fontBody}>
                  +{extra}
                </text>
              </g>
            )}
          </g>
        );
      })}
    </svg>
  );
}

function sameAvatar(a: PublicPlayer['avatar'], b: PublicPlayer['avatar']): boolean {
  if (a.type !== b.type) return false;
  if (a.type === 'emoji' && b.type === 'emoji') return a.value === b.value;
  if (a.type === 'photo' && b.type === 'photo') return a.dataUrl === b.dataUrl;
  return false;
}

function hexMapPropsEqual(
  prev: Parameters<typeof HexMap>[0],
  next: Parameters<typeof HexMap>[0],
): boolean {
  if (
    prev.suddenDeath !== next.suddenDeath
    || prev.fit !== next.fit
    || prev.fill !== next.fill
    || prev.interactive !== next.interactive
    || prev.youId !== next.youId
    || prev.onHexTap !== next.onHexTap
    || prev.here?.q !== next.here?.q
    || prev.here?.r !== next.here?.r
    || prev.selected?.q !== next.selected?.q
    || prev.selected?.r !== next.selected?.r
  ) {
    return false;
  }
  if (prev.map.length !== next.map.length || prev.players.length !== next.players.length) return false;
  if ((prev.legalMoves?.length ?? 0) !== (next.legalMoves?.length ?? 0)) return false;
  for (let i = 0; i < prev.map.length; i++) {
    const a = prev.map[i]!;
    const b = next.map[i]!;
    if (
      a.q !== b.q || a.r !== b.r || a.collapsed !== b.collapsed || a.cracking !== b.cracking
      || a.warning !== b.warning || a.tile !== b.tile
      || a.label !== b.label
      || Boolean(a.roundUp) !== Boolean(b.roundUp)
    ) {
      return false;
    }
  }
  for (let i = 0; i < prev.players.length; i++) {
    const a = prev.players[i]!;
    const b = next.players[i]!;
    if (
      a.id !== b.id || a.isAlive !== b.isAlive || a.q !== b.q || a.r !== b.r
      || a.prevQ !== b.prevQ || a.prevR !== b.prevR || !sameAvatar(a.avatar, b.avatar)
    ) {
      return false;
    }
  }
  const prevMoves = prev.legalMoves ?? [];
  const nextMoves = next.legalMoves ?? [];
  for (let i = 0; i < prevMoves.length; i++) {
    if (prevMoves[i]!.q !== nextMoves[i]!.q || prevMoves[i]!.r !== nextMoves[i]!.r) return false;
  }
  return true;
}

export default memo(HexMap, hexMapPropsEqual);
