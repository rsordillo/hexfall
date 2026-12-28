import { useEffect, useRef, useState } from 'react';
import {
  blindClockPhase,
  blindCountdownValue,
  formatBlindTarget,
  type BlindClockPhase,
} from '@shared/blindClock';
import type { BlindClockPublic, PublicMiniGame, PublicPlayer } from '@shared/types';
import AvatarView from '../components/AvatarView';
import { gameSounds } from '../lib/gameSounds';
import { MinigameDiagram } from '../components/GameVisuals';
import { isClientPaused } from '../lib/pauseClock';

export function useBlindServerNow(serverNow: number): number {
  const [clock, setClock] = useState(() => ({ serverNow, offset: performance.now() - serverNow }));
  const [now, setNow] = useState(() => performance.now());
  if (clock.serverNow !== serverNow) {
    setClock({ serverNow, offset: performance.now() - serverNow });
  }
  useEffect(() => {
    const id = window.setInterval(() => {
      if (isClientPaused()) return;
      setNow(performance.now());
    }, 40);
    return () => window.clearInterval(id);
  }, []);
  return now - clock.offset;
}

export function useBlindClockCue(phase: BlindClockPhase, count: 3 | 2 | 1 | null, enabled = true): void {
  const last = useRef<string>('');
  useEffect(() => {
    if (!enabled) return;
    const key = phase === 'countdown' && count ? `c${count}` : phase === 'go' ? 'go' : '';
    if (!key || last.current === key) return;
    last.current = key;
    gameSounds.unlock();
    if (phase === 'countdown' && count) gameSounds.blindCountdownTick(count);
    if (phase === 'go') gameSounds.blindGo();
  }, [count, enabled, phase]);
}

export function BlindClockBoard({
  clock,
  now,
  size = 'phone',
  done = false,
}: {
  clock: BlindClockPublic;
  now: number;
  size?: 'phone' | 'host';
  done?: boolean;
}) {
  const phase = blindClockPhase(now, clock, done);
  const count = blindCountdownValue(now, clock.explainUntil, clock.goAt);
  const target = formatBlindTarget(clock.targetMs);
  useBlindClockCue(phase, count, !done);

  const host = size === 'host';
  const countClass = host ? 'blind-clock-count is-host' : 'blind-clock-count';

  if (phase === 'explain') {
    return (
      <div className={`blind-clock-stage ${host ? 'is-host' : ''}`}>
        <p className="text-meta">Blind Clock</p>
        <MinigameDiagram kind="blind" />
        <p className="text-heading">Target: {target} seconds</p>
        <p className="text-body">Count in your head once GO appears.</p>
        <p className="text-body">The timer stays hidden.</p>
        <p className="text-body">Tap STOP as close to {target}s as you can.</p>
      </div>
    );
  }

  if (phase === 'countdown' && count) {
    return (
      <div className={`blind-clock-stage ${host ? 'is-host' : ''}`}>
        <p className="text-meta">Target: {target}s</p>
        <div key={count} className={countClass} aria-live="assertive">
          {count}
        </div>
        <p className="text-body">Wait for GO!</p>
      </div>
    );
  }

  if (phase === 'go') {
    return (
      <div className={`blind-clock-stage is-go ${host ? 'is-host' : ''}`}>
        <div className={countClass} aria-live="assertive">GO!</div>
        <p className="text-body">Clock running... tap STOP at {target}s!</p>
      </div>
    );
  }

  if (phase === 'done') {
    return (
      <div className={`blind-clock-stage ${host ? 'is-host' : ''}`}>
        <p className="text-heading">Blind Clock over</p>
        <p className="text-body">Target: {target}s</p>
      </div>
    );
  }

  return (
    <div className={`blind-clock-stage is-running ${host ? 'is-host' : ''}`}>
      <div className="blind-clock-hidden" aria-hidden="true">·</div>
      <p className="text-heading">Clock running...</p>
      <p className="text-body">tap STOP at {target}s!</p>
    </div>
  );
}

export function HostBlindClockStage({
  game,
  players,
  serverNow,
}: {
  game: PublicMiniGame;
  players: PublicPlayer[];
  serverNow: number;
}) {
  const now = useBlindServerNow(serverNow);
  const clock = game.blindClock;
  if (!clock) {
    return (
      <div className="blind-clock-stage is-host">
        <p className="text-heading">Blind Clock</p>
        <p className="text-body">Get ready...</p>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <BlindClockBoard clock={clock} now={now} size="host" done={game.status === 'done'} />
      <div className="flex flex-wrap justify-center gap-3">
        {game.playerIds.map((id) => {
          const player = players.find((item) => item.id === id);
          if (!player) return null;
          return (
            <span key={id} className="inline-flex items-center gap-2 text-body">
              <AvatarView avatar={player.avatar} size={28} />
              {player.name}
            </span>
          );
        })}
      </div>
      {game.progress && <p className="text-meta text-center">{game.progress}</p>}
    </div>
  );
}
