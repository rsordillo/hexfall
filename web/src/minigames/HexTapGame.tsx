import { useEffect, useRef, useState } from 'react';
import type { PlayerPrompt } from '@shared/types';
import { roundMs } from '@shared/ms';
import { HEX_TAP_MS } from '@shared/gameRules';
import {
  hexTapBeatAt,
  hexTapFeedbackMs,
  hexTapHeatColor,
  hexTapLiveBeat,
  hexTapPlayElapsed,
  hexTapTempo,
  type HexTapTempo,
} from '@shared/tap';
import { BombIcon, StarIcon } from '../components/Icons';
import { socket } from '../lib/socket';
import { gameSounds } from '../lib/gameSounds';
import { tapPressHandlers } from './tapPress';
import { MinigameDiagram } from '../components/GameVisuals';
import { isClientPaused } from '../lib/pauseClock';

const HEX_TAP_PLAY_MS = HEX_TAP_MS;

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
  'Starts slow, then speeds up',
  'Highest score wins',
] as const;

type HexTapState = NonNullable<PlayerPrompt['miniGame']>['hexTap'];
type BeatKind = 'gold' | 'bomb';
type LitTone = BeatKind | 'idle';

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

function litTones(
  schedule: NonNullable<HexTapState>['schedule'],
  elapsed: number,
): LitTone[] {
  return HEX_LAYOUT.map(({ hex }) => hexTapBeatAt(schedule, hex, elapsed, 0)?.kind ?? 'idle');
}

function tonesKey(tones: LitTone[]): string {
  return tones.join(',');
}

