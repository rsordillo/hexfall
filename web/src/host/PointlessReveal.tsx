import { useEffect, useRef, useState } from 'react';
import type { PointlessPublic, PublicPlayer } from '@shared/types';
import AvatarView from '../components/AvatarView';
import { gameSounds } from '../lib/gameSounds';

const STEP_MS = 2800;

function scoreTone(score: number, valid: boolean): string {
  if (!valid) return '#ff8a8a';
  if (score === 0) return '#ffc107';
  if (score <= 20) return '#3ddc64';
  return '#8aa4c8';
}

export default function PointlessReveal({
  state,
  players,
  serverNow,
  large = true,
}: {
  state: PointlessPublic;
  players: PublicPlayer[];
  serverNow: number;
  large?: boolean;
}) {
  const clock = useRef({ serverNow, at: performance.now() });
  if (clock.current.serverNow !== serverNow) clock.current = { serverNow, at: performance.now() };
  const [now, setNow] = useState(serverNow);
  const lastCue = useRef('');
  useEffect(() => {
    const id = window.setInterval(() => setNow(clock.current.serverNow + (performance.now() - clock.current.at)), 50);
    return () => window.clearInterval(id);
  }, []);

  const rows = state.rows ?? [];
  const revealStart = state.revealStartedAt ?? now;
  const elapsed = Math.max(0, now - revealStart);
  const index = Math.min(rows.length, Math.floor(elapsed / STEP_MS));
  const current = rows[Math.min(index, Math.max(0, rows.length - 1))];
  const stepElapsed = elapsed - index * STEP_MS;
  const summary = Boolean(state.revealed && index >= rows.length);
  const burn = current
    ? current.valid
      ? Math.max(current.score, Math.round(100 - Math.min(1, stepElapsed / 1800) * (100 - current.score)))
      : 100
    : 100;

  useEffect(() => {
    if (!state.revealed || !current) return;
    const key = summary ? 'summary' : `${current.id}:${current.valid ? 'ok' : 'bad'}:${burn <= current.score + 1 ? 'land' : 'tick'}`;
    if (lastCue.current === key) return;
    lastCue.current = key;
    if (summary) {
      gameSounds.win();
      return;
    }
    if (!current.valid && stepElapsed < 200) {
      gameSounds.cardWrong();
      return;
    }
    if (current.valid && current.score === 0 && burn <= 1) {
      gameSounds.victory();
      return;
    }
    if (current.valid && stepElapsed < 1800 && Math.floor(stepElapsed / 180) !== Math.floor((stepElapsed - 50) / 180)) {
      gameSounds.countdownTick(Math.max(1, Math.min(5, Math.ceil(burn / 20))));
    }
  }, [burn, current, state.revealed, stepElapsed, summary]);

  const barHeight = large ? 'min(220px, 28dvh)' : 'min(140px, 22dvh)';
  const fill = `${Math.max(0, Math.min(100, burn))}%`;

  if (!state.revealed) {
    return (
      <div className="pointless-stage mt-2 w-full min-w-0" data-pointless-host="play">
        <p className={large ? 'text-heading' : 'text-body'}>{state.prompt}</p>
        <p className="text-meta mt-2">{state.submittedCount}/{state.playerCount} locked in</p>
      </div>
    );
  }

  if (summary) {
    return (
      <div className="pointless-stage mt-2 w-full min-w-0 space-y-2" data-pointless-host="summary">
        <p className={large ? 'text-heading' : 'text-body'}>{state.prompt}</p>
        <ul className="grid gap-1">
          {rows.map((row) => (
            <li key={row.id} className="rounded-lg px-2 py-1" style={{ background: row.winner ? '#ffc107' : '#efe6c8' }}>
              {row.name}: {row.display} · {row.score}
              {row.score === 0 && row.valid ? ' · POINTLESS!' : ''}
            </li>
          ))}
        </ul>
        {(state.pointlessExamples?.length ?? 0) > 0 && (
          <p className="text-body">Pointless (0) answers: {state.pointlessExamples!.join(', ')}</p>
        )}
      </div>
    );
  }

  const player = players.find((entry) => entry.id === current?.id);
  return (
    <div className="pointless-stage mt-2 flex w-full min-w-0 flex-col items-center gap-2" data-pointless-host="reveal">
      <p className="text-meta">{state.prompt}</p>
      <div className="flex items-center gap-2">
        {player && <AvatarView avatar={player.avatar} size={large ? 40 : 24} />}
        <p className={large ? 'text-heading' : 'text-body'}>{current?.name}</p>
      </div>
      <p className={large ? 'text-display' : 'text-heading'}>
        {current?.correctedFrom ? `${current.correctedFrom} → ${current.display}` : current?.display || '—'}
      </p>
      <div className="pointless-scorebar" style={{ height: barHeight }} aria-label={`Pointless score ${burn}`}>
        <div className="pointless-scorebar-fill" style={{ height: fill, background: scoreTone(current?.score ?? 100, Boolean(current?.valid)) }} />
        <span className="pointless-scorebar-value">{burn}</span>
      </div>
      {!current?.valid && <p className="text-display" style={{ color: '#9f1239' }}>X 100</p>}
      {current?.valid && current.score === 0 && burn <= 1 && (
        <p className="chip" style={{ background: '#ffc107', color: '#5c2200' }}>POINTLESS! (0)</p>
      )}
    </div>
  );
}
