import { useCallback, useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import type { PublicMiniGame, PublicPlayer, StateSyncPayload } from '@shared/types';
import { PHASE_LABELS } from '@shared/types';
import { tributeFits } from '@shared/presentation';
import { socket } from '../lib/socket';
import AvatarView from '../components/AvatarView';
import MuteButton from '../components/MuteButton';
import TimerBar from '../components/TimerBar';
import LobbyCountdown from '../components/LobbyCountdown';
import { useHostGameAudio } from '../hooks/useGameAudio';
import { LifePips, ShieldBadge } from '../components/StatusPips';
import HexMap from './HexMap';
import FeedCard from '../components/FeedCard';
import RoundWashup from './RoundWashup';
import TileLegend from '../components/TileLegend';
import CraftKey from '../components/CraftKey';
import FallenRow from '../components/FallenRow';
import CluesPanel from '../components/CluesPanel';
import ShowdownBoard from './ShowdownBoard';
import { HostBlindClockStage } from '../minigames/BlindClockBoard';
import CinematicSequence, { type CinematicKind } from './CinematicSequence';
import { cinematicAudio } from './cinematicAudio';
import { HostAttentionBadge, RolePoisonDiagram, SplitOrStealGrid, hostWatchPhase } from '../components/GameVisuals';
import LobbyHowToPlay from './LobbyHowToPlay';
import EncounterBanner from '../components/EncounterBanner';
import ConfettiBurst from '../components/ConfettiBurst';
import { FloatBadges, useFloatQueue } from '../components/FloatBadge';
import HotPotatoStage from '../components/HotPotatoStage';
import WinnerCelebration from '../components/WinnerCelebration';
import { hostCenterStage } from './hostStage';
import FighterLineup from './FighterLineup';
import { stopVictoryFanfare } from '../lib/victoryFanfare';
import { stopScore } from '../lib/scoreEngine';

type CinematicState = {
  kind: CinematicKind;
  players: PublicPlayer[];
  round: number;
};

const HOST_KEY = 'hexfall.host';
const CREATE_KEY = 'hexfall.hostCreateRequest';
type HostAuth = { roomCode: string; hostToken: string };
type HostReply = Partial<HostAuth> & { ok: boolean; message?: string };

function readHostSession(): HostAuth | null {
  try {
    const stored = JSON.parse(sessionStorage.getItem(HOST_KEY) ?? 'null');
    if (typeof stored?.roomCode === 'string' && typeof stored?.hostToken === 'string') return stored;
  } catch {
    sessionStorage.removeItem(HOST_KEY);
  }
  return null;
}

function QuickDrawHostProgress({
  game,
  players,
  serverNow,
}: {
  game: PublicMiniGame;
  players: PublicPlayer[];
  serverNow: number;
}) {
  const clock = useRef({ serverNow, at: performance.now() });
  if (clock.current.serverNow !== serverNow) clock.current = { serverNow, at: performance.now() };
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const id = window.setInterval(() => setNow(clock.current.serverNow + (performance.now() - clock.current.at)), 80);
    return () => window.clearInterval(id);
  }, []);
  const state = game.quickDraw!;
  const waiting = now < state.goAt;
  const over = state.phase === 'done' || now >= state.endsAt;
  const remain = Math.max(0, state.endsAt - now);
  return (
    <div className="mt-2 space-y-2">
      <p
        className="rounded-xl px-3 py-2 text-center text-heading"
        style={{
          background: over ? '#e4e4e7' : waiting ? '#fecaca' : '#bbf7d0',
          color: over ? '#3f3f46' : waiting ? '#991b1b' : '#166534',
        }}
      >
        {over ? 'Quick Draw over' : waiting ? 'WAIT...' : `TAP! · ${(remain / 1000).toFixed(1)}s`}
      </p>
      {state.target != null && <p className="text-meta">Win target: {state.target} taps</p>}
      <p className="text-body">
        {game.playerIds.map((id) => {
          const player = players.find((p) => p.id === id);
          return (
            <span key={id} className="mr-2 inline-flex items-center gap-1.5">
              {player && <AvatarView avatar={player.avatar} size={20} />}
              {player?.name} {state.scores[id] ?? 0}
            </span>
          );
        })}
      </p>
    </div>
  );
}

