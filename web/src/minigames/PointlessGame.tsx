import { useEffect, useMemo, useRef, useState } from 'react';
import type { PlayerPrompt } from '@shared/types';
import { GAME_RULES, GAME_TITLES } from '@shared/gameRules';
import { matchPointlessInput } from '@shared/pointless';
import { socket } from '../lib/socket';
import { gameSounds } from '../lib/gameSounds';
import { useUnlockUnconfirmed } from '../lib/useUnlockOnError';
import { useKeyboardInset } from '../hooks/useKeyboardInset';

export default function PointlessGame({
  gameId,
  game,
  serverNow,
}: {
  gameId: string;
  game: NonNullable<PlayerPrompt['miniGame']>;
  serverNow: number;
}) {
  const pointless = game.pointless;
  const locked = Boolean(game.locked || pointless?.locked);
  const [value, setValue] = useState(pointless?.draft ?? '');
  const [pending, setPending] = useState(false);
  const [suggestion, setSuggestion] = useState<string | null>(null);
  const keyboardInset = useKeyboardInset();
  const clock = useRef({ serverNow, at: performance.now() });
  if (clock.current.serverNow !== serverNow) clock.current = { serverNow, at: performance.now() };
  const [now, setNow] = useState(serverNow);
  const submittedTimeout = useRef(false);
  useUnlockUnconfirmed(locked, () => setPending(false));

  useEffect(() => {
    const id = window.setInterval(() => setNow(clock.current.serverNow + (performance.now() - clock.current.at)), 200);
    return () => window.clearInterval(id);
  }, []);

  const endsAt = game.playStartsAt + game.durationMs;
  const remainMs = Math.max(0, endsAt - now);
  const seconds = Math.ceil(remainMs / 1000);

  const category = useMemo(() => ({
    answers: (pointless?.matchPool ?? pointless?.domain ?? []).map((canonical) => ({
      canonical,
      aliases: [] as string[],
      score: 0,
      wiki: canonical,
      views: 0,
    })),
    domain: pointless?.matchPool ?? pointless?.domain ?? [],
  }), [pointless?.domain, pointless?.matchPool]);

  useEffect(() => {
    if (locked) return;
    const handle = window.setTimeout(() => {
      socket.emit('player:minigame', { gameId, pointlessDraft: value });
    }, 350);
    return () => window.clearTimeout(handle);
  }, [gameId, locked, value]);

  const lockIn = (answer: string, accept?: string) => {
    if (locked || pending) return;
    setPending(true);
    gameSounds.pickup();
    socket.emit('player:minigame', { gameId, pointlessAnswer: answer, pointlessAccept: accept });
  };

  const submit = () => {
    const typed = value.trim();
    if (!typed || locked || pending) return;
    const match = matchPointlessInput(typed, category);
    if (match.kind === 'exact') {
      lockIn(typed);
      return;
    }
    if (match.kind === 'suggest') {
      setSuggestion(match.suggestion);
      return;
    }
    lockIn(typed);
  };

  useEffect(() => {
    if (locked || submittedTimeout.current) return;
    if (remainMs > 0) return;
    submittedTimeout.current = true;
    const typed = value.trim();
    if (!typed) return;
    const match = matchPointlessInput(typed, category);
    if (match.kind === 'suggest' || suggestion) {
      lockIn(typed, suggestion ?? (match.kind === 'suggest' ? match.suggestion : undefined));
    } else {
      lockIn(typed);
    }
  }, [locked, remainMs, suggestion, value]);

  if (!pointless) {
    return (
      <section className="card space-y-3 p-5">
        <h2 className="text-heading">{GAME_TITLES.pointless}</h2>
        <p className="text-body">Loading…</p>
      </section>
    );
  }

  if (pointless.revealed) {
    const you = pointless.you;
    return (
      <section className="card space-y-3 p-5" data-pointless-phone="reveal">
        <h2 className="text-heading">{GAME_TITLES.pointless}</h2>
        <p className="text-body">{pointless.prompt}</p>
        {you && (
          <p className="rounded-2xl px-4 py-3 text-body font-semibold" style={{ background: you.score === 0 && you.valid ? '#ffc107' : '#efe6c8' }}>
            {you.correctedFrom ? `${you.correctedFrom} → ${you.display}` : you.display} · {you.score}
            {you.score === 0 && you.valid ? ' · OBSCURE!' : ''}
          </p>
        )}
        {(pointless.rows?.length ?? 0) > 0 && (
          <ul className="grid gap-1" data-pointless-phone-rows="true">
            {pointless.rows!.map((row) => (
              <li key={row.id} className="rounded-lg px-2 py-1 text-body" style={{ background: row.winner ? '#ffc107' : '#efe6c8' }}>
                {row.name}: {row.display} · {row.score}
              </li>
            ))}
          </ul>
        )}
        {(pointless.pointlessExamples?.length ?? 0) > 0 && (
          <p className="text-body">Obscure (0) answers: {pointless.pointlessExamples!.join(', ')}</p>
        )}
      </section>
    );
  }

  if (locked) {
    return (
      <section className="card space-y-4 p-5">
        <h2 className="text-heading">{GAME_TITLES.pointless}</h2>
        <p className="text-body">{pointless.prompt}</p>
        <p className="rounded-2xl px-4 py-3 text-body font-semibold" style={{ background: '#3ddc64', color: '#053d14' }} role="status">
          Locked in: {pointless.lockedDisplay ?? value}
        </p>
      </section>
    );
  }

  return (
    <form
      className="card pointless-play flex min-h-[min(70dvh,640px)] flex-col gap-4 p-5"
      data-pointless-phone="play"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-heading">{GAME_TITLES.pointless}</h2>
        <span className="chip" data-pointless-timer="true">{seconds}s</span>
      </div>
      <p className="text-body">{GAME_RULES.pointless}</p>
      <p className="text-body">{pointless.prompt}</p>
      <label className="block">
        <span className="text-meta">Your answer</span>
        <input
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setSuggestion(null);
          }}
          className="mt-2 w-full rounded-2xl border border-zinc-200 bg-white px-4 py-3"
          aria-label="Obscure answer"
          autoCapitalize="words"
          autoCorrect="off"
          enterKeyHint="done"
          disabled={pending}
        />
      </label>
      {suggestion && (
        <div className="rounded-2xl px-3 py-3" style={{ background: '#efe6c8' }} data-pointless-suggest="true">
          <p className="text-body">Did you mean {suggestion}?</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button type="button" className="btn btn-primary" onClick={() => lockIn(value, suggestion)}>
              Yes, lock in {suggestion}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => lockIn(value)}>
              Keep my typing
            </button>
          </div>
        </div>
      )}
      <div className="guess-nearest-submit mt-auto" style={{ paddingBottom: keyboardInset || undefined }}>
        <button type="submit" className="btn btn-primary w-full" disabled={pending || !value.trim()}>
          {pending ? 'Submitting…' : 'Submit'}
        </button>
      </div>
    </form>
  );
}
