import { useEffect, useRef, useState } from 'react';
import type { PlayerPrompt } from '@shared/types';
import { socket } from '../lib/socket';

export default function MiniGameView({ prompt }: { prompt: PlayerPrompt }) {
  const game = prompt.miniGame;
  if (!game) return null;
  if (game.kind === 'precision') return <PrecisionStop gameId={game.id} edge={game.edgeActive} remainingMs={game.remainingMs} durationMs={game.durationMs} />;
  if (game.kind === 'trivia') return <TriviaGame gameId={game.id} trivia={game.trivia!} remainingMs={game.remainingMs} durationMs={game.durationMs} />;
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
  trivia: { prompt: string; options: string[] };
  remainingMs: number;
  durationMs: number;
}) {
  const started = useRef(performance.now());
  const alreadyElapsed = Math.max(0, durationMs - remainingMs);
  const [picked, setPicked] = useState<number | null>(null);
  const choose = (index: number) => {
    if (picked !== null) return;
    setPicked(index);
    socket.emit('player:minigame', { gameId, triviaIndex: index, elapsedMs: alreadyElapsed + (performance.now() - started.current) });
  };
  return (
    <section className="card space-y-4 p-5">
      <h2 className="text-heading">Trivia</h2>
      <p className="text-body">{trivia.prompt}</p>
      <div className="grid gap-2">
        {trivia.options.map((opt, i) => (
          <button
            key={opt}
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