export default function HostApp() {
  const [sync, setSync] = useState<StateSyncPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [override, setOverride] = useState('');
  const [hostAuth, setHostAuth] = useState<HostAuth | null>(null);
  const [reconnecting, setReconnecting] = useState(false);
  const [recovery, setRecovery] = useState<'retry' | 'new' | null>(null);
  const [roomAttempt, setRoomAttempt] = useState(0);
  const [cinematic, setCinematic] = useState<CinematicState | null>(null);
  const sawLobby = useRef(false);
  const tributeRound = useRef<number | null>(null);
  const restoreCinematicFocus = useRef(false);
  const introRoom = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    let ended = false;
    const onSync = (payload: StateSyncPayload) => {
      if (!payload.youAreHost) return;
      setSync(payload);
      setReconnecting(false);
      setError(null);
    };
    const onError = (payload: { message: string }) => setError(payload.message);
    const onSessionEnded = (payload: { reason: string }) => {
      ended = true;
      if (payload.reason === 'room-ended') sessionStorage.removeItem(HOST_KEY);
      setReconnecting(false);
      setSync(null);
      stopScore();
      stopVictoryFanfare();
      setError(payload.reason === 'replaced' ? 'This host room is open in another tab.' : 'Room ended.');
    };
    const onDisconnect = () => {
      setCinematic(null);
      stopVictoryFanfare();
      stopScore();
      if (!ended) setReconnecting(true);
    };
    const connectHost = () => {
      if (!socket.connected || ended) return;
      const connection = socket.id;
      const current = () => active && !ended && socket.connected && socket.id === connection;
      const saveHost = (ack: HostReply) => {
        if (!current()) return;
        if (!ack.ok || !ack.roomCode || !ack.hostToken) {
          setReconnecting(false);
          setSync(null);
          setError(ack.message ?? 'Could not host');
          return;
        }
        const auth = { roomCode: ack.roomCode, hostToken: ack.hostToken };
        sessionStorage.setItem(HOST_KEY, JSON.stringify(auth));
        sessionStorage.removeItem(CREATE_KEY);
        setHostAuth(auth);
      };
      const request = (event: 'host:create' | 'host:resume', payload: object, reply: (ack: HostReply) => void) => {
        const send = (retried: boolean) => {
          socket.timeout(2000).emit(event, payload, (error: Error | null, ack: HostReply) => {
            if (!current()) return;
            if (error && !retried) send(true);
            else if (error) {
              saveHost({ ok: false, message: 'No response from the host server.' });
              setRecovery('retry');
            } else reply(ack);
          });
        };
        send(false);
      };
      const createRoom = () => {
        let requestId = sessionStorage.getItem(CREATE_KEY);
        if (!requestId) {
          requestId = Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, '0')).join('');
          sessionStorage.setItem(CREATE_KEY, requestId);
        }
        request('host:create', { requestId }, saveHost);
      };
      const stored = readHostSession();
      if (!stored) {
        createRoom();
        return;
      }
      request('host:resume', stored, (ack) => {
        saveHost(ack);
        if (!ack.ok) setRecovery('new');
      });
    };
    socket.on('state:sync', onSync);
    socket.on('room:error', onError);
    socket.on('session:ended', onSessionEnded);
    socket.on('connect', connectHost);
    socket.on('disconnect', onDisconnect);
    // Let Strict Mode clean up its first subscription before creating a room.
    const initial = socket.connected ? window.setTimeout(connectHost, 0) : undefined;

    return () => {
      active = false;
      window.clearTimeout(initial);
      socket.off('state:sync', onSync);
      socket.off('room:error', onError);
      socket.off('session:ended', onSessionEnded);
      socket.off('connect', connectHost);
      socket.off('disconnect', onDisconnect);
    };
  }, [roomAttempt]);

  const pub = sync?.public;
  const { muted, toggleMute, scoreCue, scorePlaying } = useHostGameAudio(pub, Boolean(cinematic));

  const finishCinematic = useCallback((early = false) => {
    if (early && hostAuth) socket.emit('host:skipPresentation', hostAuth);
    cinematicAudio.stop();
    restoreCinematicFocus.current = true;
    setCinematic(null);
  }, [hostAuth]);

  useEffect(() => {
    if (cinematic || !restoreCinematicFocus.current) return;
    restoreCinematicFocus.current = false;
    (document.getElementById('host-continue') ?? document.getElementById('host-phase-heading'))?.focus();
  }, [cinematic]);

  useEffect(() => {
    if (reconnecting && cinematic) finishCinematic();
    if (!pub || reconnecting) return;

    if (pub.phase === 'LOBBY') {
      sawLobby.current = true;
      tributeRound.current = null;
      introRoom.current = null;
      setCinematic(null);
      cinematicAudio.stop();
      stopVictoryFanfare();
      return;
    }

    if ((cinematic?.kind === 'cast' && pub.phase !== 'ROLE_REVEAL') ||
      (cinematic?.kind === 'fallen' && pub.phase !== 'ROUND_SUMMARY_AND_COLLAPSE')) {
      finishCinematic();
      return;
    }

    if (sawLobby.current && introRoom.current !== pub.roomCode) {
      sawLobby.current = false;
      introRoom.current = pub.roomCode;
      if (pub.phase === 'ROLE_REVEAL' && pub.players.some((player) => !player.isBot)) {
        setCinematic({ kind: 'cast', players: pub.players, round: pub.round });
        return;
      }
    }

    if (cinematic) return;

    if (pub.phase === 'ROUND_SUMMARY_AND_COLLAPSE' && tributeRound.current !== pub.round) {
      tributeRound.current = pub.round;
      const newlyFallen = pub.players.filter((player) => !player.isAlive &&
        pub.roundWashup?.changes.some((change) => change.id === player.id && change.livesLost > 0));
      const humanInRound = pub.players.some((player) => !player.isBot && (player.isAlive || newlyFallen.includes(player)));
      if (newlyFallen.length && humanInRound && tributeFits(pub.phaseEndsAt, pub.serverNow, newlyFallen.length)) {
        setCinematic({ kind: 'fallen', players: newlyFallen, round: pub.round });
      }
    }
  }, [pub, cinematic, finishCinematic, reconnecting, hostAuth]);

  if (!pub || !hostAuth || reconnecting) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center text-body">
        <p role="status">{reconnecting ? 'Host disconnected. Reconnecting…' : error ?? 'Loading'}</p>
        {recovery && !reconnecting && (
          <button type="button" className="btn btn-primary" onClick={() => {
            if (recovery === 'new') sessionStorage.removeItem(HOST_KEY);
            setRecovery(null);
            setError(null);
            setRoomAttempt((attempt) => attempt + 1);
          }}>{recovery === 'new' ? 'Create new room' : 'Retry'}</button>
        )}
      </div>
    );
  }

  const joinUrl = pub.joinUrl;
  const winner = pub.players.find((p) => p.id === pub.winnerId);
  const feed = pub.phase === 'GAME_OVER' ? pub.lastSummary : pub.damageFeed;
  const showingWashup = pub.phase === 'ROUND_SUMMARY_AND_COLLAPSE';
  const showdownAutoWashup = showingWashup && pub.showdown && pub.phaseEndsAt != null;

  return (
    <div
      className={`overflow-x-hidden px-2 py-2 lg:px-3 ${showingWashup ? 'min-h-screen' : 'flex h-[100dvh] flex-col overflow-hidden'}`}
      data-score-cue={scoreCue}
      data-score-playing={scorePlaying ? 'true' : 'false'}
    >
      <header className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <p className="text-meta">Hexfall</p>
          <h1 className="text-heading tracking-[0.18em]">{pub.roomCode}</h1>
        </div>
        <HostAttentionBadge watchHere={hostWatchPhase(pub.phase, Boolean(cinematic))} />
        <div className="flex items-center gap-4">
          <h2 id="host-phase-heading" tabIndex={-1} className="card px-4 py-2 text-body">
            {PHASE_LABELS[pub.phase]}
            {pub.round > 0 ? ` · ${pub.round}` : ''}
            {(pub.phase === 'LOBBY' || pub.phase === 'NEXT_ROUND_READY') ? ` · ${pub.readyCount}/${pub.readyNeeded}` : ''}
          </h2>
          {pub.phase !== 'LOBBY' && (
            <TimerBar
              endsAt={pub.phaseEndsAt}
              startedAt={pub.phaseStartedAt}
              serverNow={pub.serverNow}
              tension={pub.phase === 'MOVEMENT' || pub.phase === 'MINIGAMES_AND_BOXES'}
            />
          )}
          <MuteButton muted={muted} onToggle={toggleMute} />
        </div>
      </header>
      <p role="status" className="sr-only">
        {showingWashup ? `Round ${pub.round} wash-up. Results replace the map.` : ''}
      </p>

      <div className="mb-2 flex min-h-[44px] flex-wrap items-center gap-2">
          {(pub.phase !== 'LOBBY' || pub.playerCount >= pub.minPlayers) && (
          <button
            id={showingWashup ? 'host-continue' : undefined}
            className={`btn ${showingWashup ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => {
              if (!hostAuth) return;
              if (showingWashup) socket.emit('host:continueRound', { ...hostAuth, round: pub.round });
              else socket.emit('host:skipTimer', hostAuth);
            }}
          >
            {showingWashup && !showdownAutoWashup ? 'Continue' : 'Skip'}
          </button>
          )}
          <button className="btn btn-ghost" onClick={() => hostAuth && socket.emit('host:kickAfk', hostAuth)}>
            Kick AFK
          </button>
          {pub.phase === 'GAME_OVER' && (
            <button className="btn btn-primary" onClick={() => {
              stopVictoryFanfare();
              stopScore();
              if (hostAuth) socket.emit('host:playAgain', hostAuth);
            }}>
              Play again
            </button>
          )}
          <button
            className="btn btn-ghost"
            onClick={() => {
              if (hostAuth && window.confirm('End this room? Players will need a new code.')) {
                stopVictoryFanfare();
                stopScore();
                socket.emit('host:endRoom', hostAuth);
              }
            }}
          >
            End room
          </button>
        </div>

      {error && <div className="mb-4 rounded-xl px-4 py-2 text-body" style={{ background: '#fecaca', color: '#991b1b' }}>{error}</div>}

      {pub.phase === 'LOBBY' ? (
        <div className="lobby-layout grid min-h-0 flex-1 gap-3 overflow-hidden">
          <section className="lobby-join card flex min-h-0 flex-col overflow-y-auto p-3 xl:p-4">
            <div className="lobby-qr flex justify-center rounded-2xl bg-white p-2">
              <QRCodeSVG value={joinUrl} size={188} />
            </div>
            <p className="text-display mt-3 text-center tracking-[0.28em]">{pub.roomCode}</p>
            <p className="lobby-join-url text-meta mt-1 break-all text-center" style={{ textTransform: 'none', letterSpacing: 0 }}>{joinUrl}</p>
            <label className="text-meta mt-3 block">Join URL</label>
            <div className="mt-1 flex gap-2">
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
            <LobbyCountdown
              large
              endsAt={pub.phaseEndsAt}
              serverNow={pub.serverNow}
              waitingForPlayers={pub.lobbyWaitingForPlayers}
            />
            <button
              disabled={pub.playerCount < pub.minPlayers}
              onClick={() => {
                cinematicAudio.unlock();
                if (hostAuth) socket.emit('host:start', hostAuth);
              }}
              className="btn btn-primary mt-3 w-full disabled:opacity-40"
            >
              {pub.playerCount < pub.minPlayers ? 'Start' : `Start · ${pub.playerCount} players`}
            </button>
            <button
              onClick={() => hostAuth && socket.emit('host:addLobbyTime', hostAuth)}
              className="btn btn-ghost mt-2 w-full"
            >
              Add Time
            </button>
            <TriviaToggle
              includeTrivia={Boolean(pub.includeTrivia)}
              onToggle={(includeTrivia) => hostAuth && socket.emit('host:setIncludeTrivia', { ...hostAuth, includeTrivia })}
            />
            <BotCountControl
              botCount={pub.botCount}
              humanCount={pub.humanCount}
              maxPlayers={pub.maxPlayers}
              resetKey={error}
              onChange={(count) => hostAuth && socket.emit('host:setBotCount', { ...hostAuth, count })}
            />
            <p className="lobby-seat-count text-meta mt-2 text-center">
              {pub.playerCount}/{pub.maxPlayers}
              {pub.playerCount >= pub.maxPlayers && pub.botCount > 0 ? ' · next join replaces a bot' : ''}
            </p>
          </section>
          <section className="lobby-howto-card card flex min-h-0 flex-col overflow-hidden p-3 xl:p-4">
            <LobbyHowToPlay />
          </section>
          <section className="lobby-players card flex min-h-0 flex-col overflow-hidden p-3 xl:p-4">
            <h2 className="text-heading mb-3">Players</h2>
            <div className="grid min-h-0 flex-1 content-start gap-2 overflow-y-auto sm:grid-cols-2 xl:grid-cols-1">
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
        <div className="grid min-h-0 min-w-0 flex-1 gap-2 lg:grid-cols-[minmax(132px,156px)_minmax(0,1fr)_minmax(168px,200px)]">
          <aside className={`grid min-h-0 min-w-0 content-start gap-1.5 overflow-y-auto ${pub.players.length > 10 ? 'sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2' : ''}`}>
            {pub.players.map((p) => (
              <HostPlayerCard key={p.id} player={p} maxLives={pub.maxLives} phase={pub.phase} />
            ))}
          </aside>

          <section className="card flex min-h-0 min-w-0 flex-col overflow-y-auto p-2">
            {pub.phase === 'ROLE_REVEAL' && (
              <div className="mb-2 rounded-xl px-3 py-2 text-center text-body" style={{ background: '#fecaca', color: '#991b1b' }}>
                {pub.hasMurderer ? (
                  <>
                    <strong>One player is the Murderer.</strong> They can secretly poison someone on their hex. Nothing is announced now — the hit lands next round. They cannot poison a player with 1 life left. Survivors: watch Clues and Accuse.
                    {pub.playerCount >= 8 && (
                      <p className="mt-1">With 8 or more players, the Murderer can Recruit once after reaching 4 lives.</p>
                    )}
                  </>
                ) : (
                  <strong>No Murderer this match.</strong>
                )}
                {pub.hasMurderer && (
                  <div className="mt-2">
                    <RolePoisonDiagram role={null} />
                  </div>
                )}
              </div>
            )}
            {pub.roundUpBanner && (
              <div className="mb-2 rounded-xl px-3 py-2 text-center text-body" style={{ background: '#ede9fe', color: '#5b21b6' }} role="status" data-round-up-banner="true">
                {pub.roundUpBanner}
              </div>
            )}
            {pub.outerWarning && !pub.showdown && !pub.suddenDeath && (
              <div className="mb-2 rounded-xl px-3 py-1.5 text-center text-body ring-warn" style={{ background: '#fecaca', color: '#991b1b' }}>
                Tiles cracking this round
              </div>
            )}
            {pub.encounters.length > 0 && (
              <EncounterBanner
                kind={pub.encounters.some((encounter) => encounter.kind === 'brawl' || encounter.kind === 'ffa') ? 'brawl' : 'duel'}
                count={pub.encounters.length}
              />
            )}
            {hostCenterStage(pub) === 'winner' ? (
              <WinnerCelebration pub={pub} muted={muted} variant="host" />
            ) : hostCenterStage(pub) === 'lineup' ? (
              <div className="flex min-h-[280px] min-w-0 flex-1 flex-col overflow-hidden">
                <FighterLineup games={pub.miniGames} players={pub.players} />
              </div>
            ) : hostCenterStage(pub) === 'showdown' ? (
              <div className="min-h-0 flex-1 overflow-y-auto">
                <ShowdownBoard pub={pub} />
              </div>
            ) : (
              <>
                {pub.suddenDeath && (
                  <div className="mb-2 rounded-xl px-3 py-1.5 text-center text-body" style={{ background: '#e9d5ff', color: '#5b21b6' }}>
                    <strong>Centre Brawl · Last player standing</strong>
                    {Boolean(pub.centreDamage) && <p>
                      Bottom half: {pub.centreDamage} damage this clash. A shield absorbs one point.
                      Damage increases each clash; ties at the cutoff are broken by the game.
                    </p>}
                  </div>
                )}
                {hostCenterStage(pub) === 'blind' ? (
                  <div className="flex min-h-[280px] flex-1 flex-col justify-center gap-4">
                    {pub.miniGames.filter((game) => game.kind === 'blind' && game.blindClock).map((game) => (
                      <HostBlindClockStage key={game.id} game={game} players={pub.players} serverNow={pub.serverNow} />
                    ))}
                  </div>
                ) : (
                  <>
                    <div className="flex min-h-[280px] flex-1 items-stretch justify-stretch">
                      <HexMap map={pub.map} players={pub.players} suddenDeath={pub.suddenDeath} fit fill />
                    </div>
                    <div className="mt-1">
                      <TileLegend compact />
                    </div>
                  </>
                )}
              </>
            )}
            {hostCenterStage(pub) !== 'winner' && (
              <div className="mt-1 grid gap-1">
                <FallenRow players={pub.players} />
                {pub.hasMurderer && <CluesPanel clues={pub.clues ?? []} players={pub.players} compact />}
              </div>
            )}
            {pub.miniGames.length > 0 && !pub.showdown && pub.phase !== 'GAME_OVER' && hostCenterStage(pub) !== 'lineup' && (
              <div className="mt-3 grid gap-2 md:grid-cols-2">
                {pub.miniGames.filter((g) => g.kind !== 'blind').map((g) => (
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
                    {g.splitOrSteal && (
                      <div className="mt-2">
                        <SplitOrStealGrid
                          youChoice={g.splitOrSteal.revealed ? g.splitOrSteal.choices[g.playerIds[0] ?? ''] ?? null : null}
                          themChoice={g.splitOrSteal.revealed ? g.splitOrSteal.choices[g.playerIds[1] ?? ''] ?? null : null}
                          rowLabel={pub.players.find((p) => p.id === g.playerIds[0])?.name ?? 'You'}
                          colLabel={pub.players.find((p) => p.id === g.playerIds[1])?.name ?? 'Them'}
                        />
                        {g.splitOrSteal.revealed && (
                          <p className="mt-2 text-body">
                            {g.playerIds.map((id) => {
                              const player = pub.players.find((p) => p.id === id);
                              return (
                                <span key={id} className="mr-2 inline-flex items-center gap-1.5">
                                  {player && <AvatarView avatar={player.avatar} size={20} />}
                                  {player?.name}: {g.splitOrSteal!.choices[id]}
                                </span>
                              );
                            })}
                          </p>
                        )}
                      </div>
                    )}
                    {g.rps && (
                      <p className="mt-2 text-body">
                        R{g.rps.round} · {g.playerIds.map((id) => {
                          const player = pub.players.find((p) => p.id === id);
                          return (
                            <span key={id} className="mr-2 inline-flex items-center gap-1.5">
                              {player && <AvatarView avatar={player.avatar} size={20} />}
                              {player?.name} {g.rps!.scores[id] ?? 0}
                            </span>
                          );
                        })}
                      </p>
                    )}
                    {g.hexTap && (
                      <p className="mt-2 text-body">
                        {g.playerIds.map((id) => {
                          const player = pub.players.find((p) => p.id === id);
                          return (
                            <span key={id} className="mr-2 inline-flex items-center gap-1.5">
                              {player && <AvatarView avatar={player.avatar} size={20} />}
                              {player?.name} {g.hexTap!.scores[id] ?? 0}
                            </span>
                          );
                        })}
                        {g.hexTap.draw && <span className="ml-2">Draw</span>}
                      </p>
                    )}
                    {g.quickDraw && (
                      <QuickDrawHostProgress game={g} players={pub.players} serverNow={pub.serverNow} />
                    )}
                    {g.hotPotato && (
                      <div className="mt-2">
                        <HotPotatoStage
                          compact
                          players={g.playerIds.map((id) => pub.players.find((player) => player.id === id)).filter((player): player is PublicPlayer => Boolean(player))}
                          holderId={g.hotPotato.holderId}
                          holderName={g.hotPotato.holderName}
                          lastPasserName={g.hotPotato.lastPasserName}
                          passCount={g.hotPotato.passCount}
                          exploding={g.hotPotato.exploding}
                        />
                      </div>
                    )}
                    {g.speedTap && (
                      <p className="mt-2 text-body">
                        {g.playerIds.map((id) => {
                          const player = pub.players.find((p) => p.id === id);
                          return (
                            <span key={id} className="mr-2 inline-flex items-center gap-1.5">
                              {player && <AvatarView avatar={player.avatar} size={20} />}
                              {player?.name} {g.speedTap!.scores[id] ?? 0}
                            </span>
                          );
                        })}
                      </p>
                    )}
                    {g.cardHigherLower && (
                      <div className="mt-2 space-y-1">
                        <p className="text-meta">Higher or Lower · Card {g.cardHigherLower.flipNumber} / {g.cardHigherLower.flipCount}</p>
                        <p className="text-body">2 low · Ace high</p>
                        <div className={`playing-card mt-2 ${g.cardHigherLower.phase === 'reveal' ? 'is-flipped' : ''}`}>
                          {(g.cardHigherLower.phase === 'reveal' && g.cardHigherLower.next ? g.cardHigherLower.next : g.cardHigherLower.face).label}
                        </div>
                        <p className="text-meta">{g.cardHigherLower.lockedCount}/{g.cardHigherLower.playerCount} locked in</p>
                        <p className="text-body">
                          {g.playerIds.map((id) => {
                            const player = pub.players.find((entry) => entry.id === id);
                            return (
                              <span key={id} className="mr-2 inline-flex items-center gap-1.5">
                                {player && <AvatarView avatar={player.avatar} size={20} />}
                                {player?.name} {g.cardHigherLower!.scores[id] ?? 0}
                              </span>
                            );
                          })}
                        </p>
                      </div>
                    )}
                    {g.kind === 'trivia' && (
                      <div className="mt-2">
                        <p className="text-meta">Trivia</p>
                        {g.prompt && <p className="text-body mt-1">{g.prompt}</p>}
                        {g.progress && <p className="text-meta mt-1">{g.progress}</p>}
                      </div>
                    )}
                    {g.kind === 'guess_nearest' && g.guessNearest && (
                      <div className="mt-2 space-y-1">
                        <p className="text-meta">Guess the Nearest</p>
                        <p className="text-body">{g.guessNearest.prompt}</p>
                        {!g.guessNearest.revealed && (
                          <p className="text-meta">{g.guessNearest.submittedCount}/{g.guessNearest.playerCount} locked in</p>
                        )}
                        {g.guessNearest.revealed && (
                          <>
                            <p className="text-body"><strong>Correct answer</strong>: {g.guessNearest.answer} {g.guessNearest.unit}</p>
                            <ul className="grid gap-1">
                              {(g.guessNearest.rows ?? []).map((row) => (
                                <li
                                  key={row.id}
                                  className="rounded-lg px-2 py-1"
                                  style={{ background: row.winner ? '#fef08a' : '#f4f4f5' }}
                                >
                                  {row.rank != null ? `#${row.rank} ` : ''}{row.name}: {row.guess ?? '—'} {g.guessNearest!.unit}
                                  {row.offBy != null ? ` · off by ${row.offBy}` : ' · no guess'}
                                </li>
                              ))}
                            </ul>
                          </>
                        )}
                      </div>
                    )}
                    {(g.mode === 'brawl' || g.mode === 'ffa') && (
                      <p className="mt-1 text-meta">Brawl</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <aside className="card min-h-0 min-w-0 overflow-x-hidden overflow-y-auto p-2">
            <h2 className="text-heading mb-2">Feed</h2>
            <div className="space-y-2">
              {feed.slice().reverse().map((e, i) => (
                <FeedCard key={e.id} event={e} delayMs={i * 60} players={pub.players} />
              ))}
            </div>
            {pub.phase === 'GAME_OVER' && (
              <div className="champion-podium mt-4 rounded-2xl px-4 py-4" style={{ background: '#fef08a', color: '#713f12' }}>
                <ConfettiBurst active />
                <div className="text-meta">Winner</div>
                <div className="mt-1 flex items-center gap-2 text-heading">
                  {winner && <AvatarView avatar={winner.avatar} size={28} />}
                  {winner?.name ?? 'None'}
                </div>
                {(pub.murdererReveals?.length ? pub.murdererReveals : pub.murdererReveal ? [pub.murdererReveal] : []).length > 0 && (
                  <div className="text-body mt-2">
                    {(pub.murdererReveals?.length ?? 0) > 1 ? 'Murderers:' : 'Murderer:'}
                    <div className="mt-1 flex flex-col gap-1">
                      {(pub.murdererReveals?.length ? pub.murdererReveals : pub.murdererReveal ? [pub.murdererReveal] : []).map((reveal) => {
                        const murderer = pub.players.find((player) => player.id === reveal.id);
                        return (
                          <div key={reveal.id} className="flex items-center gap-2">
                            {murderer ? <AvatarView avatar={murderer.avatar} size={22} /> : null}
                            {reveal.name}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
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

function HostPlayerCard({
  player,
  maxLives,
  phase,
}: {
  player: PublicPlayer;
  maxLives: number;
  phase: string;
}) {
  const prev = useRef({ lives: player.lives, shields: player.shields });
  const { items, push } = useFloatQueue();
  useEffect(() => {
    if (phase === 'LOBBY') {
      prev.current = { lives: player.lives, shields: player.shields };
      return;
    }
    if (player.lives > prev.current.lives) push('+1 ♥', 'life-up');
    if (player.lives < prev.current.lives) push('-1 ♥', 'life-down');
    if (player.shields < prev.current.shields) push('Shield blocked!', 'shield');
    prev.current = { lives: player.lives, shields: player.shields };
  }, [phase, player.lives, player.shields, push]);
  return (
    <div className={`card relative px-2 py-1.5 ${player.isAlive ? '' : 'opacity-45'}`}>
      <FloatBadges items={items} />
      <div className="flex items-center gap-2">
        <AvatarView avatar={player.avatar} size={24} />
        <div className="min-w-0 flex-1">
          <div className="text-body truncate">
            {player.name}
            {player.ready && phase === 'NEXT_ROUND_READY' ? ' · Ready' : ''}
            {!player.isAlive ? ' · Out' : ''}
          </div>
          <div className="mt-1 flex items-center gap-2">
            <LifePips lives={player.lives} max={maxLives} />
            <ShieldBadge count={player.shields} />
          </div>
        </div>
      </div>
    </div>
  );
}

function TriviaToggle({
  includeTrivia,
  onToggle,
}: {
  includeTrivia: boolean;
  onToggle: (includeTrivia: boolean) => void;
}) {
  const label = includeTrivia ? 'Trivia: On' : 'Trivia: Off';
  return (
    <div className="trivia-toggle mt-2">
      <button
        type="button"
        role="switch"
        aria-checked={includeTrivia}
        aria-label={label}
        className={`trivia-switch ${includeTrivia ? 'is-on' : ''}`}
        onClick={() => onToggle(!includeTrivia)}
      >
        <span className="trivia-switch-track" aria-hidden="true">
          <span className="trivia-switch-thumb" />
        </span>
        <span className="trivia-switch-label">{label}</span>
      </button>
    </div>
  );
}

function BotCountControl({
  botCount,
  humanCount,
  maxPlayers,
  resetKey,
  onChange,
}: {
  botCount: number;
  humanCount: number;
  maxPlayers: number;
  resetKey: string | null;
  onChange: (count: number) => void;
}) {
  const maxBots = Math.max(0, maxPlayers - humanCount);
  const [draft, setDraft] = useState<number | null>(null);
  const shown = Math.max(0, Math.min(draft ?? botCount, maxBots));
  const openSeats = Math.max(0, maxPlayers - humanCount - shown);

  useEffect(() => {
    setDraft(null);
  }, [resetKey]);

  useEffect(() => {
    if (draft === null) return;
    if (botCount === draft || draft > maxBots) setDraft(null);
  }, [botCount, draft, maxBots]);

  const apply = (count: number) => {
    const next = Math.max(0, Math.min(count, maxBots));
    setDraft(next);
    onChange(next);
  };

  return (
    <div className="bot-count mt-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-meta">Bots</p>
        <p className="text-meta">{openSeats} open</p>
      </div>
      <div className="bot-stepper mt-2">
        <button
          type="button"
          className="btn btn-ghost bot-stepper-btn"
          aria-label="Remove a bot"
          disabled={shown <= 0}
          onClick={() => apply(shown - 1)}
        >
          −
        </button>
        <div className="bot-stepper-value" aria-live="polite">
          <span className="text-heading">{shown}</span>
          <span className="text-meta">of {maxBots}</span>
        </div>
        <button
          type="button"
          className="btn btn-ghost bot-stepper-btn"
          aria-label="Add a bot"
          disabled={shown >= maxBots}
          onClick={() => apply(shown + 1)}
        >
          +
        </button>
      </div>
      <button
        type="button"
        className="btn btn-ghost mt-2 w-full"
        disabled={shown >= maxBots}
        onClick={() => apply(maxBots)}
      >
        Fill remaining seats
      </button>
    </div>
  );
}
