import { FormEvent, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import type { AgeBracket, Avatar, Axial, StateSyncPayload } from '@shared/types';
import { AGE_BRACKETS, PRESET_AVATARS } from '@shared/types';
import { socket } from '../lib/socket';
import { downscaleAvatar } from '../lib/avatar';
import { useWakeLock } from '../lib/wakeLock';
import AvatarView from '../components/AvatarView';
import TimerBar from '../components/TimerBar';
import { LifePips, ResourceChips, ShieldBadge } from '../components/StatusPips';
import MiniGameView from '../minigames/MiniGameView';
import HexMap from '../host/HexMap';
import Onboarding from './Onboarding';

const TOKEN_KEY = 'hexfall.playerToken';
const ROOM_KEY = 'hexfall.roomCode';
const ONBOARD_KEY = 'hexfall.onboarded';

export default function PlayerApp() {
  const { roomCode = '' } = useParams();
  const code = roomCode.toUpperCase();
  const [sync, setSync] = useState<StateSyncPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState<Avatar>({ type: 'emoji', value: PRESET_AVATARS[0] });
  const [ageBracket, setAgeBracket] = useState<AgeBracket | null>(null);
  const [joined, setJoined] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [showGuide, setShowGuide] = useState(() => localStorage.getItem(ONBOARD_KEY) !== '1');
  const reconnected = useRef(false);

  useWakeLock(joined);

  useEffect(() => {
    const onSync = (payload: StateSyncPayload) => {
      setSync(payload);
      setJoined(true);
    };
    const onError = (payload: { message: string }) => setError(payload.message);
    socket.on('state:sync', onSync);
    socket.on('room:error', onError);

    const savedToken = localStorage.getItem(TOKEN_KEY);
    const savedRoom = localStorage.getItem(ROOM_KEY);
    if (!reconnected.current && savedToken && savedRoom === code) {
      reconnected.current = true;
      socket.emit(
        'player:join',
        { roomCode: code, name: 'Player', avatar: { type: 'emoji', value: '🦊' }, ageBracket: '19-35', playerToken: savedToken },
        (ack: { ok: boolean; playerToken?: string; message?: string }) => {
          if (ack.ok && ack.playerToken) {
            localStorage.setItem(TOKEN_KEY, ack.playerToken);
            localStorage.setItem(ROOM_KEY, code);
            setJoined(true);
          }
        },
      );
    }

    return () => {
      socket.off('state:sync', onSync);
      socket.off('room:error', onError);
    };
  }, [code]);

  const join = (e: FormEvent) => {
    e.preventDefault();
    if (!ageBracket) {
      setError('Pick an age');
      return;
    }
    socket.emit(
      'player:join',
      { roomCode: code, name, avatar, ageBracket },
      (ack: { ok: boolean; playerToken?: string; message?: string }) => {
        if (!ack.ok || !ack.playerToken) {
          setError(ack.message ?? 'Could not join');
          return;
        }
        localStorage.setItem(TOKEN_KEY, ack.playerToken);
        localStorage.setItem(ROOM_KEY, code);
        setJoined(true);
        setError(null);
      },
    );
  };

  const onPhoto = async (file: File | undefined) => {
    if (!file) return;
    try {
      const dataUrl = await downscaleAvatar(file);
      setAvatar({ type: 'photo', dataUrl });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read photo');
    }
  };

  const pub = sync?.public;
  const priv = sync?.private;
  const me = useMemo(() => pub?.players.find((p) => p.id === priv?.playerId), [pub, priv]);

  if (!joined || !pub || !priv) {
    return (
      <main className="mx-auto min-h-screen max-w-md px-5 py-10">
        <p className="text-meta">Join</p>
        <h1 className="text-display mt-1">{code}</h1>
        <form onSubmit={join} className="mt-8 space-y-4">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your name"
            maxLength={16}
            className="w-full rounded-2xl border border-zinc-200 bg-white px-4 py-3"
          />
          <div className="grid grid-cols-5 gap-2">
            {PRESET_AVATARS.map((emoji) => (
              <button
                type="button"
                key={emoji}
                onClick={() => setAvatar({ type: 'emoji', value: emoji })}
                className={`rounded-xl py-2 ${avatar.type === 'emoji' && avatar.value === emoji ? 'bg-zinc-900 text-white' : 'bg-white border border-zinc-200'}`}
                style={{ fontSize: 20 }}
              >
                {emoji}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {AGE_BRACKETS.map((b) => (
              <button
                type="button"
                key={b.id}
                onClick={() => setAgeBracket(b.id)}
                className={`btn ${ageBracket === b.id ? 'btn-primary' : 'btn-ghost'}`}
              >
                {b.label}
              </button>
            ))}
          </div>
          <label className="card block px-4 py-3 text-body">
            Photo
            <input type="file" accept="image/*" className="mt-2 block w-full" onChange={(e) => void onPhoto(e.target.files?.[0])} />
          </label>
          <div className="flex items-center gap-3">
            <AvatarView avatar={avatar} size={56} />
          </div>
          {error && <div className="text-body" style={{ color: '#991b1b' }}>{error}</div>}
          <button className="btn btn-primary w-full">Join</button>
        </form>
      </main>
    );
  }

  const prompt = priv.prompt;

  if (showGuide) {
    return (
      <Onboarding
        onDone={() => {
          localStorage.setItem(ONBOARD_KEY, '1');
          setShowGuide(false);
        }}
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
            onClick={() => setShowGuide(true)}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-zinc-200 bg-white text-body"
          >
            ?
          </button>
          {pub.phase !== 'LOBBY' && (
            <button
              aria-label="Map"
              onClick={() => setMapOpen(true)}
              className="flex h-10 w-10 items-center justify-center rounded-full border border-zinc-200 bg-white"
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

      {error && <div className="mb-3 rounded-xl px-3 py-2 text-body" style={{ background: '#fecaca', color: '#991b1b' }}>{error}</div>}

      {prompt.type === 'lobby' && (
        <Card title="Lobby">
          <p className="text-body">{pub.readyCount}/{pub.readyNeeded} ready</p>
          <button
            disabled={Boolean(pub.players.find((p) => p.id === priv.playerId)?.ready)}
            onClick={() => socket.emit('player:ready')}
            className="btn btn-primary mt-4 w-full disabled:opacity-40"
          >
            Ready
          </button>
        </Card>
      )}

      {prompt.type === 'ready' && (
        <Card title="Next round">
          <p className="text-body">{pub.readyCount}/{pub.readyNeeded} ready</p>
          <button
            disabled={Boolean(pub.players.find((p) => p.id === priv.playerId)?.ready)}
            onClick={() => socket.emit('player:ready')}
            className="btn btn-primary mt-4 w-full disabled:opacity-40"
          >
            Ready for Next Round
          </button>
        </Card>
      )}

      {prompt.type === 'role' && (
        <Card title="Your role">
          <p className="text-display">{priv.role === 'MURDERER' ? 'Murderer' : 'Survivor'}</p>
          <button onClick={() => socket.emit('player:ready')} className="btn btn-primary mt-5 w-full">
            Got it
          </button>
        </Card>
      )}

      {prompt.type === 'move' && me && me.q !== null && me.r !== null && (
        <Card title={pub.suddenDeath ? 'Centre' : 'Move'}>
          <Compass
            here={{ q: me.q, r: me.r }}
            legal={prompt.legalMoves ?? []}
            disabled={priv.submittedMove}
            onMove={(hex) => socket.emit('player:move', hex)}
          />
          <div className="mt-4 flex gap-2">
            <button onClick={() => setDrawer(true)} className="btn btn-ghost flex-1">
              Craft
            </button>
            {prompt.canAccuse && <AccuseButton targets={prompt.accusationTargets ?? []} />}
          </div>
        </Card>
      )}

      {prompt.type === 'mystery' && (
        <Card title="Mystery Box">
          <div className="grid grid-cols-2 gap-2">
            <button
              disabled={priv.submittedMystery}
              onClick={() => socket.emit('player:mystery', { choice: 'open' })}
              className="btn btn-primary"
            >
              Open
            </button>
            <button
              disabled={priv.submittedMystery}
              onClick={() => socket.emit('player:mystery', { choice: 'skip' })}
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
                disabled={priv.submittedEncounter}
                onClick={() => socket.emit('player:encounter', { choice: 'truce' })}
                className="btn"
                style={{ background: '#bbf7d0', color: '#166534' }}
              >
                Truce
              </button>
              <button
                disabled={priv.submittedEncounter}
                onClick={() => socket.emit('player:encounter', { choice: 'fight' })}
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
                  disabled={priv.submittedPoison}
                  onClick={() => socket.emit('player:poison', { targetId: t.id })}
                  className="btn btn-ghost w-full"
                >
                  {t.name}
                </button>
              ))}
              <button
                disabled={priv.submittedPoison}
                onClick={() => socket.emit('player:skipPoison')}
                className="btn btn-ghost w-full"
              >
                Skip
              </button>
            </div>
          )}
        </Card>
      )}

      {prompt.type === 'minigame' && !priv.submittedMiniGame && <MiniGameView prompt={prompt} />}
      {prompt.type === 'minigame' && priv.submittedMiniGame && <Card title="Locked">Waiting</Card>}
      {prompt.type === 'wait' && <Card title="Wait">{prompt.message}</Card>}
      {prompt.type === 'summary' && <Card title="Summary">Watch the board</Card>}
      {prompt.type === 'spectate' && <Card title="Out">Watch the board</Card>}
      {pub.phase === 'GAME_OVER' && <Card title="Done">Match over</Card>}

      {drawer && (
        <div className="fixed inset-0 z-20 bg-black/20 p-4" onClick={() => setDrawer(false)}>
          <div className="card mx-auto mt-24 max-w-md p-5" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-heading">Craft</h3>
            <div className="mt-3">
              <ResourceChips resources={priv.resources} />
            </div>
            <button
              disabled={!prompt.canCraftShield}
              onClick={() => socket.emit('player:craft', { item: 'shield' })}
              className="btn btn-ghost mt-4 w-full disabled:opacity-40"
            >
              Shield
            </button>
            <button
              disabled={!prompt.canCraftMedkit}
              onClick={() => socket.emit('player:craft', { item: 'medkit' })}
              className="btn btn-ghost mt-2 w-full disabled:opacity-40"
            >
              Medkit
            </button>
          </div>
        </div>
      )}

      {mapOpen && (
        <div className="fixed inset-0 z-30 flex flex-col bg-[#faf9f6] p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-heading">Map</h2>
            <button className="btn btn-ghost" onClick={() => setMapOpen(false)}>
              Close
            </button>
          </div>
          <div className="min-h-0 flex-1">
            <HexMap map={pub.map} players={pub.players} suddenDeath={pub.suddenDeath} />
          </div>
        </div>
      )}
    </main>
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
  disabled,
  onMove,
}: {
  here: Axial;
  legal: Axial[];
  disabled: boolean;
  onMove: (hex: Axial) => void;
}) {
  const dirs: { label: string; dq: number; dr: number }[] = [
    { label: 'NE', dq: 1, dr: -1 },
    { label: 'E', dq: 1, dr: 0 },
    { label: 'SE', dq: 0, dr: 1 },
    { label: 'SW', dq: -1, dr: 1 },
    { label: 'W', dq: -1, dr: 0 },
    { label: 'NW', dq: 0, dr: -1 },
  ];
  const can = (q: number, r: number) => legal.some((h) => h.q === q && h.r === r);
  return (
    <div className="grid grid-cols-3 gap-2">
      {dirs.slice(0, 3).map((d) => (
        <DirButton key={d.label} label={d.label} enabled={!disabled && can(here.q + d.dq, here.r + d.dr)} onClick={() => onMove({ q: here.q + d.dq, r: here.r + d.dr })} />
      ))}
      <div />
      <DirButton label="Stay" enabled={!disabled && can(here.q, here.r)} onClick={() => onMove(here)} />
      <div />
      {dirs.slice(3).map((d) => (
        <DirButton key={d.label} label={d.label} enabled={!disabled && can(here.q + d.dq, here.r + d.dr)} onClick={() => onMove({ q: here.q + d.dq, r: here.r + d.dr })} />
      ))}
    </div>
  );
}

function DirButton({ label, enabled, onClick }: { label: string; enabled: boolean; onClick: () => void }) {
  return (
    <button disabled={!enabled} onClick={onClick} className="btn btn-ghost py-4 disabled:opacity-30">
      {label}
    </button>
  );
}

function AccuseButton({ targets }: { targets: { id: string; name: string }[] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)} className="btn btn-danger flex-1">
        Accuse
      </button>
      {open && (
        <div className="fixed inset-0 z-20 bg-black/20 p-4" onClick={() => setOpen(false)}>
          <div className="card mx-auto mt-24 max-w-md p-5" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-heading">Accuse</h3>
            <div className="mt-3 space-y-2">
              {targets.map((t) => (
                <button
                  key={t.id}
                  onClick={() => {
                    socket.emit('player:accuse', { targetId: t.id });
                    setOpen(false);
                  }}
                  className="btn btn-ghost w-full"
                >
                  {t.name}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
