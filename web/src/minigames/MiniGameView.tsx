import { useEffect, useRef, useState } from 'react';
import type { AnswerFeedback, PlayerPrompt } from '@shared/types';
import { socket } from '../lib/socket';

const FEEDBACK_MS = 1100;

function toneStyle(tone: AnswerFeedback['tone']) {
  if (tone === 'good') return { background: '#dcfce7', color: '#166534' };
  if (tone === 'close') return { background: '#fef3c7', color: '#92400e' };
  return { background: '#fee2e2', color: '#991b1b' };
}

function AnswerFeedbackCard({ feedback }: { feedback: AnswerFeedback }) {
  return (
    <section className="card space-y-4 p-5">
      <span className="chip" style={toneStyle(feedback.tone)}>{feedback.message}</span>
      {feedback.prompt && <p className="text-body">{feedback.prompt}</p>}
      {feedback.options && (
        <div className="grid gap-2">
          {feedback.options.map((opt, i) => {
            const isCorrect = i === feedback.correctIndex;
            const isPick = i === feedback.pickedIndex;
            const background = isCorrect ? '#bbf7d0' : isPick ? '#fecaca' : '#f4f4f5';
            const color = isCorrect ? '#166534' : isPick ? '#991b1b' : '#18181b';
            return (
              <div key={`${opt}-${i}`} className="btn text-left" style={{ background, color }}>
                {opt}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default function MiniGameView({ prompt }: { prompt: PlayerPrompt }) {
  const game = prompt.miniGame;
  const feedback = game?.answerFeedback;
  const [holdFeedback, setHoldFeedback] = useState(Boolean(feedback));
  const seenSeq = useRef(0);

  useEffect(() => {
    if (!feedback || feedback.seq === seenSeq.current) return;
    seenSeq.current = feedback.seq;
    setHoldFeedback(true);
    if (game?.kind === 'estimate') return;
    const t = window.setTimeout(() => setHoldFeedback(false), FEEDBACK_MS);
    return () => window.clearTimeout(t);
  }, [feedback, game?.kind]);

  if (!game) return null;
  if (feedback && game.kind !== 'estimate' && (holdFeedback || game.locked)) {
    return <AnswerFeedbackCard feedback={feedback} />;
  }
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
  if (game.kind === 'memory') {
    return (
      <MemoryFlash
        gameId={game.id}
        sequence={game.memory?.sequence ?? []}
        flashMs={game.memory?.flashMs ?? 2500}
        remainingMs={game.remainingMs}
        durationMs={game.durationMs}
        feedback={game.answerFeedback}
      />
    );
  }
  if (game.kind === 'math') {
    return <MathSprint gameId={game.id} math={game.math!} remainingMs={game.remainingMs} durationMs={game.durationMs} />;
  }
  if (game.kind === 'higher_lower') {
    return <HigherLower gameId={game.id} question={game.higherLower!} remainingMs={game.remainingMs} durationMs={game.durationMs} />;
  }
  if (game.kind === 'tic_tac_toe') {
    return <TicTacToeGame gameId={game.id} board={game.ticTacToe!} serverNowHint={game.remainingMs} />;
  }
  return <ReactionDuel gameId={game.id} delayMs={game.reactionDelayMs ?? 3000} remainingMs={game.remainingMs} durationMs={game.durationMs} />;
}

function TicTacToeGame({
  gameId,
  board,
}: {
  gameId: string;
  board: NonNullable<PlayerPrompt['miniGame']>['ticTacToe'];
  serverNowHint: number;
}) {
  const ttt = board!;
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(id);
  }, []);
  const seconds = ttt.turnEndsAt ? Math.max(0, Math.ceil((ttt.turnEndsAt - now) / 1000)) : 0;
  const play = (index: number) => {
    if (!ttt.yourTurn || ttt.board[index] || ttt.winner || ttt.draw) return;
    socket.emit('player:minigame', { gameId, tttIndex: index });
  };
  return (
    <section className="card space-y-4 p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-heading">Tic-Tac-Toe</h2>
        <span className="chip" style={{ background: '#e9d5ff', color: '#5b21b6' }}>
          You are {ttt.you}
        </span>
      </div>
      <p className="text-body">
        {ttt.resultMessage ?? (ttt.yourTurn ? `Your turn · ${seconds}s` : `Opponent's turn · ${seconds}s`)}
      </p>
      <div className="grid grid-cols-3 gap-2">
        {ttt.board.map((cell, index) => (
          <button
            key={index}
            type="button"
            disabled={!ttt.yourTurn || Boolean(cell) || Boolean(ttt.winner) || ttt.draw}
            onClick={() => play(index)}
            className="aspect-square rounded-2xl text-display"
            style={{
              background: cell === 'X' ? '#fecaca' : cell === 'O' ? '#bfdbfe' : '#f4f4f5',
              color: cell === 'X' ? '#991b1b' : '#1e3a8a',
            }}
            aria-label={`Square ${index + 1}`}
          >
            {cell ?? ''}
          </button>
        ))}
      </div>
    </section>
  );
}

const MEMORY_COLORS = ['#FED7AA', '#BBF7D0', '#BFDBFE', '#FEF08A', '#E9D5FF', '#FECACA', '#FDE68A', '#A7F3D0', '#C7D2FE'];

function MemoryFlash({
  gameId,
  sequence,
  flashMs,
  remainingMs,
  durationMs,
  feedback,
}: {
  gameId: string;
  sequence: number[];
  flashMs: number;
  remainingMs: number;
  durationMs: number;
  feedback?: AnswerFeedback;
}) {
  const alreadyElapsed = Math.max(0, durationMs - remainingMs);
  const [phase, setPhase] = useState<'flash' | 'input'>(alreadyElapsed >= flashMs ? 'input' : 'flash');
  const [lit, setLit] = useState<number | null>(null);
  const [step, setStep] = useState(0);
  const started = useRef(performance.now());
  const locked = useRef(false);

  useEffect(() => {
    if (phase !== 'flash' || sequence.length === 0) {
      setPhase('input');
      started.current = performance.now();
      return;
    }
    const each = flashMs / sequence.length;
    let i = 0;
    setLit(sequence[0] ?? null);
    const id = window.setInterval(() => {
      i += 1;
      if (i >= sequence.length) {
        window.clearInterval(id);
        setLit(null);
        setPhase('input');
        started.current = performance.now();
        return;
      }
      setLit(sequence[i] ?? null);
    }, each);
    return () => window.clearInterval(id);
  }, [flashMs, phase, sequence]);

  const tap = (tile: number) => {
    if (phase !== 'input' || locked.current) return;
    const next = step + 1;
    setStep(next);
    socket.emit('player:minigame', {
      gameId,
      memoryTap: tile,
      elapsedMs: alreadyElapsed + (performance.now() - started.current),
    });
    if (tile !== sequence[step] || next >= sequence.length) locked.current = true;
  };

  return (
    <section className="card space-y-4 p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-heading">Memory</h2>
        <span className="chip" style={{ background: '#e9d5ff', color: '#5b21b6' }}>
          {phase === 'flash' ? 'Watch' : `${Math.min(step + 1, sequence.length)} / ${sequence.length}`}
        </span>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {MEMORY_COLORS.map((color, tile) => (
          <button
            key={tile}
            type="button"
            disabled={phase !== 'input' || locked.current}
            onClick={() => tap(tile)}
            className="aspect-square rounded-2xl border border-zinc-200"
            style={{
              background:
                feedback?.memoryTap === tile
                  ? feedback.correct
                    ? '#86efac'
                    : '#fca5a5'
                  : lit === tile
                    ? '#16A34A'
                    : color,
              opacity: phase === 'flash' && lit !== tile ? 0.55 : 1,
            }}
            aria-label={`Tile ${tile + 1}`}
          />
        ))}
      </div>
    </section>
  );
}

function MathSprint({
  gameId,
  math,
  remainingMs,
  durationMs,
}: {
  gameId: string;
  math: { id: string; prompt: string; options: string[]; questionNumber: number; questionCount: number };
  remainingMs: number;
  durationMs: number;
}) {
  const started = useRef(performance.now());
  const alreadyElapsed = Math.max(0, durationMs - remainingMs);
  const [picked, setPicked] = useState<number | null>(null);
  useEffect(() => {
    setPicked(null);
    started.current = performance.now();
  }, [math.id, math.questionNumber]);
  const choose = (index: number) => {
    if (picked !== null) return;
    setPicked(index);
    socket.emit('player:minigame', { gameId, mathIndex: index, elapsedMs: alreadyElapsed + (performance.now() - started.current) });
  };
  return (
    <section className="card space-y-4 p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-heading">Math</h2>
        <span className="chip" style={{ background: '#dbeafe', color: '#1e3a8a' }}>
          Q{math.questionNumber} / {math.questionCount}
        </span>
      </div>
      <p className="text-display text-center">{math.prompt}</p>
      <div className="grid grid-cols-2 gap-2">
        {math.options.map((opt, i) => (
          <button key={`${math.id}-${opt}`} onClick={() => choose(i)} className={`btn ${picked === i ? 'btn-primary' : 'btn-ghost'}`}>
            {opt}
          </button>
        ))}
      </div>
    </section>
  );
}

function HigherLower({
  gameId,
  question,
  remainingMs,
  durationMs,
}: {
  gameId: string;
  question: { id: string; prompt: string; left: string; right: string; questionNumber: number; questionCount: number; hint?: string };
  remainingMs: number;
  durationMs: number;
}) {
  const started = useRef(performance.now());
  const alreadyElapsed = Math.max(0, durationMs - remainingMs);
  const [picked, setPicked] = useState<'left' | 'right' | null>(null);
  useEffect(() => {
    setPicked(null);
    started.current = performance.now();
  }, [question.id, question.questionNumber]);
  const choose = (pick: 'left' | 'right') => {
    if (picked !== null) return;
    setPicked(pick);
    socket.emit('player:minigame', {
      gameId,
      higherLowerPick: pick,
      elapsedMs: alreadyElapsed + (performance.now() - started.current),
    });
  };
  return (
    <section className="card space-y-4 p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-heading">Higher or Lower</h2>
        <span className="chip" style={{ background: '#fef08a', color: '#713f12' }}>
          Q{question.questionNumber} / {question.questionCount}
        </span>
      </div>
      <p className="text-body">{question.prompt}</p>
      {question.hint && (
        <p className="text-meta" style={{ textTransform: 'none', letterSpacing: 0 }}>
          Hint: {question.hint}
        </p>
      )}
      <div className="grid gap-2">
        <button
          onClick={() => choose('left')}
          className={`btn py-5 ${picked === 'left' ? 'btn-primary' : 'btn-ghost'}`}
          style={picked === 'left' ? undefined : { background: '#ffedd5', color: '#9a3412' }}
        >
          {question.left}
        </button>
        <button
          onClick={() => choose('right')}
          className={`btn py-5 ${picked === 'right' ? 'btn-primary' : 'btn-ghost'}`}
          style={picked === 'right' ? undefined : { background: '#dbeafe', color: '#1e3a8a' }}
        >
          {question.right}
        </button>
      </div>
    </section>
  );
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
    return <EstimateRevealBar reveal={reveal} feedback={game.answerFeedback} />;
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
  feedback,
}: {
  reveal: NonNullable<NonNullable<PlayerPrompt['miniGame']>['estimateReveal']>;
  feedback?: AnswerFeedback;
}) {
  const guesses = reveal.markers.map((m) => m.guess);
  const min = Math.min(reveal.answer - reveal.tolerance * 3, ...guesses, reveal.answer);
  const max = Math.max(reveal.answer + reveal.tolerance * 3, ...guesses, reveal.answer);
  const span = Math.max(0.001, max - min);
  const pct = (n: number) => `${((n - min) / span) * 100}%`;
  const offBy = Math.abs(reveal.guess - reveal.answer);
  const tone = feedback?.tone ?? (offBy <= reveal.tolerance ? 'good' : offBy <= reveal.tolerance * 2 ? 'close' : 'bad');
  return (
    <section className="card space-y-4 p-5">
      <h2 className="text-heading">Close Enough</h2>
      <span className="chip" style={toneStyle(tone)}>
        {feedback?.message ?? `Answer: ${reveal.answer} ${reveal.unit} — You guessed ${reveal.guess} ${reveal.unit} (off by ${offBy} ${reveal.unit})`}
      </span>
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
