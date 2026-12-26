import { useEffect, useRef, useState } from 'react';
import type { PlayerPrompt } from '@shared/types';

type Result = { triviaIndex: number; elapsedMs: number } | { noShow: true };

export default function MiniGameView({ game, canAct, missed, resumed, onSubmit }: {
  game: NonNullable<PlayerPrompt['miniGame']>;
  canAct: boolean;
  missed: boolean;
  resumed: number;
  onSubmit: (result: Result) => void;
}) {
  const started = useRef(performance.now());
  const heading = useRef<HTMLHeadingElement>(null);
  const attempted = useRef<Result | null>(null);
  const lastResume = useRef(resumed);
  const [picked, setPicked] = useState<number | null>(null);
  const [interrupted, setInterrupted] = useState(document.hidden);
  const noShow = missed || interrupted;

  useEffect(() => {
    heading.current?.focus();
    const onVisibility = () => {
      if (document.hidden && !attempted.current) setInterrupted(true);
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  useEffect(() => {
    if (!canAct) return;
    if (resumed !== lastResume.current) {
      lastResume.current = resumed;
      if (attempted.current) {
        onSubmit(attempted.current);
        return;
      }
    }
    if (noShow && !attempted.current) {
      attempted.current = { noShow: true };
      onSubmit(attempted.current);
    }
  }, [canAct, noShow, onSubmit, resumed]);

  const choose = (index: number) => {
    if (attempted.current || !canAct || noShow || document.hidden) return;
    setPicked(index);
    attempted.current = { triviaIndex: index, elapsedMs: performance.now() - started.current };
    onSubmit(attempted.current);
  };

  return (
    <section className="card space-y-4 p-5">
      <h2 ref={heading} tabIndex={-1} className="text-heading">Trivia</h2>
      {noShow ? <p role="status">Missed this game. Watch the board.</p> : (
        <>
          <p className="text-body">{game.trivia?.prompt}</p>
          <div className="grid gap-2">
            {game.trivia?.options.map((option, i) => (
              <button key={i} onClick={() => choose(i)} disabled={!canAct || picked !== null}
                className={`btn text-left ${picked === i ? 'btn-primary' : 'btn-ghost'}`}>
                {option}
              </button>
            ))}
          </div>
          {picked !== null && <p role="status">Saving answer…</p>}
        </>
      )}
    </section>
  );
}
