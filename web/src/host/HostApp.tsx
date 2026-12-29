import { useCallback, useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import type { MiniGameKind, PublicPlayer, StateSyncPayload } from '@shared/types';
import {
  BRAWL_MINI_GAME_KINDS,
  canDisableMiniGame,
  DUEL_MINI_GAME_KINDS,
  LAST_POOL_GAME_HINT,
} from '@shared/miniGameCatalog';
import { PRODUCT_NAME } from '@shared/product';
import { PHASE_LABELS } from '@shared/types';
import { lobbyPlayerBadge, lobbyStartBlockReason } from '@shared/lobbyStatus';
import { tributeFits } from '@shared/presentation';
import { bindSocketResync, resyncSocket, socket } from '../lib/socket';
import AvatarView from '../components/AvatarView';
import AudioControls from '../components/AudioControls';
import TimerBar from '../components/TimerBar';
import LobbyCountdown from '../components/LobbyCountdown';
import { useHostGameAudio } from '../hooks/useGameAudio';
import { LifePips, ShieldBadge } from '../components/StatusPips';
import HexMap from './HexMap';
import FeedCard from '../components/FeedCard';
import RoundWashup from './RoundWashup';
import TileLegend from '../components/TileLegend';
import FallenRow from '../components/FallenRow';
import CluesPanel from '../components/CluesPanel';
import ShowdownBoard from './ShowdownBoard';
import { HostBlindClockStage } from '../minigames/BlindClockBoard';
import CinematicSequence, { type CinematicKind } from './CinematicSequence';
import { cinematicAudio } from './cinematicAudio';
import { HostAttentionBadge, RolePoisonDiagram, hostWatchPhase } from '../components/GameVisuals';
import AwayBadge from '../components/AwayBadge';
import LobbyHowToPlay from './LobbyHowToPlay';
import EncounterBanner from '../components/EncounterBanner';
import ConfettiBurst from '../components/ConfettiBurst';
import { FloatBadges, useFloatQueue } from '../components/FloatBadge';
import WinnerCelebration from '../components/WinnerCelebration';
import { hostCenterStage, liveHostFights } from './hostStage';
import { buildWaitContext } from '@shared/waitContext';
import FighterLineup from './FighterLineup';
import HostFightStage from './HostFightStage';
import { stopVictoryFanfare } from '../lib/victoryFanfare';
import { stopScore } from '../lib/scoreEngine';
import HostGamesPanel from './HostGamesPanel';
import PausedBanner from '../components/PausedBanner';
import ReadyCountdown from '../components/ReadyCountdown';
import { setClientPaused } from '../lib/pauseClock';

type CinematicState = {
  kind: CinematicKind;
  players: PublicPlayer[];
  round: number;
};

const HOST_KEY = 'hexpulsion.host';
const CREATE_KEY = 'hexpulsion.hostCreateRequest';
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

export default function HostApp() {
  const [sync, setSync] = useState<StateSyncPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [override, setOverride] = useState('');
  const [hostAuth, setHostAuth] = useState<HostAuth | null>(null);
  const [reconnecting, setReconnecting] = useState(false);
  const [recovery, setRecovery] = useState<'retry' | 'new' | null>(null);
  const [roomAttempt, setRoomAttempt] = useState(0);
  const [cinematic, setCinematic] = useState<CinematicState | null>(null);
  const [gamesOpen, setGamesOpen] = useState(false);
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
    const unbindResync = bindSocketResync(() => {
      if (ended) return;
      if (!socket.connected) {
        resyncSocket();
        return;
      }
      connectHost();
    });
    // Let Strict Mode clean up its first subscription before creating a room.
    const initial = socket.connected ? window.setTimeout(connectHost, 0) : undefined;

    return () => {
      active = false;
      window.clearTimeout(initial);
      unbindResync();
      socket.off('state:sync', onSync);
      socket.off('room:error', onError);
      socket.off('session:ended', onSessionEnded);
      socket.off('connect', connectHost);
      socket.off('disconnect', onDisconnect);
    };
  }, [roomAttempt]);

  const pub = sync?.public;
  useEffect(() => {
    setClientPaused(Boolean(pub?.paused));
    return () => setClientPaused(false);
  }, [pub?.paused]);
  const { muted, toggleMute, musicVolume, sfxVolume, setMusicVolume, setSfxVolume, scoreCue, scorePlaying } = useHostGameAudio(pub, Boolean(cinematic));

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
      <div className="host-shell flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center text-body">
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
      className="host-shell flex h-dvh max-h-dvh flex-col overflow-hidden px-2 py-1.5 lg:px-3"
      data-score-cue={scoreCue}
      data-score-playing={scorePlaying ? 'true' : 'false'}
    >
      <header className="mb-1 flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <p className="text-meta" data-product-name="true">{PRODUCT_NAME}</p>
          <h1 className="text-heading tracking-[0.18em]">{pub.roomCode}</h1>
        </div>
        <HostAttentionBadge watchHere={hostWatchPhase(pub.phase, Boolean(cinematic))} />
        <div className="flex items-center gap-4">
          <h2 id="host-phase-heading" tabIndex={-1} className="card px-4 py-2 text-body">
            {PHASE_LABELS[pub.phase]}
            {pub.round > 0 ? ` · ${pub.round}` : ''}
            {(pub.phase === 'LOBBY' || pub.phase === 'NEXT_ROUND_READY') ? ` · ${pub.readyCount}/${pub.readyNeeded}` : ''}
          </h2>
          <button
            type="button"
            className={`btn ${gamesOpen ? 'btn-primary' : 'btn-ghost'}`}
            aria-pressed={gamesOpen}
            onClick={() => setGamesOpen((open) => !open)}
          >
            Games
          </button>
          {pub.phase !== 'LOBBY' && (
            <TimerBar
              endsAt={pub.phaseEndsAt}
              startedAt={pub.phaseStartedAt}
              serverNow={pub.serverNow}
              paused={Boolean(pub.paused)}
              tension={pub.phase === 'MOVEMENT' || pub.phase === 'MINIGAMES_AND_BOXES'}
            />
          )}
          <AudioControls
            muted={muted}
            musicVolume={musicVolume}
            sfxVolume={sfxVolume}
            onToggleMute={toggleMute}
            onMusicVolume={setMusicVolume}
            onSfxVolume={setSfxVolume}
          />
        </div>
      </header>
      <p role="status" className="sr-only">
        {showingWashup ? `Round ${pub.round} wash-up. Results replace the map.` : ''}
      </p>

      <div className="mb-1 flex min-h-[40px] shrink-0 flex-wrap items-center gap-2">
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
          {pub.phase !== 'LOBBY' && pub.phase !== 'GAME_OVER' && (
            <button
              type="button"
              className={`btn ${pub.paused ? 'btn-primary' : 'btn-ghost'}`}
              data-host-pause="true"
              onClick={() => {
                if (!hostAuth) return;
                socket.emit(pub.paused ? 'host:resumePlay' : 'host:pause', hostAuth);
              }}
            >
              {pub.paused ? 'Resume' : 'Pause'}
            </button>
          )}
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

      {error && <div className="mb-4 rounded-xl px-4 py-2 text-body" style={{ background: '#ff8a8a', color: '#6b0f0f' }}>{error}</div>}

      {gamesOpen ? (
        <HostGamesPanel
          disabledMiniGames={pub.disabledMiniGames ?? []}
          includeTrivia={Boolean(pub.includeTrivia)}
          locked={pub.phase !== 'LOBBY'}
          onToggle={(kind: MiniGameKind, enabled: boolean) => hostAuth && socket.emit('host:toggleMiniGame', { ...hostAuth, kind, enabled })}
          onEnableAll={() => hostAuth && socket.emit('host:enableAllMiniGames', hostAuth)}
        />
      ) : pub.phase === 'LOBBY' ? (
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
              paused={Boolean(pub.paused)}
              waitingForPlayers={pub.lobbyWaitingForPlayers}
            />
            <button
              disabled={Boolean(lobbyStartBlockReason(pub.players, pub.minPlayers))}
              onClick={() => {
                cinematicAudio.unlock();
                if (hostAuth) socket.emit('host:start', hostAuth);
              }}
              className="btn btn-primary mt-3 w-full disabled:opacity-40"
            >
              {pub.playerCount < pub.minPlayers ? 'Start' : `Start · ${pub.playerCount} players`}
            </button>
            {lobbyStartBlockReason(pub.players, pub.minPlayers) && (
              <p className="text-body mt-2 text-center" role="status" data-lobby-start-reason="true">
                {lobbyStartBlockReason(pub.players, pub.minPlayers)}
              </p>
            )}
            <button
              onClick={() => hostAuth && socket.emit('host:addLobbyTime', hostAuth)}
              className="btn btn-ghost mt-2 w-full"
            >
              Add Time
            </button>
            <LobbyToggle
              on={Boolean(pub.includeTrivia)}
              onLabel="Trivia: On"
              offLabel="Trivia: Off"
              disabled={Boolean(pub.includeTrivia) && !canDisableMiniGame(
                'trivia',
                pub.disabledMiniGames ?? [],
                [...DUEL_MINI_GAME_KINDS, 'trivia'],
                [...BRAWL_MINI_GAME_KINDS, 'trivia'],
              )}
              title={LAST_POOL_GAME_HINT}
              onToggle={(includeTrivia) => hostAuth && socket.emit('host:setIncludeTrivia', { ...hostAuth, includeTrivia })}
            />
            <LobbyToggle
              on={pub.includeMassBrawl !== false}
              onLabel="Mass Brawl: On"
              offLabel="Mass Brawl: Off"
              onToggle={(includeMassBrawl) => hostAuth && socket.emit('host:setIncludeMassBrawl', { ...hostAuth, includeMassBrawl })}
            />
            <LobbyToggle
              on={pub.includeMurderer !== false}
              onLabel="Murderer: On"
              offLabel="Murderer: Off"
              onToggle={(includeMurderer) => hostAuth && socket.emit('host:setIncludeMurderer', { ...hostAuth, includeMurderer })}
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
            <LobbyHowToPlay includeMurderer={pub.includeMurderer !== false} includeMassBrawl={pub.includeMassBrawl !== false} />
          </section>
          <section className="lobby-players card flex min-h-0 flex-col overflow-hidden p-3 xl:p-4">
            <h2 className="text-heading mb-3">Players</h2>
            <div className="grid min-h-0 flex-1 content-start gap-2 overflow-y-auto sm:grid-cols-2 xl:grid-cols-1">
              {pub.players.map((p) => (
                <div key={p.id} className="flex items-center gap-2 rounded-2xl border border-zinc-200 px-2 py-2">
                  <AvatarView avatar={p.avatar} size={32} />
                  <div className="min-w-0">
                    <div className="text-body truncate">{p.name}</div>
                    <div className="text-meta" data-lobby-badge={lobbyPlayerBadge(p)}>{lobbyPlayerBadge(p)}</div>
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
        <div className="min-h-0 flex-1 overflow-y-auto">
          {pub.phaseEndsAt != null && (
            <ReadyCountdown
              className="ready-countdown mb-2 rounded-xl px-3 py-2 text-center text-heading"
              endsAt={pub.phaseEndsAt}
              serverNow={pub.serverNow}
              paused={Boolean(pub.paused)}
              prefix="Ready-up in"
            />
          )}
          <RoundWashup state={pub} />
        </div>
      ) : (
        <div className="grid min-h-0 min-w-0 flex-1 gap-2 lg:grid-cols-[minmax(132px,156px)_minmax(0,1fr)_minmax(168px,200px)]">
          <aside className={`grid min-h-0 min-w-0 content-start gap-1.5 overflow-y-auto ${pub.players.length > 10 ? 'sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2' : ''}`}>
            {pub.players.map((p) => (
              <HostPlayerCard key={p.id} player={p} maxLives={pub.maxLives} phase={pub.phase} />
            ))}
          </aside>

          <section className="card flex min-h-0 min-w-0 flex-col overflow-hidden p-2">
            {(pub.phase === 'NEXT_ROUND_READY' || pub.phase === 'ROLE_REVEAL') && (
              <div className="mb-2 rounded-xl px-3 py-2 text-center" role="status" data-host-wait="true">
                <p className="text-body">{buildWaitContext({ pub, youId: '', promptType: 'wait' }).status}</p>
                {pub.phaseEndsAt != null && (
                  <ReadyCountdown
                    className="ready-countdown mt-1 text-heading"
                    endsAt={pub.phaseEndsAt}
                    serverNow={pub.serverNow}
                    paused={Boolean(pub.paused)}
                    prefix="Next game in"
                  />
                )}
              </div>
            )}
            {pub.phase === 'ROLE_REVEAL' && (
              <div className="mb-2 rounded-xl px-3 py-2 text-center text-body" style={{ background: '#ff8a8a', color: '#6b0f0f' }}>
                {pub.hasMurderer ? (
                  <>
                    <strong>One player is the Murderer.</strong> Poison stays secret until next round.
                    {pub.playerCount >= 8 && (
                      <p className="mt-1">8+ players: Recruit once at 4 lives.</p>
                    )}
                  </>
                ) : (
                  <strong>No Murderer this match.</strong>
                )}
                {pub.hasMurderer && (
                  <div className="host-role-diagram mx-auto mt-2 max-w-xl">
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
              <div className="mb-2 rounded-xl px-3 py-1.5 text-center text-body ring-warn" style={{ background: '#ff8a8a', color: '#6b0f0f' }}>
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
              <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
                <FighterLineup games={pub.miniGames} players={pub.players} />
              </div>
            ) : hostCenterStage(pub) === 'showdown' ? (
              <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                <ShowdownBoard pub={pub} />
              </div>
            ) : hostCenterStage(pub) === 'fights' ? (
              <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
                <HostFightStage games={liveHostFights(pub)} players={pub.players} serverNow={pub.serverNow} />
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
                  <div className="flex min-h-0 flex-1 flex-col justify-center gap-4">
                    {pub.miniGames.filter((game) => game.kind === 'blind' && game.blindClock).map((game) => (
                      <HostBlindClockStage key={game.id} game={game} players={pub.players} serverNow={pub.serverNow} />
                    ))}
                  </div>
                ) : (
                  <>
                    <div className="flex min-h-0 min-w-0 flex-1 items-stretch justify-stretch">
                      <HexMap map={pub.map} players={pub.players} suddenDeath={pub.suddenDeath} fit fill />
                    </div>
                    <div className="mt-1">
                      <TileLegend compact />
                    </div>
                  </>
                )}
              </>
            )}
            {hostCenterStage(pub) !== 'winner' && hostCenterStage(pub) !== 'fights' && hostCenterStage(pub) !== 'lineup' && hostCenterStage(pub) !== 'showdown' && (
              <div className="mt-1 grid shrink-0 gap-1">
                <FallenRow players={pub.players} />
                {pub.hasMurderer && <CluesPanel clues={pub.clues ?? []} players={pub.players} compact />}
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
              <div className="champion-podium mt-4 rounded-2xl px-4 py-4" style={{ background: '#ffc107', color: '#5c2200' }}>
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
      <PausedBanner
        paused={Boolean(pub.paused)}
        host
        onResume={() => hostAuth && socket.emit('host:resumePlay', hostAuth)}
      />
      {cinematic && (
        <CinematicSequence
          kind={cinematic.kind}
          players={cinematic.players}
          round={cinematic.round}
          muted={muted}
          musicVolume={musicVolume}
          sfxVolume={sfxVolume}
          onToggleMute={toggleMute}
          onMusicVolume={setMusicVolume}
          onSfxVolume={setSfxVolume}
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
          {!player.isBot && !player.connected && player.isAlive && (
            <div className="mt-1">
              <AwayBadge compact />
            </div>
          )}
          <div className="mt-1 flex items-center gap-2">
            <LifePips lives={player.lives} max={maxLives} />
            <ShieldBadge count={player.shields + (player.pendingShield ? 1 : 0)} />
          </div>
        </div>
      </div>
    </div>
  );
}

function LobbyToggle({
  on,
  onLabel,
  offLabel,
  onToggle,
  disabled = false,
  title,
}: {
  on: boolean;
  onLabel: string;
  offLabel: string;
  onToggle: (next: boolean) => void;
  disabled?: boolean;
  title?: string;
}) {
  const label = on ? onLabel : offLabel;
  return (
    <div className="lobby-toggle mt-2">
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={label}
        title={disabled ? title : undefined}
        disabled={disabled}
        className={`lobby-switch ${on ? 'is-on' : ''}`}
        onClick={() => {
          if (disabled) return;
          onToggle(!on);
        }}
      >
        <span className="lobby-switch-track" aria-hidden="true">
          <span className="lobby-switch-thumb" />
        </span>
        <span className="lobby-switch-label">{label}</span>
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
