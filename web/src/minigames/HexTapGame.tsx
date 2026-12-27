import { useEffect, useRef, useState } from 'react';
import type { PlayerPrompt } from '@shared/types';
import { roundMs } from '@shared/ms';
import { hexTapBeatAt, hexTapPlayElapsed } from '@shared/tap';
import { BombIcon, StarIcon } from '../components/Icons';
import { socket } from '../lib/socket';
import { tapPressHandlers } from './tapPress';
import { MinigameDiagram } from '../components/GameVisuals';

const HEX_TAP_PLAY_MS = 10_000;

const HEX_LAYOUT = [
  { hex: 0, x: 50, y: 16 },
  { hex: 1, x: 20, y: 36 },
  { hex: 2, x: 80, y: 36 },
  { hex: 3, x: 50, y: 50 },
  { hex: 4, x: 20, y: 68 },
  { hex: 5, x: 80, y: 68 },
  { hex: 6, x: 50, y: 86 },
];

const HEX_TAP_START_RULES = [
  'Tap lit hexes = +1',
  'Red decoy hexes = -1',
  'Highest score wins',
] as const;

type HexTapState = NonNullable<PlayerPrompt['miniGame']>['hexTap'];
type BeatKind = 'gold' | 'bomb';

function HexTapStartRules({ soloTarget }: { soloTarget?: number | null }) {
  return (
    <ul className="hex-tap-rules" aria-label="Hex Tap rules">
      {HEX_TAP_START_RULES.map((line) => (
        <li key={line}>{line}</li>
      ))}
      {soloTarget != null && <li>Hit {soloTarget} to win</li>}
    </ul>
  );
}

function HexTapLegend() {
  return (
    <p className="hex-tap-reminder" aria-label="Tap lit hexes for plus one. Avoid red decoy hexes for minus one.">
      <span className="hex-tap-legend-gold"><StarIcon size={14} /> Lit +1</span>
      <span aria-hidden>·</span>
      <span className="hex-tap-legend-bomb"><BombIcon size={14} /> Red −1</span>
    </p>
  );
}

export default function HexTapGame({
  gameId,
  state,
  remainingMs,
  durationMs,
  soloTarget,
}: {
  gameId: string;
  state: HexTapState;
  remainingMs: number;
  durationMs: number;
  soloTarget?: number | null;
}) {
  const game = state!;
  const startKey = `hexfall.start.${gameId}`;
  const [started, setStarted] = useState(() => sessionStorage.getItem(startKey) === '1' || remainingMs < durationMs);
  const alreadyElapsed = useRef(hexTapPlayElapsed(durationMs, remainingMs));
  const playMs = useRef(Math.max(500, remainingMs || durationMs || HEX_TAP_PLAY_MS));
  const start = useRef(performance.now() - alreadyElapsed.current);
  const [elapsed, setElapsed] = useState(alreadyElapsed.current);
  const [score, setScore] = useState(game.score);
  const [done, setDone] = useState(Boolean(game.locked));
  const [feedback, setFeedback] = useState<{ hex: number; kind: BeatKind; id: number } | null>(null);
  const tapped = useRef(new Set<number>());

  useEffect(() => {
    setScore(game.score);
  }, [game.score]);

  useEffect(() => {
    if (!started) return;
    start.current = performance.now() - alreadyElapsed.current;
    let raf = 0;
    const loop = () => {
      setElapsed(performance.now() - start.current);
      raf = window.requestAnimationFrame(loop);
    };
    raf = window.requestAnimationFrame(loop);
    const finish = window.setTimeout(() => {
      setDone(true);
      socket.emit('player:minigame', { gameId, hexTapDone: true });
    }, Math.max(0, playMs.current));
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(finish);
    };
  }, [gameId, started]);

  const begin = () => {
    sessionStorage.setItem(startKey, '1');
    alreadyElapsed.current = hexTapPlayElapsed(durationMs, remainingMs);
    playMs.current = Math.max(500, remainingMs || durationMs || HEX_TAP_PLAY_MS);
    setStarted(true);
  };

  const tap = (hex: number) => {
    if (!started || done || game.locked) return;
    const now = roundMs(performance.now() - start.current);
    const beat = hexTapBeatAt(game.schedule, hex, now);
    if (!beat || tapped.current.has(beat.id)) return;
    tapped.current.add(beat.id);
    setScore((value) => value + (beat.kind === 'gold' ? 1 : -1));
    setFeedback({ hex, kind: beat.kind, id: beat.id });
    window.setTimeout(() => setFeedback((current) => (current?.id === beat.id ? null : current)), 520);
    socket.emit('player:minigame', { gameId, hexTap: hex, elapsedMs: now });
  };

  if (!started) {
    return (
      <section className="card space-y-4 p-5">
        <h2 className="text-heading">Hex Tap</h2>
        <MinigameDiagram kind="hex_tap" />
        <HexTapStartRules soloTarget={soloTarget} />
        <button type="button" className="btn btn-primary tap-target w-full" {...tapPressHandlers(begin)}>
          Tap to Start
        </button>
      </section>
    );
  }

  const remainMs = Math.max(0, playMs.current - elapsed);
  const remainPct = playMs.current > 0 ? remainMs / playMs.current : 0;
  const result = game.resultMessage ?? (done || game.locked ? `Locked · ${score} points` : null);

  return (
    <section className="card space-y-3 p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-heading">Hex Tap</h2>
        <span className="chip" style={{ background: '#fef3c7', color: '#92400e' }}>Score {score}</span>
      </div>
      <HexTapLegend />
      <div className="hex-tap-timer" aria-label={`${Math.ceil(remainMs / 1000)} seconds left`}>
        <div className="hex-tap-timer-fill" style={{ width: `${remainPct * 100}%` }} />
      </div>
      <div className="hex-tap-board">
        {HEX_LAYOUT.map(({ hex, x, y }) => {
          const beat = hexTapBeatAt(game.schedule, hex, elapsed);
          const hit = feedback?.hex === hex ? feedback.kind : null;
          const tone = beat?.kind ?? 'idle';
          return (
            <span key={hex} className="hex-tap-slot" style={{ left: `${x}%`, top: `${y}%` }}>
              <button
                type="button"
                className={`hex-tap-cell tap-target is-${tone} ${hit === 'gold' ? 'is-pop' : ''} ${hit === 'bomb' ? 'is-shake' : ''}`}
                aria-label={beat?.kind === 'gold' ? 'Lit hex, tap for plus one' : beat?.kind === 'bomb' ? 'Red decoy hex, minus one' : 'Idle hex'}
                {...tapPressHandlers(() => tap(hex))}
              >
                {tone === 'gold' && <StarIcon size={28} />}
                {tone === 'bomb' && <BombIcon size={28} />}
              </button>
              {hit && <span className={`hex-tap-pop ${hit === 'gold' ? 'is-good' : 'is-bad'}`}>{hit === 'gold' ? '+1' : '−1'}</span>}
            </span>
          );
        })}
      </div>
      {result && <p className="text-body">{result}</p>}
    </section>
  );
}
