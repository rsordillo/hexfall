import { useCallback, useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import type { PublicPlayer, StateSyncPayload } from '@shared/types';
import { PHASE_LABELS } from '@shared/types';
import { socket } from '../lib/socket';
import { sfx } from '../lib/audio';
import AvatarView from '../components/AvatarView';
import TimerBar from '../components/TimerBar';
import { LifePips, ShieldBadge } from '../components/StatusPips';
import HexMap from './HexMap';
import FeedCard from '../components/FeedCard';
import RoundWashup from './RoundWashup';
import TileLegend from '../components/TileLegend';
import CraftKey from '../components/CraftKey';
import FallenRow from '../components/FallenRow';
import CluesPanel from '../components/CluesPanel';
import ShowdownBoard from './ShowdownBoard';
import CinematicSequence, { type CinematicKind } from './CinematicSequence';
import { cinematicAudio, prefersReducedMotion } from './cinematicAudio';

type CinematicState = {
  kind: CinematicKind;
  players: PublicPlayer[];
  round: number;
};

const HOST_KEY = 'hexfall.host';

export default function HostApp() {
  const [sync, setSync] = useState<StateSyncPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [override, setOverride] = useState('');
  const [hostAuth, setHostAuth] = useState<{ roomCode: string; hostToken: string } | null>(null);
  const [cinematic, setCinematic] = useState<CinematicState | null>(null);
  const [muted, setMuted] = useState(() => cinematicAudio.isMuted());
  const started = useRef(false);
  const sawLobby = useRef(false);
  const honouredFallen = useRef(new Set<string>());
  const introRoom = useRef<string | null>(null);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const stored = sessionStorage.getItem(HOST_KEY);
    const parsed = stored ? (JSON.parse(stored) as { roomCode: string; hostToken: string }) : null;

    const onSync = (payload: StateSyncPayload) => setSync(payload);
    const onError = (payload: { message: string }) => setError(payload.message);
    socket.on('state:sync', onSync);
    socket.on('room:error', onError);
    const onSessionEnded = (payload: { reason: string }) => {
      if (payload.reason === 'room-ended') {
        sessionStorage.removeItem(HOST_KEY);
        setError('Room ended. Ask the host for a new code.');
        setSync(null);
      }
    };
    socket.on('session:ended', onSessionEnded);

    if (parsed) {
      socket.emit('host:resume', parsed, (ack: { ok: boolean; roomCode?: string; hostToken?: string }) => {
        if (ack.ok && ack.roomCode && ack.hostToken) {
          const auth = { roomCode: ack.roomCode, hostToken: ack.hostToken };
          sessionStorage.setItem(HOST_KEY, JSON.stringify(auth));
          setHostAuth(auth);
        } else {
          socket.emit('host:create', {}, saveHost);
        }
      });
    } else {
      socket.emit('host:create', {}, saveHost);
    }

    function saveHost(ack: { ok: boolean; roomCode?: string; hostToken?: string; message?: string }) {
      if (!ack.ok || !ack.roomCode || !ack.hostToken) {
        setError(ack.message ?? 'Could not host');
        return;
      }
      const auth = { roomCode: ack.roomCode, hostToken: ack.hostToken };
      sessionStorage.setItem(HOST_KEY, JSON.stringify(auth));
      setHostAuth(auth);
    }

    return () => {
      socket.off('state:sync', onSync);
      socket.off('room:error', onError);
      socket.off('session:ended', onSessionEnded);
    };
  }, []);

  const pub = sync?.public;

  const finishCinematic = useCallback(() => {
    cinematicAudio.stop();
    setCinematic(null);
  }, []);

  const toggleMute = useCallback(() => {
    cinematicAudio.unlock();
    setMuted(cinematicAudio.toggleMute());
  }, []);

  useEffect(() => {
    const unlock = () => cinematicAudio.unlock();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  useEffect(() => {
    if (pub?.phase === 'ROLE_REVEAL') sfx.start();
    if (pub?.outerWarning) sfx.warn();
    if (pub?.phase === 'GAME_OVER') sfx.win();
  }, [pub?.phase, pub?.outerWarning]);

  useEffect(() => {
    if (!pub) return;

    if (pub.phase === 'LOBBY') {
      sawLobby.current = true;
      honouredFallen.current = new Set();
      introRoom.current = null;
      setCinematic(null);
      cinematicAudio.stop();
      return;
    }

    if (sawLobby.current && introRoom.current !== pub.roomCode) {
      sawLobby.current = false;
      introRoom.current = pub.roomCode;
      if (!prefersReducedMotion() && pub.players.length > 0) {
        setCinematic({ kind: 'cast', players: pub.players, round: pub.round });
        return;
      }
    }

    if (cinematic) return;

    if (pub.phase === 'ROUND_SUMMARY_AND_COLLAPSE' || pub.phase === 'GAME_OVER') {
      const newlyFallen = pub.players.filter((player) => !player.isAlive && !honouredFallen.current.has(player.id));
      if (newlyFallen.length === 0) return;
      for (const player of newlyFallen) honouredFallen.current.add(player.id);
      if (!prefersReducedMotion()) {
        setCinematic({ kind: 'fallen', players: newlyFallen, round: pub.round });
      }
    }
  }, [pub, cinematic]);

  if (!pub) {
    return (
      <div className="flex min-h-screen items-center justify-center px-6 text-center text-body">
        {error ?? 'Loading'}
      </div>
    );
  }

  const joinUrl = pub.joinUrl;
  const winner = pub.players.find((p) => p.id === pub.winnerId);
  const feed = pub.phase === 'GAME_OVER' ? pub.lastSummary : pub.damageFeed;
  const showingWashup = pub.phase === 'ROUND_SUMMARY_AND_COLLAPSE';

  return (
    <div className="min-h-screen overflow-x-hidden px-3 py-3 lg:px-4">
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
      <p role="status" className="sr-only">
        {showingWashup ? `Round ${pub.round} wash-up. Results replace the map.` : ''}
      </p>

      {(pub.phase !== 'LOBBY' || pub.playerCount >= pub.minPlayers) && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <button
            className={`btn ${showingWashup ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => {
              if (!hostAuth) return;
              if (showingWashup) socket.emit('host:continueRound', { ...hostAuth, round: pub.round });
              else socket.emit('host:skipTimer', hostAuth);
            }}
          >
            {showingWashup ? 'Continue' : 'Skip'}
          </button>
          <button className="btn btn-ghost" onClick={() => hostAuth && socket.emit('host:kickAfk', hostAuth)}>
            Kick AFK
          </button>
          {pub.phase === 'GAME_OVER' && (
            <button className="btn btn-primary" onClick={() => hostAuth && socket.emit('host:playAgain', hostAuth)}>
              Play again
            </button>
          )}
          <button
            className="btn btn-ghost"
            onClick={() => {
              if (hostAuth && window.confirm('End this room? Players will need a new code.')) {
                socket.emit('host:endRoom', hostAuth);
              }
            }}
          >
            End room
          </button>
        </div>
      )}

      {error && <div className="mb-4 rounded-xl px-4 py-2 text-body" style={{ background: '#fecaca', color: '#991b1b' }}>{error}</div>}

      {pub.phase === 'LOBBY' ? (
        <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
          <section className="card p-6">
            <div className="flex justify-center rounded-2xl bg-white p-3">
              <QRCodeSVG value={joinUrl} size={240} />
            </div>
            <p className="text-display mt-5 text-center tracking-[0.28em]">{pub.roomCode}</p>
            <p className="text-meta mt-2 break-all text-center" style={{ textTransform: 'none', letterSpacing: 0 }}>{joinUrl}</p>
            <label className="text-meta mt-5 block">Join URL</label>
            <div className="mt-2 flex gap-2">
              <input
                value={override}
                onChange={(e) => setOverride(e.target.value)}
                placeholder="https://…"
                className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2"
              />
              <button
                className="btn btn-ghost"
                onClick={() => hostAuth && socket.emit('host:setJoinUrl', { ...hostAuth, joinUrl: override || null })}
              >
                Set
              </button>
            </div>
            <button
              disabled={pub.playerCount < pub.minPlayers}
              onClick={() => {
                cinematicAudio.unlock();
                if (hostAuth) socket.emit('host:start', hostAuth);
              }}
              className="btn btn-primary mt-5 w-full disabled:opacity-40"
            >
              Start
            </button>
            <button
              onClick={() => hostAuth && socket.emit('host:fillBots', hostAuth)}
              className="btn btn-ghost mt-2 w-full"
            >
              Fill bots
            </button>
            <p className="text-meta mt-3 text-center">{pub.playerCount}/{pub.maxPlayers}</p>
          </section>
          <section className="card p-6">
            <h2 className="text-heading mb-4">Players</h2>
            <div className="grid max-h-[70vh] gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {pub.players.map((p) => (
                <div key={p.id} className="flex items-center gap-2 rounded-2xl border border-zinc-200 px-2 py-2">
                  <AvatarView avatar={p.avatar} size={32} />
                  <div className="min-w-0">
                    <div className="text-body truncate">{p.name}</div>
                    <div className="text-meta">{p.ready ? 'Ready' : p.isBot ? 'Bot' : p.connected ? 'Joined' : 'Away'}</div>
                  </div>
                  <button
                    className="btn btn-ghost ml-auto px-2 py-1"
                    onClick={() => hostAuth && socket.emit('host:kick', { ...hostAuth, playerId: p.id })}
                  >
                    Kick
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : showingWashup ? (
        <RoundWashup state={pub} />
      ) : (
        <div className="grid max-h-[calc(100vh-88px)] min-w-0 gap-3 lg:grid-cols-[minmax(160px,200px)_minmax(0,1fr)_minmax(200px,240px)]">
          <aside className={`grid min-w-0 content-start gap-2 overflow-y-auto ${pub.players.length > 10 ? 'sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2' : ''}`}>
            {pub.players.map((p) => (
              <div key={p.id} className={`card px-2 py-2 ${p.isAlive ? '' : 'opacity-45'}`}>
                <div className="flex items-center gap-2">
                  <AvatarView avatar={p.avatar} size={28} />
                  <div className="min-w-0 flex-1">
                    <div className="text-body truncate">
                      {p.name}
                      {p.ready && pub.phase === 'NEXT_ROUND_READY' ? ' · Ready' : ''}
                      {!p.isAlive ? ' · Out' : ''}
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      <LifePips lives={p.lives} max={pub.maxLives} />
                      <ShieldBadge count={p.shields} />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </aside>

          <section className="card min-w-0 p-4">
            {pub.outerWarning && !pub.showdown && !pub.suddenDeath && (
              <div className="mb-3 rounded-xl px-4 py-2 text-center text-body ring-warn" style={{ background: '#fecaca', color: '#991b1b' }}>
                Tiles cracking this round
              </div>
            )}
            {pub.showdown ? (
              <ShowdownBoard pub={pub} />
            ) : (
              <>
                {pub.suddenDeath && (
                  <div className="mb-3 rounded-xl px-4 py-2 text-center text-body" style={{ background: '#e9d5ff', color: '#5b21b6' }}>
                    <strong>Centre Brawl · Last player standing</strong>
                    {Boolean(pub.centreDamage) && <p>
                      Bottom half: {pub.centreDamage} damage this clash. A shield absorbs one point.
                      Damage increases each clash; ties at the cutoff are broken by the game.
                    </p>}
                  </div>
                )}
                <div className="h-[min(58vh,540px)]">
                  <HexMap map={pub.map} players={pub.players} suddenDeath={pub.suddenDeath} />
                </div>
                <div className="mt-3 grid gap-2">
                  <TileLegend />
                  <CraftKey />
                </div>
              </>
            )}
            <div className="mt-3 grid gap-2">
              <FallenRow players={pub.players} />
              <CluesPanel clues={pub.clues ?? []} compact />
            </div>
            {pub.miniGames.length > 0 && !pub.showdown && !pub.suddenDeath && (
              <div className="mt-3 grid gap-2 md:grid-cols-2">
                {pub.miniGames.map((g) => (
                  <div key={g.id} className="rounded-xl border border-zinc-200 px-3 py-2 text-body">
                    <div className="flex flex-wrap items-center gap-2">
                      {g.playerIds.map((id) => {
                        const player = pub.players.find((p) => p.id === id);
                        if (!player) return null;
                        return (
                          <span key={id} className="inline-flex items-center gap-1.5">
                            <AvatarView avatar={player.avatar} size={22} />
                            {player.name}
                          </span>
                        );
                      })}
                    </div>
                    {g.ticTacToe && (
                      <div className="mt-2 grid w-28 grid-cols-3 gap-1">
                        {g.ticTacToe.board.map((cell, index) => (
                          <div
                            key={index}
                            className="flex aspect-square items-center justify-center rounded-md text-meta"
                            style={{
                              background: cell === 'X' ? '#fecaca' : cell === 'O' ? '#bfdbfe' : '#f4f4f5',
                              color: cell === 'X' ? '#991b1b' : '#1e3a8a',
                              textTransform: 'none',
                            }}
                          >
                            {cell ?? ''}
                          </div>
                        ))}
                      </div>
                    )}
                    {g.ticTacToe?.draw && <p className="mt-2 text-body">Draw! Both survive</p>}
                    {g.connectFour && (
                      <div className="mt-2 grid w-36 grid-cols-5 gap-1">
                        {[3, 2, 1, 0].flatMap((row) =>
                          Array.from({ length: 5 }, (_, col) => {
                            const cell = g.connectFour!.board[row * 5 + col];
                            return (
                              <div
                                key={`${row}-${col}`}
                                className="aspect-square rounded-full"
                                style={{ background: cell === 'R' ? '#fb7185' : cell === 'Y' ? '#facc15' : '#f4f4f5' }}
                              />
                            );
                          }),
                        )}
                      </div>
                    )}
                    {g.splitOrSteal?.revealed && (
                      <p className="mt-2 text-body">
                        {g.playerIds.map((id) => `${pub.players.find((p) => p.id === id)?.name}: ${g.splitOrSteal!.choices[id]}`).join(' · ')}
                      </p>
                    )}
                    {g.rps && (
                      <p className="mt-2 text-body">
                        R{g.rps.round} · {g.playerIds.map((id) => `${pub.players.find((p) => p.id === id)?.name} ${g.rps!.scores[id] ?? 0}`).join(' · ')}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <aside className="card min-w-0 overflow-x-hidden overflow-y-auto p-3 lg:p-4">
            <h2 className="text-heading mb-3">Feed</h2>
            <div className="space-y-2">
              {feed.slice().reverse().map((e, i) => (
                <FeedCard key={e.id} event={e} delayMs={i * 60} />
              ))}
            </div>
            {pub.phase === 'GAME_OVER' && (
              <div className="mt-4 rounded-2xl px-4 py-4" style={{ background: '#fef08a', color: '#713f12' }}>
                <div className="text-meta">Winner</div>
                <div className="text-heading">{winner?.name ?? 'None'}</div>
                {pub.murdererReveal && <div className="text-body mt-2">Murderer: {pub.murdererReveal.name}</div>}
              </div>
            )}
          </aside>
        </div>
      )}
      {cinematic && (
        <CinematicSequence
          kind={cinematic.kind}
          players={cinematic.players}
          round={cinematic.round}
          muted={muted}
          onToggleMute={toggleMute}
          onDone={finishCinematic}
        />
      )}
    </div>
  );
}