function tempoChipStyle(tempo: HexTapTempo): { background: string; color: string } {
  if (tempo === 'Easy') return { background: '#3ddc64', color: '#053d14' };
  if (tempo === 'Faster') return { background: '#ffedd5', color: '#9a3412' };
  return { background: '#ff8a8a', color: '#6b0f0f' };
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
  const totalMs = durationMs || HEX_TAP_PLAY_MS;
  const [started, setStarted] = useState(() => sessionStorage.getItem(startKey) === '1' || remainingMs < durationMs);
  const alreadyElapsed = useRef(hexTapPlayElapsed(durationMs, remainingMs));
  const playMs = useRef(Math.max(500, remainingMs || durationMs || HEX_TAP_PLAY_MS));
  const start = useRef(performance.now() - alreadyElapsed.current);
  const [score, setScore] = useState(game.score);
  const [done, setDone] = useState(Boolean(game.locked));
  const [feedback, setFeedback] = useState<{ hex: number; kind: BeatKind; id: number } | null>(null);
  const [tones, setTones] = useState<LitTone[]>(() => litTones(game.schedule, alreadyElapsed.current));
  const [remainLabel, setRemainLabel] = useState(() => Math.max(0, totalMs - alreadyElapsed.current));
  const [tempo, setTempo] = useState<HexTapTempo>(() => hexTapTempo(alreadyElapsed.current));
  const tapped = useRef(new Set<number>());
  const fillRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const tonesRef = useRef(tonesKey(tones));
  const tempoRef = useRef(tempo);
  const startedRef = useRef(started);
  const doneRef = useRef(done);
  const lockedRef = useRef(Boolean(game.locked));
  const scheduleRef = useRef(game.schedule);
  const gameIdRef = useRef(gameId);
  startedRef.current = started;
  doneRef.current = done;
  lockedRef.current = Boolean(game.locked);
  scheduleRef.current = game.schedule;
  gameIdRef.current = gameId;

  useEffect(() => {
    if (game.locked) setScore(game.score);
  }, [game.locked, game.score]);

  useEffect(() => {
    if (!started) return;
    start.current = performance.now() - alreadyElapsed.current;
    let raf = 0;
    let pausedAt = 0;
    let finish = 0;
    const loop = () => {
      if (isClientPaused()) {
        if (!pausedAt) pausedAt = performance.now();
        raf = window.requestAnimationFrame(loop);
        return;
      }
      if (pausedAt) {
        start.current += performance.now() - pausedAt;
        pausedAt = 0;
      }
      const elapsed = performance.now() - start.current;
      const remainMs = Math.max(0, totalMs - elapsed);
      if (fillRef.current) {
        fillRef.current.style.transform = `scaleX(${totalMs > 0 ? remainMs / totalMs : 0})`;
        fillRef.current.style.background = hexTapHeatColor(elapsed);
      }
      if (boardRef.current) {
        boardRef.current.style.setProperty('--hex-tap-pop-ms', `${hexTapFeedbackMs(elapsed)}ms`);
      }
      const nextTones = litTones(scheduleRef.current, elapsed);
      const nextKey = tonesKey(nextTones);
      if (nextKey !== tonesRef.current) {
        tonesRef.current = nextKey;
        setTones(nextTones);
      }
      const nextTempo = hexTapTempo(elapsed);
      if (nextTempo !== tempoRef.current) {
        tempoRef.current = nextTempo;
        setTempo(nextTempo);
      }
      const nextLabel = Math.ceil(remainMs / 1000);
      setRemainLabel((current) => (Math.ceil(current / 1000) === nextLabel ? current : remainMs));
      raf = window.requestAnimationFrame(loop);
    };
    raf = window.requestAnimationFrame(loop);
    const armFinish = (delay: number) => {
      finish = window.setTimeout(() => {
        if (isClientPaused()) {
          armFinish(200);
          return;
        }
        setDone(true);
        socket.emit('player:minigame', { gameId: gameIdRef.current, hexTapDone: true });
      }, delay);
    };
    armFinish(Math.max(0, playMs.current));
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(finish);
    };
  }, [gameId, started, totalMs]);

  const begin = () => {
    sessionStorage.setItem(startKey, '1');
    alreadyElapsed.current = hexTapPlayElapsed(durationMs, remainingMs);
    playMs.current = Math.max(500, remainingMs || durationMs || HEX_TAP_PLAY_MS);
    setTempo(hexTapTempo(alreadyElapsed.current));
    tempoRef.current = hexTapTempo(alreadyElapsed.current);
    setStarted(true);
  };

  const tap = (hex: number) => {
    if (!startedRef.current || doneRef.current || lockedRef.current) return;
    const now = roundMs(performance.now() - start.current);
    const beat = hexTapLiveBeat(scheduleRef.current, hex, now, tapped.current);
    if (!beat || tapped.current.has(beat.id)) return;
    tapped.current.add(beat.id);
    if (beat.kind === 'gold') gameSounds.quickDrawTap();
    else gameSounds.quickDrawPenalty();
    setScore((value) => value + (beat.kind === 'gold' ? 1 : -1));
    setFeedback({ hex, kind: beat.kind, id: beat.id });
    window.setTimeout(() => setFeedback((current) => (current?.id === beat.id ? null : current)), hexTapFeedbackMs(now));
    socket.emit('player:minigame', { gameId: gameIdRef.current, hexTap: hex, elapsedMs: now });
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

  const result = game.resultMessage ?? (done || game.locked ? `Locked · ${score} points` : null);

  return (
    <section className="card space-y-3 p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-heading">Hex Tap</h2>
        <div className="flex items-center gap-2">
          <span className="chip" style={tempoChipStyle(tempo)} aria-label={`Tempo ${tempo}`}>{tempo}</span>
          <span className="chip" style={{ background: '#fef3c7', color: '#92400e' }} data-hex-tap-score={score}>Score {score}</span>
        </div>
      </div>
      <HexTapLegend />
      <div className="hex-tap-timer" aria-label={`${Math.ceil(remainLabel / 1000)} seconds left`}>
        <div
          ref={fillRef}
          className="hex-tap-timer-fill"
          style={{
            transform: `scaleX(${totalMs > 0 ? Math.max(0, totalMs - alreadyElapsed.current) / totalMs : 0})`,
            background: hexTapHeatColor(alreadyElapsed.current),
          }}
        />
      </div>
      <div ref={boardRef} className={`hex-tap-board is-${tempo.toLowerCase()}`} data-hex-tap-board="true">
        {HEX_LAYOUT.map(({ hex, x, y }, index) => {
          const tone = tones[index] ?? 'idle';
          const hit = feedback?.hex === hex ? feedback.kind : null;
          return (
            <span key={hex} className="hex-tap-slot" style={{ left: `${x}%`, top: `${y}%` }}>
              <button
                type="button"
                className={`hex-tap-cell tap-target is-${tone} ${hit === 'gold' ? 'is-pop' : ''} ${hit === 'bomb' ? 'is-shake' : ''}`}
                data-hex-tap-cell={hex}
                data-hex-tap-tone={tone}
                aria-label={tone === 'gold' ? 'Lit hex, tap for plus one' : tone === 'bomb' ? 'Red decoy hex, minus one' : 'Idle hex'}
                {...tapPressHandlers(() => tap(hex))}
              >
                <span className="hex-tap-face" aria-hidden>
                  {tone === 'gold' && <StarIcon size={28} />}
                  {tone === 'bomb' && <BombIcon size={28} />}
                </span>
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
