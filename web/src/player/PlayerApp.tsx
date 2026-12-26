import { FormEvent, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useParams } from 'react-router-dom';
import type { Avatar, Axial, StateSyncPayload } from '@shared/types';
import { PRESET_AVATARS } from '@shared/types';
import { socket } from '../lib/socket';
import { useWakeLock } from '../lib/wakeLock';
import AvatarView from '../components/AvatarView';
import TimerBar from '../components/TimerBar';
import { LifePips, ResourceChips, ShieldBadge } from '../components/StatusPips';
import MiniGameView from '../minigames/MiniGameView';
import HexMap from '../host/HexMap';
import Onboarding from './Onboarding';

export default function PlayerApp() {
  const { roomCode = '' } = useParams();
  const code = roomCode.toUpperCase();
  const tokenKey = `hexfall.playerToken.${code}`;
  const [sync, setSync] = useState<StateSyncPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState<Avatar>({ type: 'emoji', value: PRESET_AVATARS[0] });
  const [connected, setConnected] = useState(false);
  const [restoring, setRestoring] = useState(() => localStorage.getItem(tokenKey) !== null);
  const [joining, setJoining] = useState(false);
  const [ended, setEnded] = useState<string | null>(null);
  const [drawer, setDrawer] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [missedGame, setMissedGame] = useState<string | null>(null);
  const [resumed, setResumed] = useState(0);

  useWakeLock(Boolean(sync) && !ended);

  useEffect(() => {
    let reconnecting = false;
    let gameInView: string | null = null;
    let resumeTimer: number | undefined;
    const onSync = (payload: StateSyncPayload) => {
      if (!payload.private) return;
      const game = payload.private.prompt.miniGame?.id ?? null;
      if (reconnecting && game && game !== gameInView && !payload.private.submittedMiniGame) setMissedGame(game);
      if (reconnecting) {
        setResumed((n) => n + 1);
        setRestoring(false);
        setError(null);
      }
      reconnecting = false;
      gameInView = game;
      setSync(payload);
    };
    const onError = (payload: { message: string }) => setError(payload.message);
    const resume = (playerToken: string) => {
      socket.emit('player:join', { roomCode: code, playerToken }, (ack) => {
        if (ack.ok) return;
        if (ack.message?.startsWith('Too many')) {
          setError(ack.message);
          resumeTimer = window.setTimeout(() => {
            if (socket.connected) resume(playerToken);
          }, 10_000);
          return;
        }
        localStorage.removeItem(tokenKey);
        setEnded(ack.message ?? 'Room ended. Ask the host for a new code.');
      });
    };
    const onConnect = () => {
      setConnected(true);
      const playerToken = localStorage.getItem(tokenKey);
      if (!playerToken) return;
      reconnecting = true;
      setRestoring(true);
      resume(playerToken);
    };
    const onDisconnect = () => {
      window.clearTimeout(resumeTimer);
      setConnected(false);
      setJoining(false);
    };
    const onEnd = ({ reason }: { reason: string }) => {
      if (reason !== 'replaced') localStorage.removeItem(tokenKey);
      setEnded(reason === 'replaced' ? 'Another tab took over your seat. Use that tab to keep playing.'
        : reason === 'kicked' ? 'The host removed your seat.' : 'Room ended. Ask the host for a new code.');
    };
    socket.on('state:sync', onSync);
    socket.on('room:error', onError);
    socket.on('session:ended', onEnd);
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.connect();
    return () => {
      window.clearTimeout(resumeTimer);
      socket.off('state:sync', onSync);
      socket.off('room:error', onError);
      socket.off('session:ended', onEnd);
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.disconnect();
    };
  }, [code, tokenKey]);

  const join = (e: FormEvent) => {
    e.preventDefault();
    if (!socket.connected || joining) return;
    setJoining(true);
    socket.emit(
      'player:join',
      { roomCode: code, name, avatar },
      (ack) => {
        setJoining(false);
        if (!ack.ok || !ack.playerToken) {
          setError(ack.message ?? 'Could not join');
          return;
        }
        localStorage.setItem(tokenKey, ack.playerToken);
        setError(null);
      },
    );
  };

  const pub = sync?.public;
  const priv = sync?.private;
  const me = pub?.players.find((p) => p.id === priv?.playerId);
  const canAct = connected && !restoring;
  const triviaActive = Boolean(priv?.prompt.miniGame && !priv.submittedMiniGame);

  useEffect(() => {
    setDrawer(false);
    setError(null);
  }, [pub?.phaseId]);

  useEffect(() => {
    if (!triviaActive) return;
    setShowGuide(false);
    setMapOpen(false);
  }, [triviaActive]);

  if (ended) {
    return <main className="mx-auto max-w-md px-5 py-10"><p role="status">{ended}</p>
      <a href="/" className="btn btn-ghost mt-4 inline-block">Back to Hexfall</a></main>;
  }

  if (!pub || !priv || !me) {
    return (
      <main className="mx-auto min-h-screen max-w-md px-5 py-10">
        <p className="text-meta">Join</p>
        <h1 className="text-display mt-1">{code}</h1>
        {!canAct && <p role="status" className="mt-4">{restoring ? 'Reconnecting…' : 'Connecting…'}</p>}
        <form onSubmit={join} className="mt-8 space-y-4">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your name"
            aria-label="Your name"
            maxLength={16}
            required
            className="w-full rounded-2xl border border-zinc-200 bg-white px-4 py-3"
          />
          <div className="grid grid-cols-5 gap-2">
            {PRESET_AVATARS.map((emoji) => (
              <button
                type="button"
                key={emoji}
                aria-pressed={avatar.type === 'emoji' && avatar.value === emoji}
                onClick={() => setAvatar({ type: 'emoji', value: emoji })}
                className={`rounded-xl py-2 ${avatar.type === 'emoji' && avatar.value === emoji ? 'bg-zinc-900 text-white' : 'bg-white border border-zinc-200'}`}
                style={{ fontSize: 20 }}
              >
                {emoji}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-3">
            <AvatarView avatar={avatar} size={56} />
          </div>
          {error && <div role="alert" className="text-body" style={{ color: '#991b1b' }}>{error}</div>}
          <button className="btn btn-primary w-full" disabled={!canAct || joining}>Join</button>
        </form>
      </main>
    );
  }

  const prompt = priv.prompt;
  const scope = { roomCode: code, matchId: pub.matchId, phaseId: pub.phaseId };
  const warning = pub.warningRing
    ? `${pub.warningRing === 2 ? 'Outer' : 'Inner'} ring falls in ${pub.collapseCountdown} ${pub.collapseCountdown === 1 ? 'round' : 'rounds'}`
    : null;

  if (!me.onboarded) {
    return (
      <Onboarding
        onDone={() => socket.emit('player:onboarded', scope)}
        canFinish={canAct}
        status={error ?? (!canAct ? 'Reconnecting…' : undefined)}
      />
    );
  }

  return (
    <main className="relative mx-auto flex min-h-screen max-w-md flex-col overflow-x-hidden px-4 py-4">
      <header className="mb-4 flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          {me && <AvatarView avatar={me.avatar} size={36} />}
          <div className="min-w-0">
            <div className="text-body truncate">{me?.name}</div>
            <div className="mt-1 flex items-center gap-2">
              <LifePips lives={me?.lives ?? 0} />
              <ShieldBadge count={me?.shields ?? 0} />
            </div>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <TimerBar compact endsAt={pub.phaseEndsAt} startedAt={pub.phaseStartedAt} serverNow={pub.serverNow} />
          <button
            aria-label="How to play"
            disabled={triviaActive}
            onClick={() => setShowGuide(true)}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-zinc-200 bg-white text-body disabled:opacity-40"
          >
            ?
          </button>
          {pub.phase !== 'LOBBY' && me.isAlive && (
            <button
              aria-label="Map"
              disabled={triviaActive}
              onClick={() => setMapOpen(true)}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-zinc-200 bg-white disabled:opacity-40"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
                <polygon points="12,3 20,8 20,16 12,21 4,16 4,8" stroke="#18181B" strokeWidth="1.8" />
              </svg>
            </button>
          )}
        </div>
      </header>

      <div className="mb-4">
        <ResourceChips resources={priv.resources} />
        {priv.edge > 0 && <span className="chip ml-2" style={{ background: '#e9d5ff', color: '#5b21b6' }}>Edge</span>}
      </div>

      {!canAct && <p role="status" className="mb-3">Reconnecting…</p>}
      {error && <div role="alert" className="mb-3 rounded-xl px-3 py-2 text-body" style={{ background: '#fecaca', color: '#991b1b' }}>{error}</div>}
      <CollapseWarning warning={warning} />
      {priv.role && prompt.type !== 'role' && <details className="mb-3">
        <summary>Your role</summary>
        <p>{priv.role === 'MURDERER' ? 'Murderer' : 'Survivor'}</p>
        {priv.accusationResult && <p>{priv.accusationResult === 'correct' ? 'Your accusation was correct.' : 'Your accusation was wrong.'}</p>}
      </details>}

      <fieldset disabled={!canAct} className="min-w-0">
      {prompt.type === 'lobby' && (
        <Card title="Lobby">
          <p className="text-body">{pub.readyCount}/{pub.readyNeeded} ready</p>
          <p>Waiting for the host to start.</p>
        </Card>
      )}

      {prompt.type === 'ready' && (
        <Card title={pub.suddenDeath ? 'Sudden death' : 'Next round'}>
          {pub.suddenDeath && <p>The bottom half goes out. Ties at the cutoff are drawn.</p>}
          <p className="text-body">{pub.readyCount}/{pub.readyNeeded} ready</p>
          <button
            disabled={Boolean(me.ready)}
            onClick={() => socket.emit('player:ready', scope)}
            className="btn btn-primary mt-4 w-full disabled:opacity-40"
          >
            Ready for Next Round
          </button>
        </Card>
      )}

      {prompt.type === 'role' && (
        <Card title="Your role">
          <p className="text-display">{priv.role === 'MURDERER' ? 'Murderer' : 'Survivor'}</p>
          <p>The round starts after ready-up.</p>
        </Card>
      )}

      {prompt.type === 'move' && me && me.q !== null && me.r !== null && (
        <Card title={pub.suddenDeath ? 'Centre' : 'Move'}>
          <Compass
            here={{ q: me.q, r: me.r }}
            legal={prompt.legalMoves ?? []}
            selected={priv.selectedMove}
            onMove={(hex) => socket.emit('player:move', { ...scope, ...hex })}
          />
          <div className="mt-4 flex gap-2">
            <button onClick={() => setDrawer(true)} className="btn btn-ghost flex-1">
              {priv.selectedCraft ? `${priv.selectedCraft === 'shield' ? 'Shield' : 'Medkit'} selected` : 'Craft'}
            </button>
            {prompt.canAccuse && <AccuseButton targets={prompt.accusationTargets ?? []} selected={priv.selectedAccusation} canAct={canAct}
              onPick={(targetId) => socket.emit('player:accuse', { ...scope, targetId })} />}
          </div>
        </Card>
      )}

      {prompt.type === 'mystery' && (
        <Card title="Mystery Box">
          <div className="grid grid-cols-2 gap-2">
            <button
              disabled={priv.submittedMystery}
              onClick={() => socket.emit('player:mystery', { ...scope, choice: 'open' })}
              className="btn btn-primary"
            >
              Open
            </button>
            <button
              disabled={priv.submittedMystery}
              onClick={() => socket.emit('player:mystery', { ...scope, choice: 'skip' })}
              className="btn btn-ghost"
            >
              Skip
            </button>
          </div>
        </Card>
      )}

      {(prompt.type === 'encounter' || prompt.type === 'poison') && (
        <Card title={prompt.type === 'encounter' ? 'Truce or Fight' : 'Poison'}>
          {prompt.type === 'encounter' && (
            <div className="grid grid-cols-2 gap-2">
              <button
                aria-pressed={priv.selectedEncounter === 'truce'}
                onClick={() => socket.emit('player:encounter', { ...scope, choice: 'truce' })}
                className="btn"
                style={{ background: '#bbf7d0', color: '#166534' }}
              >
                Truce
              </button>
              <button
                aria-pressed={priv.selectedEncounter === 'fight'}
                onClick={() => socket.emit('player:encounter', { ...scope, choice: 'fight' })}
                className="btn btn-danger"
              >
                Fight
              </button>
            </div>
          )}
          {prompt.poisonTargets && prompt.poisonTargets.length > 0 && (
            <div className="mt-4 space-y-2">
              {prompt.poisonTargets.map((t) => (
                <button
                  key={t.id}
                  aria-pressed={priv.selectedPoison === t.id}
                  onClick={() => socket.emit('player:poison', { ...scope, targetId: t.id })}
                  className="btn btn-ghost w-full"
                >
                  {t.name}
                </button>
              ))}
              <button
                aria-pressed={priv.submittedPoison && priv.selectedPoison === null}
                onClick={() => socket.emit('player:skipPoison', scope)}
                className="btn btn-ghost w-full"
              >
                Skip
              </button>
            </div>
          )}
        </Card>
      )}

      {prompt.miniGame && !priv.submittedMiniGame && (
        <MiniGameView key={prompt.miniGame.id} game={prompt.miniGame} canAct={canAct} missed={missedGame === prompt.miniGame.id}
          resumed={resumed} onSubmit={(result) => {
            if (socket.connected) socket.emit('player:minigame', { ...scope, gameId: prompt.miniGame!.id, ...result });
          }} />
      )}
      {prompt.miniGame && priv.submittedMiniGame && <Card title={priv.miniGameMissed ? 'Missed this game' : 'Locked'}>Watch the board</Card>}
      {prompt.type === 'wait' && pub.phase !== 'GAME_OVER' && <Card title="Wait">{prompt.message}</Card>}
      {prompt.type === 'summary' && <Card title="Summary">
        {priv.accusationRound === pub.round && <p role="status">{priv.accusationResult === 'correct'
          ? 'Your accusation was correct.' : 'Your accusation was wrong.'}</p>}
        <p>Watch the board</p>
      </Card>}
      {prompt.type === 'spectate' && <Card title="Out">Watch the board</Card>}
      {pub.phase === 'GAME_OVER' && <Card title="Done">{pub.winnerId === me.id ? 'You won!' : `Finished #${me.place ?? '—'}`}</Card>}

      {drawer && prompt.type === 'move' && (
        <Modal label="Craft" onClose={() => setDrawer(false)}>
          {(close) => <div className="p-5">
            <h2 className="text-heading">Craft</h2>
            <div className="mt-3">
              <ResourceChips resources={priv.resources} />
            </div>
            <button
              disabled={!canAct || !prompt.canCraftShield}
              aria-pressed={priv.selectedCraft === 'shield'}
              aria-describedby="shield-recipe"
              onClick={() => { socket.emit('player:craft', { ...scope, item: 'shield' }); close(); }}
              className="btn btn-ghost mt-4 w-full disabled:opacity-40"
            >
              Shield
            </button>
            <p id="shield-recipe" className="mt-1 text-center">
              <span>2 wood + 1 iron</span>
              {!prompt.canCraftShield && (me.shields > 0 ? ' · Already holding a shield' : ' · Not enough resources')}
            </p>
            <button
              disabled={!canAct || !prompt.canCraftMedkit}
              aria-pressed={priv.selectedCraft === 'medkit'}
              aria-describedby="medkit-recipe"
              onClick={() => { socket.emit('player:craft', { ...scope, item: 'medkit' }); close(); }}
              className="btn btn-ghost mt-2 w-full disabled:opacity-40"
            >
              Medkit
            </button>
            <p id="medkit-recipe" className="mt-1 text-center">
              <span>2 food + 1 wood</span>
              {!prompt.canCraftMedkit && (me.lives >= 4 ? ' · Already at full health' : ' · Not enough resources')}
            </p>
            {priv.selectedCraft && <button className="btn btn-ghost mt-2 w-full" disabled={!canAct} onClick={() => {
              socket.emit('player:craft', { ...scope, item: null });
              close();
            }}>Clear selection</button>}
            <button className="btn btn-ghost mt-2 w-full" onClick={close}>Close</button>
          </div>}
        </Modal>
      )}
      </fieldset>

      {showGuide && !triviaActive && (
        <Modal label="How to play" onClose={() => setShowGuide(false)}>
          {(close) => <Onboarding onDone={close} onClose={close} />}
        </Modal>
      )}
      {mapOpen && !triviaActive && (
        <Modal label="Map" onClose={() => setMapOpen(false)}>
          {(close) => <div className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-heading">Map</h2>
              <button className="btn btn-ghost" onClick={close}>Close</button>
            </div>
            <CollapseWarning warning={warning} />
            <div className="h-[min(60vh,420px)]">
              <HexMap map={pub.map} players={pub.players} suddenDeath={pub.suddenDeath} />
            </div>
          </div>}
        </Modal>
      )}
    </main>
  );
}

function CollapseWarning({ warning }: { warning: string | null }) {
  return (
    <div role="status" aria-atomic="true">
      {warning && <p className="mb-3 rounded-xl bg-red-100 px-3 py-2 text-red-900">{warning}</p>}
    </div>
  );
}

function Modal({ label, onClose, children }: {
  label: string;
  onClose: () => void;
  children: (close: () => void) => ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);
  const close = () => {
    dialog.current?.close();
    onClose();
  };
  return createPortal(
    <dialog ref={dialog} aria-label={label} onCancel={(event) => {
      event.preventDefault();
      close();
    }}
      className="m-auto w-11/12 max-w-md rounded-2xl bg-[#faf9f6] p-0 backdrop:bg-black/40">
      {children(close)}
    </dialog>,
    document.body,
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card p-5">
      <h2 className="text-heading mb-4">{title}</h2>
      {children}
    </section>
  );
}

function Compass({
  here,
  legal,
  selected,
  onMove,
}: {
  here: Axial;
  legal: Axial[];
  selected: Axial | null;
  onMove: (hex: Axial) => void;
}) {
  const dirs: { label: string; dq: number; dr: number }[] = [
    { label: 'NW', dq: -1, dr: 0 },
    { label: 'N', dq: 0, dr: -1 },
    { label: 'NE', dq: 1, dr: -1 },
    { label: 'SW', dq: -1, dr: 1 },
    { label: 'S', dq: 0, dr: 1 },
    { label: 'SE', dq: 1, dr: 0 },
  ];
  const can = (q: number, r: number) => legal.some((h) => h.q === q && h.r === r);
  const direction = (label: string, q: number, r: number) => (
    <DirButton key={label} label={label} enabled={can(q, r)}
      selected={selected?.q === q && selected.r === r} onClick={() => onMove({ q, r })} />
  );
  return (
    <div className="grid grid-cols-3 gap-2">
      {dirs.slice(0, 3).map((d) => direction(d.label, here.q + d.dq, here.r + d.dr))}
      <div />
      {direction('Stay', here.q, here.r)}
      <div />
      {dirs.slice(3).map((d) => direction(d.label, here.q + d.dq, here.r + d.dr))}
    </div>
  );
}

function DirButton({ label, enabled, selected, onClick }: { label: string; enabled: boolean; selected: boolean; onClick: () => void }) {
  return (
    <button disabled={!enabled} aria-pressed={selected} onClick={onClick} className="btn btn-ghost py-4 disabled:opacity-30">
      {label}
    </button>
  );
}

function AccuseButton({ targets, selected, canAct, onPick }: {
  targets: { id: string; name: string }[];
  selected: string | null;
  canAct: boolean;
  onPick: (id: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)} className="btn btn-danger flex-1">
        {selected ? 'Accusation selected' : 'Accuse'}
      </button>
      {open && (
        <Modal label="Accuse" onClose={() => setOpen(false)}>
          {(close) => <div className="p-5">
            <h2 className="text-heading">Accuse</h2>
            <p className="mt-2">One accusation per match. Right: heal 1 life (up to 4), and the Murderer loses 1 life. Wrong: you lose 1 life. Shields do not help.</p>
            <div className="mt-3 max-h-[50vh] space-y-2 overflow-auto">
              {targets.map((t) => (
                <button
                  key={t.id}
                  disabled={!canAct}
                  aria-pressed={selected === t.id}
                  onClick={() => {
                    onPick(t.id);
                    close();
                  }}
                  className="btn btn-ghost w-full"
                >
                  {t.name}
                </button>
              ))}
            </div>
            {selected && <button className="btn btn-ghost mt-2 w-full" disabled={!canAct} onClick={() => {
              onPick(null);
              close();
            }}>Clear selection</button>}
            <button className="btn btn-ghost mt-2 w-full" onClick={close}>Close</button>
          </div>}
        </Modal>
      )}
    </>
  );
}
