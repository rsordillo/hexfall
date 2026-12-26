import { useEffect, useRef, useState } from 'react';
import type { PlayerPrompt } from '@shared/types';
import { socket } from '../lib/socket';

export default function MiniGameView({ prompt }: { prompt: PlayerPrompt }) {
  const game = prompt.miniGame;
  if (!game) return null;
  if (game.kind === 'precision') return <PrecisionStop gameId={game.id} edge={game.edgeActive} remainingMs={game.remainingMs} durationMs={game.durationMs} />;
  if (game.kind === 'trivia') {
    return (
      <TriviaGame
        gameId={game.id}
        trivia={game.trivia!}
        remainingMs={game.remainingMs}
        durationMs={game.durationMs}
      />
    );
  }
  if (game.kind === 'estimate') {
    return <EstimateGame gameId={game.id} game={game} />;
  }
  if (game.kind === 'blind') return <BlindClock gameId={game.id} remainingMs={game.remainingMs} durationMs={game.durationMs} />;
  return <ReactionDuel gameId={game.id} delayMs={game.reactionDelayMs ?? 3000} remainingMs={game.remainingMs} durationMs={game.durationMs} />;
}

function PrecisionStop({ gameId, edge }: { gameId: string; edge: boolean; remainingMs: number; durationMs: number }) {
  const [pos, setPos] = useState(0);
  const [stopped, setStopped] = useState(false);
  const dir = useRef(1);
  const posRef = useRef(0);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    const loop = (t: number) => {
      const dt = (t - last) / 1000;
      last = t;
      if (!stopped) {
        posRef.current += dir.current * dt * 0.9;
        if (posRef.current >= 1) {
          posRef.current = 1;
          dir.current = -1;
        }
        if (posRef.current <= 0) {
          posRef.current = 0;
          dir.current = 1;
        }
        setPos(posRef.current);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [stopped]);

  const stop = () => {
    if (stopped) return;
    setStopped(true);
    socket.emit('player:minigame', { gameId, precisionPos: posRef.current });
  };

  return (
    <section className="card space-y-4 p-5">
      <h2 className="text-heading">Stop</h2>
      <div className="relative h-10 rounded-full bg-zinc-100">
        <div
          className="absolute top-0 h-10 rounded-full"
          style={{ left: `${50 - (edge ? 16 : 10)}%`, width: `${edge ? 32 : 20}%`, background: '#fef08a' }}
        />
        <div className="absolute top-0 h-10 w-1 bg-zinc-900" style={{ left: `${pos * 100}%` }} />
      </div>
      <button onClick={stop} className="btn btn-primary w-full">
        {stopped ? 'Locked' : 'Stop'}
      </button>
    </section>
  );
}

function TriviaGame({
  gameId,
  trivia,
  remainingMs,
  durationMs,
}: {
  gameId: string;
  trivia: { id: string; prompt: string; options: string[]; questionNumber: number; questionCount: number };
  remainingMs: number;
  durationMs: number;
}) {
  const started = useRef(performance.now());
  const alreadyElapsed = Math.max(0, durationMs - remainingMs);
  const [picked, setPicked] = useState<number | null>(null);
  useEffect(() => {
    setPicked(null);
    started.current = performance.now();
  }, [trivia.id, trivia.questionNumber]);
  const choose = (index: number) => {
    if (picked !== null) return;
    setPicked(index);
    socket.emit('player:minigame', { gameId, triviaIndex: index, elapsedMs: alreadyElapsed + (performance.now() - started.current) });
  };
  return (
    <section className="card space-y-4 p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-heading">Trivia</h2>
        <span className="chip" style={{ background: '#e9d5ff', color: '#5b21b6' }} aria-label={`Question ${trivia.questionNumber} of ${trivia.questionCount}`}>
          Q{trivia.questionNumber} / {trivia.questionCount}
        </span>
      </div>
      <p className="text-body">{trivia.prompt}</p>
      <div className="grid gap-2">
        {trivia.options.map((opt, i) => (
          <button
            key={`${trivia.id}-${opt}`}
            onClick={() => choose(i)}
            className={`btn text-left ${picked === i ? 'btn-primary' : 'btn-ghost'}`}
          >
            {opt}
          </button>
        ))}
      </div>
    </section>
  );
}

function EstimateGame({
  gameId,
  game,
}: {
  gameId: string;
  game: NonNullable<PlayerPrompt['miniGame']>;
}) {
  const estimate = game.estimate!;
  const reveal = game.estimateReveal;
  const [value, setValue] = useState('');
  const submit = () => {
    const guess = Number(value);
    if (!Number.isFinite(guess)) return;
    socket.emit('player:minigame', { gameId, estimateGuess: guess });
  };
  if (reveal) {
    return <EstimateRevealBar reveal={reveal} />;
  }
  return (
    <section className="card space-y-4 p-5">
      <h2 className="text-heading">Close Enough</h2>
      <p className="text-body">{estimate.prompt}</p>
      {game.mode === 'solo' && (
        <p className="text-meta" style={{ textTransform: 'none', letterSpacing: 0 }}>
          Within ±{estimate.tolerance} {estimate.unit}
        </p>
      )}
      {estimate.hint && (
        <p className="text-meta" style={{ textTransform: 'none', letterSpacing: 0 }}>
          Hint: {estimate.hint.low.toFixed(1)}–{estimate.hint.high.toFixed(1)} {estimate.unit}
        </p>
      )}
      <label className="block">
        <span className="text-meta">Your guess</span>
        <div className="mt-2 flex items-center gap-2">
          <input
            inputMode="decimal"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="w-full rounded-2xl border border-zinc-200 bg-white px-4 py-3"
            aria-label="Estimate guess"
          />
          <span className="chip shrink-0" style={{ background: '#f4f4f5', color: '#18181b' }}>{estimate.unit}</span>
        </div>
      </label>
      <button onClick={submit} className="btn btn-primary w-full">
        Submit
      </button>
    </section>
  );
}

function EstimateRevealBar({
  reveal,
}: {
  reveal: NonNullable<NonNullable<PlayerPrompt['miniGame']>['estimateReveal']>;
}) {
  const guesses = reveal.markers.map((m) => m.guess);
  const min = Math.min(reveal.answer - reveal.tolerance * 3, ...guesses, reveal.answer);
  const max = Math.max(reveal.answer + reveal.tolerance * 3, ...guesses, reveal.answer);
  const span = Math.max(0.001, max - min);
  const pct = (n: number) => `${((n - min) / span) * 100}%`;
  return (
    <section className="card space-y-4 p-5">
      <h2 className="text-heading">Close Enough</h2>
      <p className="text-body">
        Answer: {reveal.answer} {reveal.unit}
      </p>
      <div className="estimate-bar relative h-12 rounded-full bg-zinc-100">
        <div
          className="absolute top-2 h-8 rounded-full"
          style={{
            left: pct(reveal.answer - reveal.tolerance),
            width: `${((reveal.tolerance * 2) / span) * 100}%`,
            background: '#bbf7d0',
          }}
        />
        <div className="absolute top-1 h-10 w-0.5 bg-zinc-900" style={{ left: pct(reveal.answer) }} />
        {reveal.markers.map((marker) => (
          <div
            key={marker.id}
            className="absolute top-0 -translate-x-1/2 text-meta"
            style={{ left: pct(marker.guess), textTransform: 'none', letterSpacing: 0 }}
            title={`${marker.name}: ${marker.guess}`}
          >
            ●
          </div>
        ))}
      </div>
      <p className="text-meta" style={{ textTransform: 'none', letterSpacing: 0 }}>
        You guessed {reveal.guess} {reveal.unit}
      </p>
    </section>
  );
}

function BlindClock({ gameId, remainingMs, durationMs }: { gameId: string; remainingMs: number; durationMs: number }) {
  const start = useRef(performance.now());
  const alreadyElapsed = Math.max(0, durationMs - remainingMs);
  const [visible, setVisible] = useState(alreadyElapsed < 1500);
  const [elapsed, setElapsed] = useState(alreadyElapsed);
  const [stopped, setStopped] = useState(false);

  useEffect(() => {
    const hide = window.setTimeout(() => setVisible(false), Math.max(0, 1500 - alreadyElapsed));
    const id = window.setInterval(() => setElapsed(alreadyElapsed + (performance.now() - start.current)), 50);
    return () => {
      window.clearTimeout(hide);
      window.clearInterval(id);
    };
  }, []);

  const stop = () => {
    if (stopped) return;
    setStopped(true);
    socket.emit('player:minigame', { gameId, elapsedMs: alreadyElapsed + (performance.now() - start.current) });
  };

  return (
    <section className="card space-y-4 p-5">
      <h2 className="text-heading">Clock</h2>
      <div className="rounded-2xl bg-zinc-100 py-8 text-center text-display">
        {visible ? `${(elapsed / 1000).toFixed(2)}` : '·'}
      </div>
      <button onClick={stop} className="btn btn-primary w-full">
        {stopped ? 'Locked' : 'Stop'}
      </button>
    </section>
  );
}

function ReactionDuel({ gameId, delayMs, remainingMs, durationMs }: { gameId: string; delayMs: number; remainingMs: number; durationMs: number }) {
  const alreadyElapsed = Math.max(0, durationMs - remainingMs);
  const [green, setGreen] = useState(alreadyElapsed >= delayMs);
  const greenAt = useRef<number | null>(alreadyElapsed >= delayMs ? performance.now() - (alreadyElapsed - delayMs) : null);
  const done = useRef(false);

  useEffect(() => {
    const wait = Math.max(0, delayMs - alreadyElapsed);
    const t = window.setTimeout(() => {
      requestAnimationFrame(() => {
        greenAt.current = performance.now();
        setGreen(true);
      });
    }, wait);
    return () => window.clearTimeout(t);
  }, [delayMs]);

  const tap = () => {
    if (done.current) return;
    done.current = true;
    if (!green || greenAt.current === null) {
      socket.emit('player:minigame', { gameId, falseStart: true, reactionMs: 0 });
      return;
    }
    socket.emit('player:minigame', { gameId, falseStart: false, reactionMs: performance.now() - greenAt.current });
  };

  return (
    <button
      onClick={tap}
      className="flex min-h-[60vh] w-full flex-col items-center justify-center rounded-3xl text-display"
      style={{ background: green ? '#bbf7d0' : '#fecaca', color: green ? '#166534' : '#991b1b' }}
    >
      {green ? 'Go' : 'Wait'}
    </button>
  );
}
