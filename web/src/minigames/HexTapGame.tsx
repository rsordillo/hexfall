import { useEffect, useRef, useState } from 'react';
import type { PlayerPrompt } from '@shared/types';
import { BombIcon, StarIcon } from '../components/Icons';
import { socket } from '../lib/socket';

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

type HexTapState = NonNullable<PlayerPrompt['miniGame']>['hexTap'];
type BeatKind = 'gold' | 'bomb';

function HexTapLegend({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return (
      <p className="hex-tap-reminder" aria-label="Gold hexes are plus one, tap them. Red bombs are minus one, avoid them.">
        <span className="hex-tap-legend-gold"><StarIcon size={14} /> Gold +1 TAP</span>
        <span aria-hidden>·</span>
        <span className="hex-tap-legend-bomb"><BombIcon size={14} /> Red −1 AVOID</span>
      </p>
    );
  }
  return (
    <div className="space-y-3">
      <p className="text-body">Tap the glowing gold hexes before they fade. Don't tap the red bombs!</p>
      <div className="grid grid-cols-2 gap-2">
        <div className="hex-tap-legend-card is-gold">
          <span className="hex-tap-mini is-gold"><StarIcon size={22} /></span>
          <span className="text-body">Gold Star</span>
          <span className="text-meta" style={{ textTransform: 'none', letterSpacing: 0 }}>+1 TAP!</span>
        </div>
        <div className="hex-tap-legend-card is-bomb">
          <span className="hex-tap-mini is-bomb"><BombIcon size={22} /></span>
          <span className="text-body">Red Bomb</span>
          <span className="text-meta" style={{ textTransform: 'none', letterSpacing: 0 }}>−1 AVOID!</span>
        </div>
      </div>
    </div>
  );
}

export default function HexTapGame({
  gameId,
  state,
  remainingMs,
  durationMs,
}: {
  gameId: string;
  state: HexTapState;
  remainingMs: number;
  durationMs: number;
}) {
  const game = state!;
  const startKey = `hexfall.start.${gameId}`;
  const [started, setStarted] = useState(() => sessionStorage.getItem(startKey) === '1' || remainingMs < durationMs);
  const start = useRef(performance.now());
  const [elapsed, setElapsed] = useState(Math.max(0, durationMs - remainingMs));
  const [score, setScore] = useState(game.score);
  const [done, setDone] = useState(false);
  const [feedback, setFeedback] = useState<{ hex: number; kind: BeatKind; id: number } | null>(null);
  const tapped = useRef(new Set<number>());

  useEffect(() => {
    if (!started) return;
    start.current = performance.now();
    const id = window.setInterval(() => setElapsed(performance.now() - start.current), 50);
    const finish = window.setTimeout(() => {
      setDone(true);
      socket.emit('player:minigame', { gameId, hexTapDone: true });
    }, HEX_TAP_PLAY_MS);
    return () => {
      window.clearInterval(id);
      window.clearTimeout(finish);
    };
  }, [gameId, started]);

  const begin = () => {
    sessionStorage.setItem(startKey, '1');
    setStarted(true);
  };

  const tap = (hex: number) => {
    if (!started || done) return;
    const now = performance.now() - start.current;
    const beat = game.schedule.find((item) => item.hex === hex && now >= item.startMs && now <= item.endMs);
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
        <HexTapLegend />
        <button type="button" onClick={begin} className="btn btn-primary w-full">
          Tap to Start
        </button>
      </section>
    );
  }

  const remainMs = Math.max(0, HEX_TAP_PLAY_MS - elapsed);
  const remainPct = remainMs / HEX_TAP_PLAY_MS;

  return (
    <section className="card space-y-3 p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-heading">Hex Tap</h2>
        <span className="chip" style={{ background: '#fef3c7', color: '#92400e' }}>Score {score}</span>
      </div>
      <HexTapLegend compact />
      <div className="hex-tap-timer" aria-label={`${Math.ceil(remainMs / 1000)} seconds left`}>
        <div className="hex-tap-timer-fill" style={{ width: `${remainPct * 100}%` }} />
      </div>
      <div className="hex-tap-board">
        {HEX_LAYOUT.map(({ hex, x, y }) => {
          const beat = game.schedule.find((item) => item.hex === hex && elapsed >= item.startMs && elapsed <= item.endMs);
          const hit = feedback?.hex === hex ? feedback.kind : null;
          const tone = beat?.kind ?? 'idle';
          return (
            <span key={hex} className="hex-tap-slot" style={{ left: `${x}%`, top: `${y}%` }}>
              <button
                type="button"
                onClick={() => tap(hex)}
                className={`hex-tap-cell is-${tone} ${hit === 'gold' ? 'is-pop' : ''} ${hit === 'bomb' ? 'is-shake' : ''}`}
                aria-label={beat?.kind === 'gold' ? 'Gold hex, tap' : beat?.kind === 'bomb' ? 'Red bomb, avoid' : 'Idle hex'}
              >
                {tone === 'gold' && <StarIcon size={28} />}
                {tone === 'bomb' && <BombIcon size={28} />}
              </button>
              {hit && <span className={`hex-tap-pop ${hit === 'gold' ? 'is-good' : 'is-bad'}`}>{hit === 'gold' ? '+1' : '−1'}</span>}
            </span>
          );
        })}
      </div>
      {done && <p className="text-body">Locked in · {score} points</p>}
    </section>
  );
}
