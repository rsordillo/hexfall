import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import type { StateSyncPayload } from '@shared/types';
import { PHASE_LABELS } from '@shared/types';
import { socket } from '../lib/socket';
import { sfx } from '../lib/audio';
import AvatarView from '../components/AvatarView';
import TimerBar from '../components/TimerBar';
import { LifePips, ShieldBadge } from '../components/StatusPips';
import HexMap from './HexMap';

const HOST_KEY = 'hexfall.host';

export default function HostApp() {
  const [sync, setSync] = useState<StateSyncPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [override, setOverride] = useState('');
  const [hostKey, setHostKey] = useState('');
  const [connected, setConnected] = useState(false);
  const [restoring, setRestoring] = useState(() => sessionStorage.getItem(HOST_KEY) !== null);

  useEffect(() => {
    const onSync = (payload: StateSyncPayload) => {
      if (payload.youAreHost) setSync(payload);
    };
    const onError = (payload: { message: string }) => setError(payload.message);
    const onConnect = () => {
      setConnected(true);
      const saved = sessionStorage.getItem(HOST_KEY);
      if (!saved) return;
      setRestoring(true);
      socket.emit('host:resume', JSON.parse(saved), (ack) => {
        setRestoring(false);
        if (ack.ok) return;
        sessionStorage.removeItem(HOST_KEY);
        setSync(null);
        setError(ack.message ?? 'Host session ended');
      });
    };
    const onDisconnect = () => setConnected(false);
    const onEnd = ({ reason }: { reason: string }) => {
      sessionStorage.removeItem(HOST_KEY);
      setSync(null);
      setRestoring(false);
      setOverride('');
      setError(reason === 'replaced' ? 'Another tab took over hosting.' : 'Room ended.');
    };
    socket.on('state:sync', onSync);
    socket.on('room:error', onError);
    socket.on('session:ended', onEnd);
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.connect();
    return () => {
      socket.off('state:sync', onSync);
      socket.off('room:error', onError);
      socket.off('session:ended', onEnd);
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.disconnect();
    };
  }, []);

  const pub = sync?.public;

  useEffect(() => {
    if (pub?.phase === 'ROLE_REVEAL') sfx.start();
    if (pub?.phase === 'GAME_OVER') sfx.win();
  }, [pub?.phase]);

  useEffect(() => {
    if (pub?.warningRing) sfx.warn();
  }, [pub?.warningRing]);

  if (!pub) {
    return (
      <main className="mx-auto max-w-md px-5 py-10">
        <h1 className="text-display">Host Hexfall</h1>
        {error && <p role="alert" className="mt-4 text-red-800">{error}</p>}
        {!connected && <p role="status" className="mt-4">Connecting to the server…</p>}
        {connected && restoring && <p role="status" className="mt-4">Restoring the room…</p>}
        {!restoring && (
          <form className="mt-6 space-y-3" onSubmit={(event) => {
            event.preventDefault();
            if (!socket.connected) socket.connect();
            socket.emit('host:create', { hostKey }, (ack) => {
              if (!ack.ok || !ack.roomCode || !ack.hostToken) {
                setError(ack.message ?? 'Could not host');
                return;
              }
              sessionStorage.setItem(HOST_KEY, JSON.stringify({ roomCode: ack.roomCode, hostToken: ack.hostToken }));
              setHostKey('');
              setError(null);
            });
          }}>
            <label htmlFor="host-key" className="block">Host key</label>
            <input id="host-key" type="password" autoComplete="off" required value={hostKey}
              onChange={(e) => setHostKey(e.target.value)} className="w-full rounded-xl border border-zinc-200 px-3 py-2" />
            <p className="text-meta">Use the key shown in the server console or settings.</p>
            <button type="submit" className="btn btn-primary">Open room</button>
          </form>
        )}
      </main>
    );
  }

  const scope = { roomCode: pub.roomCode, matchId: pub.matchId, phaseId: pub.phaseId };
  const actionsEnabled = connected && !restoring;
  const canStart = actionsEnabled && pub.playerCount >= pub.minPlayers && pub.readyCount === pub.playerCount;
  const players = pub.phase === 'GAME_OVER' ? [...pub.players].sort((a, b) => a.place! - b.place!) : pub.players;
  const joinUrl = pub.joinUrl;
  const winner = pub.players.find((p) => p.id === pub.winnerId);
  const feed = pub.phase === 'ROUND_SUMMARY_AND_COLLAPSE' || pub.phase === 'GAME_OVER' ? pub.lastSummary : pub.damageFeed;

  return (
    <div className="min-h-screen px-4 py-3">
      <header className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-meta">Hexfall</p>
          <h1 className="text-display">{pub.roomCode}</h1>
        </div>
        <div className="flex items-center gap-4">
          <div className="card px-4 py-2 text-body">
            {PHASE_LABELS[pub.phase]}
            {pub.round > 0 ? ` · ${pub.round}` : ''}
            {(pub.phase === 'LOBBY' || pub.phase === 'NEXT_ROUND_READY') ? ` · ${pub.readyCount}/${pub.readyNeeded}` : ''}
          </div>
          <TimerBar endsAt={pub.phaseEndsAt} startedAt={pub.phaseStartedAt} serverNow={pub.serverNow} />
        </div>
      </header>

      {!actionsEnabled && <p role="status" className="mb-3">Reconnecting…</p>}
      <fieldset disabled={!actionsEnabled} className="mb-4 flex flex-wrap items-center gap-2">
          {pub.phase === 'NEXT_ROUND_READY' && (
            <button className="btn btn-ghost" onClick={() => socket.emit('host:skipTimer', scope)}>Skip ready-up</button>
          )}
          {(pub.phase === 'LOBBY' || pub.phase === 'NEXT_ROUND_READY') && (
            <button className="btn btn-ghost" onClick={() => socket.emit('host:kickAfk', scope)}>Kick AFK</button>
          )}
          {pub.phase === 'GAME_OVER' && (
            <button className="btn btn-primary" onClick={() => socket.emit('host:playAgain', scope)}>
              Play again
            </button>
          )}
          <button className="btn btn-ghost" onClick={() => {
            if (window.confirm('End this room? Players will need a new code.')) socket.emit('host:endRoom', scope);
          }}>End room</button>
      </fieldset>

      {error && <div role="alert" className="mb-4 rounded-xl px-4 py-2 text-body" style={{ background: '#fecaca', color: '#991b1b' }}>{error}</div>}

      {pub.phase === 'LOBBY' ? (
        <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
          <section className="card p-6">
            <div className="flex justify-center rounded-2xl bg-white p-3">
              <QRCodeSVG value={joinUrl} size={240} />
            </div>
            <p className="text-display mt-5 text-center tracking-[0.28em]">{pub.roomCode}</p>
            <p className="text-meta mt-2 break-all text-center" style={{ textTransform: 'none', letterSpacing: 0 }}>{joinUrl}</p>
            {!pub.joinUrlLocked && <fieldset disabled={!actionsEnabled}>
            <label htmlFor="join-origin" className="text-meta mt-5 block">Join origin</label>
            <div className="mt-2 flex gap-2">
              <input
                id="join-origin"
                value={override}
                onChange={(e) => setOverride(e.target.value)}
                placeholder="https://…"
                className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2"
              />
              <button
                className="btn btn-ghost"
                onClick={() => socket.emit('host:setJoinUrl', { ...scope, joinUrl: override.trim() || null })}
              >
                Set
              </button>
            </div>
            </fieldset>}
            <button
              disabled={!canStart}
              onClick={() => socket.emit('host:start', scope)}
              className="btn btn-primary mt-5 w-full disabled:opacity-40"
            >
              Start
            </button>
            {pub.minPlayers === 2 && <button
              disabled={!actionsEnabled}
              onClick={() => socket.emit('host:fillBots', scope)}
              className="btn btn-ghost mt-2 w-full"
            >
              Fill bots
            </button>}
            <p className="text-meta mt-3 text-center">{pub.playerCount}/{pub.maxPlayers}</p>
            <p className="text-meta mt-1 text-center">{pub.playerCount < pub.minPlayers
              ? `Needs ${pub.minPlayers} players` : pub.readyCount < pub.playerCount ? 'Waiting for players to connect and finish the guide' : 'Ready to start'}</p>
          </section>
          <section className="card p-6">
            <h2 className="text-heading mb-4">Players</h2>
            <div className="grid max-h-[70vh] gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {pub.players.map((p) => (
                <div key={p.id} className="flex items-center gap-2 rounded-2xl border border-zinc-200 px-2 py-2">
                  <AvatarView avatar={p.avatar} size={32} />
                  <div className="min-w-0">
                    <div className="text-body truncate">{p.name}</div>
                    <div className="text-meta">{!p.connected ? 'Away' : p.isBot ? 'Bot' : p.onboarded ? 'Ready' : 'In guide'}</div>
                  </div>
                  <button
                    className="btn btn-ghost ml-auto px-2 py-1"
                    aria-label={`Kick ${p.name}`}
                    disabled={!actionsEnabled}
                    onClick={() => socket.emit('host:kick', { ...scope, playerId: p.id })}
                  >
                    Kick
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : (
        <div className="grid max-h-[calc(100vh-88px)] gap-3 xl:grid-cols-[minmax(240px,320px)_1fr_260px]">
          <aside className={`grid content-start gap-2 overflow-y-auto ${pub.players.length > 10 ? 'sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2' : ''}`}>
            {players.map((p) => (
              <div key={p.id} className={`card px-2 py-2 ${p.isAlive || pub.phase === 'GAME_OVER' ? '' : 'opacity-45'}`}>
                <div className="flex items-center gap-2">
                  <AvatarView avatar={p.avatar} size={28} />
                  <div className="min-w-0 flex-1">
                    <div className="text-body truncate">{p.place !== null && `${p.place}. `}{p.name}{p.ready && pub.phase === 'NEXT_ROUND_READY' ? ' · Ready' : ''}</div>
                    {pub.phase === 'GAME_OVER' && !p.isAlive && <div className="text-meta">Eliminated</div>}
                    <div className="mt-1 flex items-center gap-2">
                      <LifePips lives={p.lives} />
                      <ShieldBadge count={p.shields} />
                    </div>
                  </div>
                  {p.isAlive && pub.phase === 'NEXT_ROUND_READY' && (
                    <button className="btn btn-ghost px-2 py-1" aria-label={`Kick ${p.name}`} disabled={!actionsEnabled}
                      onClick={() => socket.emit('host:kick', { ...scope, playerId: p.id })}>Kick</button>
                  )}
                </div>
              </div>
            ))}
          </aside>

          <section className="card p-4">
            <div role="status" aria-atomic="true">
              {pub.warningRing && (
                <div className="mb-3 rounded-xl px-4 py-2 text-center text-body ring-warn" style={{ background: '#fecaca', color: '#991b1b' }}>
                  {pub.warningRing === 2 ? 'Outer' : 'Inner'} ring falls in {pub.collapseCountdown} {pub.collapseCountdown === 1 ? 'round' : 'rounds'}
                </div>
              )}
            </div>
            {pub.suddenDeath && (
              <div className="mb-3 rounded-xl px-4 py-2 text-center text-body" style={{ background: '#e9d5ff', color: '#5b21b6' }}>
                Sudden Death
              </div>
            )}
            <div className="h-[min(68vh,620px)]">
              <HexMap map={pub.map} players={pub.players} suddenDeath={pub.suddenDeath} />
            </div>
            {pub.miniGames.length > 0 && (
              <div className="mt-3 grid gap-2 md:grid-cols-2">
                {pub.miniGames.map((g) => (
                  <div key={g.id} className="rounded-xl border border-zinc-200 px-3 py-2 text-body">
                    {g.playerIds.map((id) => pub.players.find((p) => p.id === id)?.name).join(' · ')}
                  </div>
                ))}
              </div>
            )}
          </section>

          <aside className="card p-4">
            <h2 className="text-heading mb-3">Feed</h2>
            <div className="space-y-2">
              {feed.slice().reverse().map((e, i) => (
                <div key={e.id} className="event-card rounded-xl border border-zinc-200 px-3 py-2 text-body" style={{ animationDelay: `${i * 60}ms` }}>
                  {e.text}
                </div>
              ))}
            </div>
            {pub.phase === 'GAME_OVER' && (
              <div className="mt-4 rounded-2xl px-4 py-4" style={{ background: '#fef08a', color: '#713f12' }}>
                <div className="text-meta">Winner</div>
                <div className="text-heading">{winner?.name ?? 'None'}</div>
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
