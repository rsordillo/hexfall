import { useEffect, useRef, useState } from 'react';
import type { PublicHex, PublicPlayer, TileKind } from '@shared/types';
import { CampIcon, FogIcon, FoodIcon, IronIcon, TrapIcon, WoodIcon } from '../components/Icons';

const SIZE = 46;

export function axialToPixel(q: number, r: number) {
  const x = SIZE * (1.5 * q);
  const y = SIZE * ((Math.sqrt(3) / 2) * q + Math.sqrt(3) * r);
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

const TILE_STYLE: Record<TileKind, { fill: string; ink: string }> = {
  wood: { fill: '#FED7AA', ink: '#9A3412' },
  food: { fill: '#BBF7D0', ink: '#166534' },
  iron: { fill: '#BFDBFE', ink: '#1E3A8A' },
  safe: { fill: '#FEF08A', ink: '#713F12' },
  trap: { fill: '#FECACA', ink: '#991B1B' },
};

function TileGlyph({ tile, x, y, ink }: { tile: TileKind; x: number; y: number; ink: string }) {
  const Icon = tile === 'wood' ? WoodIcon : tile === 'food' ? FoodIcon : tile === 'iron' ? IronIcon : tile === 'trap' ? TrapIcon : CampIcon;
  return (
    <g transform={`translate(${x - 8}, ${y - 18})`} color={ink}>
      <Icon size={16} />
    </g>
  );
}

export default function HexMap({
  map,
  players,
  suddenDeath,
}: {
  map: PublicHex[];
  players: PublicPlayer[];
  suddenDeath: boolean;
}) {
  const width = 640;
  const height = 560;
  const ox = width / 2;
  const oy = height / 2;
  const [tokens, setTokens] = useState<Record<string, { x: number; y: number }>>({});
  const frame = useRef<number>(0);

  useEffect(() => {
    const targets: Record<string, { x: number; y: number }> = {};
    for (const p of players) {
      if (!p.isAlive || p.q === null || p.r === null) continue;
      const { x, y } = axialToPixel(p.q, p.r);
      targets[p.id] = { x: ox + x, y: oy + y };
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setTokens(targets);
      return;
    }
    const start = performance.now();
    const from = { ...tokens };
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 420);
      const eased = 1 - (1 - t) ** 3;
      const next: Record<string, { x: number; y: number }> = {};
      for (const [id, dest] of Object.entries(targets)) {
        const src = from[id] ?? dest;
        next[id] = { x: src.x + (dest.x - src.x) * eased, y: src.y + (dest.y - src.y) * eased };
      }
      setTokens(next);
      if (t < 1) frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame.current);
    // tokens intentionally omitted so animation starts from last drawn positions
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [players, ox, oy]);

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-full w-full">
      {map.map((hex) => {
        const { x, y } = axialToPixel(hex.q, hex.r);
        const cx = ox + x;
        const cy = oy + y;
        const style = hex.revealed && hex.tile ? TILE_STYLE[hex.tile] : null;
        const fill = hex.collapsed ? '#FECACA' : style ? style.fill : '#F4F4F5';
        const ink = hex.collapsed ? '#991B1B' : style ? style.ink : '#A1A1AA';
        const sanctuary = hex.q === 0 && hex.r === 0 && hex.revealed && !hex.collapsed;
        return (
          <g key={`${hex.q},${hex.r}`} className={hex.warning ? 'ring-warn' : undefined}>
            <polygon
              points={hexPoints(cx, cy, SIZE - 3)}
              fill={sanctuary ? '#E9D5FF' : fill}
              stroke={hex.warning ? '#991B1B' : suddenDeath && hex.ring === 0 ? '#5B21B6' : '#E4E4E7'}
              strokeWidth={hex.warning ? 3 : 1.5}
              opacity={hex.collapsed ? 0.7 : 1}
            />
            {hex.collapsed ? (
              <text x={cx} y={cy + 4} textAnchor="middle" fill="#991B1B" fontSize="12" fontFamily="Plus Jakarta Sans">
                ·
              </text>
            ) : hex.revealed && hex.tile ? (
              <TileGlyph tile={hex.tile} x={cx} y={cy} ink={sanctuary ? '#5B21B6' : ink} />
            ) : (
              <g transform={`translate(${cx - 8}, ${cy - 8})`} color="#A1A1AA">
                <FogIcon size={16} />
              </g>
            )}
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
        const pos = tokens[lead.id] ?? (() => {
          const pix = axialToPixel(lead.q!, lead.r!);
          return { x: ox + pix.x, y: oy + pix.y };
        })();
        const visible = group.slice(0, 3);
        const extra = group.length - visible.length;
        return (
          <g key={`${lead.q},${lead.r}`}>
            {visible.map((p, idx) => {
              const oxOff = (idx - (visible.length - 1) / 2) * 13;
              return (
                <g key={p.id} transform={`translate(${pos.x + oxOff}, ${pos.y + 10})`}>
                  <circle r="11" fill="#FFFFFF" stroke="#18181B" strokeWidth="1.5" />
                  <text textAnchor="middle" y="4" fontSize="11">
                    {p.avatar.type === 'emoji' ? p.avatar.value : '🙂'}
                  </text>
                </g>
              );
            })}
            {extra > 0 && (
              <g transform={`translate(${pos.x + 16}, ${pos.y + 22})`}>
                <rect x="-12" y="-8" width="24" height="16" rx="8" fill="#18181B" />
                <text textAnchor="middle" y="4" fontSize="10" fill="#FFFFFF" fontFamily="Plus Jakarta Sans">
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
