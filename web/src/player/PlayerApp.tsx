import { FormEvent, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import { CRAFT_COSTS, craftDisabledReason, formatCraftCost } from '@shared/gameRules';
import { PRODUCT_NAME } from '@shared/product';
import { lobbyPlayerBadge } from '@shared/lobbyStatus';
import type { AgeBracket, Avatar, Axial, MurderClue, StateSyncPayload } from '@shared/types';
import { buildWaitContext } from '@shared/waitContext';
import { AGE_BRACKETS, PRESET_AVATARS } from '@shared/types';
import { bindSocketResync, resyncSocket, socket } from '../lib/socket';
import { downscaleAvatar } from '../lib/avatar';
import { clearPlayerSession, isJoinFirstError, loadPlayerToken, savePlayerSession } from '../lib/session';
import { useWakeLock } from '../lib/wakeLock';
import { useUnlockUnconfirmed } from '../lib/useUnlockOnError';
import AvatarView from '../components/AvatarView';
import CraftKey from '../components/CraftKey';
import { CloakIcon } from '../components/Icons';
import TimerBar from '../components/TimerBar';
import LobbyCountdown from '../components/LobbyCountdown';
import { LifePips, ResourceChips, ShieldBadge } from '../components/StatusPips';
import MiniGameView, { EstimateRevealBar } from '../minigames/MiniGameView';
import PublicAnswerReveal from '../components/PublicAnswerReveal';
import HexMap from '../host/HexMap';
import TileLegend from '../components/TileLegend';
import Onboarding from './Onboarding';
import WaitStatusCard from './WaitStatusCard';
import MurdererActionPanel from '../components/MurdererActionPanel';
import LifeNoticeBanner from '../components/LifeNoticeBanner';
import RoundResultCard from '../components/RoundResultCard';
import FeedCard from '../components/FeedCard';
import FallenRow from '../components/FallenRow';
import CluesPanel from '../components/CluesPanel';
import AudioControls from '../components/AudioControls';
import AudioCredits from '../components/AudioCredits';
import TradeModal from '../components/TradeModal';
import PlayerStatsModal from '../components/PlayerStatsModal';
import {
  loadAllTimeStats,
  matchRecordFromStats,
  recordCompletedMatch,
  type AllTimePlayerStats,
} from '../utils/playerStatsStorage';
import { usePhoneGameAudio } from '../hooks/useGameAudio';
import { gameSounds } from '../lib/gameSounds';
import {
  AccuseStakeStrip,
  CraftCost,
  PhoneAttentionBanner,
  RolePoisonDiagram,
  RoundLoopDiagram,
  phoneNeedsAction,
} from '../components/GameVisuals';
import EncounterBanner from '../components/EncounterBanner';
import AwayBadge from '../components/AwayBadge';
import WinnerCelebration from '../components/WinnerCelebration';
import { FloatBadges, useFloatQueue } from '../components/FloatBadge';
import { stopVictoryFanfare } from '../lib/victoryFanfare';
import LifeLossOverlay, { useLifeLossOverlay } from './LifeLossOverlay';
import PausedBanner from '../components/PausedBanner';
import ReadyCountdown from '../components/ReadyCountdown';
import { setClientPaused } from '../lib/pauseClock';

const ONBOARD_KEY = 'hexpulsion.onboarded';

export default function PlayerApp() {
  const { roomCode = '' } = useParams();
  const code = roomCode.toUpperCase();
  const [sync, setSync] = useState<StateSyncPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState<Avatar>({ type: 'emoji', value: PRESET_AVATARS[0] });
  const [ageBracket, setAgeBracket] = useState<AgeBracket | null>(null);
  const [joined, setJoined] = useState(false);
  const [craftOpen, setCraftOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [allTimeStats, setAllTimeStats] = useState<AllTimePlayerStats>(() => loadAllTimeStats());
  const [connected, setConnected] = useState(socket.connected);
  const [syncSeq, setSyncSeq] = useState(0);
  const [picked, setPicked] = useState<Axial | null>(null);
  const [showGuide, setShowGuide] = useState(() => localStorage.getItem(ONBOARD_KEY) !== '1');
  const [sessionEnded, setSessionEnded] = useState<string | null>(null);
  const [tradeOpen, setTradeOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const ageOptions = useRef<HTMLDivElement>(null);
  const handshakeAuth = useRef(false);
  const seated = useRef(false);
  const sessionEndedRef = useRef(false);
  const unbindResyncRef = useRef<(() => void) | null>(null);
  const lastPendingMove = useRef<Axial | null>(null);
  const { muted, toggleMute, musicVolume, sfxVolume, setMusicVolume, setSfxVolume } = usePhoneGameAudio(sync?.public, sync?.private);
  const { items: floatItems, push: pushFloat } = useFloatQueue();
  const prevResources = useRef<{ wood: number; food: number; iron: number } | null>(null);
  const prevLives = useRef<number | null>(null);
  const prevShields = useRef<number | null>(null);

  useEffect(() => {
    const pubState = sync?.public;
    const privState = sync?.private;
    if (!pubState || !privState || pubState.phase !== 'GAME_OVER' || !privState.matchStats) return;
    const matchId = pubState.matchId ?? `${pubState.roomCode}:${pubState.round}:${pubState.winnerId ?? 'none'}`;
    setAllTimeStats(recordCompletedMatch(matchRecordFromStats(matchId, privState.matchStats)));
  }, [sync]);

  useWakeLock(joined);

  useEffect(() => {
    setClientPaused(Boolean(sync?.public.paused));
    return () => setClientPaused(false);
  }, [sync?.public.paused]);

  useEffect(() => {
    socket.auth = (cb) => {
      const playerToken = loadPlayerToken(code);
      handshakeAuth.current = Boolean(playerToken);
      cb(playerToken ? { roomCode: code, playerToken } : {});
    };
    return () => {
      socket.auth = {};
    };
  }, [code]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const priv = sync?.private;
    const alive = Boolean(sync?.public.players.find((player) => player.id === priv?.playerId)?.isAlive);
    const phase = sync?.public.phase;
    if (!priv || !alive || phase === 'LOBBY' || phase === 'GAME_OVER') setTradeOpen(false);
  }, [sync]);

  const rejoin = useCallback(() => {
    const token = loadPlayerToken(code);
    if (!token) return;
    socket.emit(
      'player:join',
      { roomCode: code, name: 'Player', avatar: { type: 'emoji', value: '🦊' }, ageBracket: '19-35', playerToken: token },
      (ack: { ok: boolean; playerToken?: string; message?: string }) => {
        if (ack.ok && ack.playerToken) {
          savePlayerSession(code, ack.playerToken);
          setJoined(true);
          setError(null);
        } else if (ack.message) {
          if (ack.message === 'Session expired') clearPlayerSession();
          setError(ack.message);
        }
      },
    );
  }, [code]);

  const forceReconnect = useCallback(() => {
    setError(null);
    if (!socket.connected) socket.connect();
    else rejoin();
  }, [rejoin]);

  useEffect(() => {
    const onSync = (payload: StateSyncPayload) => {
      if (payload.private?.playerId) seated.current = true;
      setConnected(true);
      setSync(payload);
      setSyncSeq((seq) => seq + 1);
      setJoined(true);
      setError(null);
      if (payload.private?.pendingMove) {
        lastPendingMove.current = payload.private.pendingMove;
        setPicked(payload.private.pendingMove);
      } else if (lastPendingMove.current) {
        lastPendingMove.current = null;
        setPicked(null);
      }
      const mine = payload.public.players.find((p) => p.id === payload.private?.playerId);
      if (mine && mine.onboarded === false && localStorage.getItem(ONBOARD_KEY) === '1') {
        socket.emit('player:onboarded');
      }
    };
    const onError = (payload: { message: string }) => {
      if (isJoinFirstError(payload.message) && loadPlayerToken(code)) {
        forceReconnect();
        return;
      }
      setError(payload.message);
    };
    const onSessionEnded = (payload: { reason: string }) => {
      stopVictoryFanfare();
      sessionEndedRef.current = true;
      unbindResyncRef.current?.();
      unbindResyncRef.current = null;
      if (payload.reason === 'replaced') {
        setSessionEnded('This seat opened in another tab.');
        return;
      }
      if (payload.reason === 'kicked') clearPlayerSession();
      setSessionEnded(payload.reason === 'kicked' ? 'You were removed from the room.' : 'Room ended. Ask the host for a new code.');
    };
    const onConnect = () => {
      setConnected(true);
      if (sessionEndedRef.current) return;
      if (!loadPlayerToken(code)) return;
      if (!handshakeAuth.current) {
        rejoin();
        return;
      }
      window.setTimeout(() => {
        if (!seated.current) rejoin();
      }, 250);
    };
    const onDisconnect = () => setConnected(false);
    const onToast = (payload: { message: string }) => {
      if (/offered you a trade/i.test(payload.message)) return;
      setToast(payload.message);
    };
    setConnected(socket.connected);
    const onVisible = () => {
      if (sessionEndedRef.current) return;
      if (document.visibilityState !== 'visible') return;
      if (!socket.connected) {
        resyncSocket();
        return;
      }
      if (loadPlayerToken(code)) rejoin();
    };

    socket.on('state:sync', onSync);
    socket.on('room:error', onError);
    socket.on('session:ended', onSessionEnded);
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('toast', onToast);
    unbindResyncRef.current = bindSocketResync(onVisible);

    if (socket.connected && loadPlayerToken(code) && !handshakeAuth.current) rejoin();
    else if (socket.connected && loadPlayerToken(code) && handshakeAuth.current) {
      window.setTimeout(() => {
        if (!seated.current) rejoin();
      }, 250);
    }

    return () => {
      socket.off('state:sync', onSync);
      socket.off('room:error', onError);
      socket.off('session:ended', onSessionEnded);
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('toast', onToast);
      unbindResyncRef.current?.();
      unbindResyncRef.current = null;
    };
  }, [code, forceReconnect, rejoin]);

  const join = (e: FormEvent) => {
    e.preventDefault();
    if (!ageBracket) {
      setError('Pick an age');
      ageOptions.current?.querySelector('button')?.focus();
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
        savePlayerSession(code, ack.playerToken);
        setJoined(true);
        setError(null);
        gameSounds.join();
      },
    );
  };

  const onPhoto = async (file: File | undefined) => {
    if (!file) return;
    try {
      const dataUrl = await downscaleAvatar(file);
      setAvatar({ type: 'photo', dataUrl });
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read photo');
    }
  };

  const clearPhoto = () => {
    setAvatar({ type: 'emoji', value: PRESET_AVATARS[0] });
    if (fileRef.current) fileRef.current.value = '';
  };

  const pub = sync?.public;
  const priv = sync?.private;
  const me = useMemo(() => pub?.players.find((p) => p.id === priv?.playerId), [pub, priv]);
  const connectionIssue = !connected || isJoinFirstError(error);
  const moving = Boolean(priv?.prompt.type === 'move' && me && me.q !== null && me.r !== null);
  const { event: lifeLoss, dismiss: dismissLifeLoss } = useLifeLossOverlay({
    lives: me?.lives,
    phase: pub?.phase,
    playerId: priv?.playerId,
    roomCode: pub?.roomCode ?? code,
    connected,
    syncSeq,
  });

  useEffect(() => {
    if (!lifeLoss) return;
    setTradeOpen(false);
    setStatsOpen(false);
    setMapOpen(false);
    setShowGuide(false);
  }, [lifeLoss]);

  useEffect(() => {
    if (!priv || !me) return;
    if (!prevResources.current) {
      prevResources.current = { ...priv.resources };
      prevLives.current = me.lives;
      prevShields.current = me.shields;
      return;
    }
    if (priv.resources.wood > prevResources.current.wood) pushFloat('+1 Wood', 'wood');
    if (priv.resources.food > prevResources.current.food) pushFloat('+1 Food', 'food');
    if (priv.resources.iron > prevResources.current.iron) pushFloat('+1 Iron', 'iron');
    if (prevLives.current != null && me.lives > prevLives.current) pushFloat('+1 ♥', 'life-up');
    if (prevLives.current != null && me.lives < prevLives.current) {
      const lost = prevLives.current - me.lives;
      pushFloat(lost === 1 ? '-1 ♥' : `-${lost} ♥`, 'life-down');
    }
    if (prevShields.current != null && me.shields < prevShields.current) pushFloat('Shield blocked!', 'shield');
    prevResources.current = { ...priv.resources };
    prevLives.current = me.lives;
    prevShields.current = me.shields;
  }, [priv, me, pushFloat]);

  const statusBanner = connectionIssue ? (
    <div className="mb-3 flex items-center gap-2 rounded-xl px-3 py-2" style={{ background: '#ff8a8a', color: '#6b0f0f' }}>
      <div className="text-body min-w-0 flex-1">{error ?? (connected ? 'Connection issue' : 'Reconnecting')}</div>
      <button type="button" className="btn btn-ghost shrink-0 px-3 py-2" onClick={forceReconnect}>
        Reconnect
      </button>
    </div>
  ) : error ? (
    <div role="alert" className="mb-3 rounded-xl px-3 py-2 text-body" style={{ background: '#ff8a8a', color: '#6b0f0f' }}>{error}</div>
  ) : null;

  if (sessionEnded) {
    return (
      <main className="landing-shell mx-auto min-h-screen max-w-md px-5 py-10">
        <p className="text-meta" data-product-name="true">{PRODUCT_NAME}</p>
        <h1 className="text-heading mt-2">{sessionEnded}</h1>
      </main>
    );
  }

  if (!joined || !pub || !priv) {
    return (
      <main className="landing-shell mx-auto min-h-screen max-w-md px-5 py-10">
        <p className="text-meta">Join</p>
        <h1 className="text-display mt-1">{code}</h1>
        {statusBanner}
        <form onSubmit={join} className="mt-8 space-y-4">
          <label htmlFor="player-name" className="sr-only">Your name</label>
          <input
            id="player-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Your name"
            maxLength={16}
            className="w-full rounded-2xl border border-zinc-200 bg-white px-4 py-3"
          />
          {avatar.type === 'photo' ? (
            <div className="card flex items-center gap-3 px-4 py-3">
              <AvatarView avatar={avatar} size={72} />
              <div className="min-w-0 flex-1">
                <p className="text-body">Photo</p>
                <button type="button" className="btn btn-ghost mt-2" onClick={clearPhoto}>
                  Remove photo
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-5 gap-2">
              {PRESET_AVATARS.map((emoji) => (
                <button
                  type="button"
                  key={emoji}
                  onClick={() => setAvatar({ type: 'emoji', value: emoji })}
                  aria-pressed={avatar.type === 'emoji' && avatar.value === emoji}
                className={`rounded-xl py-2 ${avatar.type === 'emoji' && avatar.value === emoji ? 'bg-zinc-900 text-white' : 'bg-white border border-zinc-200'}`}
                  style={{ fontSize: 20 }}
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}
          <div ref={ageOptions} role="group" aria-label="Age bracket" className="grid grid-cols-2 gap-2">
            {AGE_BRACKETS.map((b) => (
              <button
                type="button"
                key={b.id}
                onClick={() => {
                  setAgeBracket(b.id);
                  if (error === 'Pick an age') setError(null);
                }}
                aria-pressed={ageBracket === b.id}
                className={`btn ${ageBracket === b.id ? 'btn-primary' : 'btn-ghost'}`}
              >
                {b.label}
              </button>
            ))}
          </div>
          <label className="card block px-4 py-3 text-body">
            {avatar.type === 'photo' ? 'Change photo' : 'Photo'}
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="mt-2 block w-full"
              onChange={(e) => void onPhoto(e.target.files?.[0])}
            />
          </label>
          {avatar.type !== 'photo' && (
            <div className="flex items-center gap-3">
              <AvatarView avatar={avatar} size={56} />
            </div>
          )}
          <button className="btn btn-primary w-full" onClick={() => gameSounds.unlock()}>Join</button>
        </form>
      </main>
    );
  }

  const prompt = priv.prompt;
  const waitContext = buildWaitContext({
    pub,
    youId: priv.playerId,
    promptType: prompt.type,
    promptMessage: prompt.message,
    submittedMove: priv.submittedMove,
    alive: Boolean(me?.isAlive),
  });
  const trades = priv.trades ?? [];
  const incomingTrades = trades.filter((trade) => trade.toPlayerId === priv.playerId && trade.status === 'pending');
  const canTrade = Boolean(me?.isAlive) && pub.phase !== 'LOBBY' && pub.phase !== 'GAME_OVER';

  if (!lifeLoss && (showGuide || (pub.phase === 'LOBBY' && me && me.onboarded === false))) {
    return (
      <Onboarding
        onDone={() => {
          localStorage.setItem(ONBOARD_KEY, '1');
          socket.emit('player:onboarded');
          setShowGuide(false);
        }}
      />
    );
  }

  const submitMove = (hex: Axial) => {
    setPicked(hex);
    gameSounds.moveThud();
    socket.emit('player:move', hex);
  };

  return (
    <main className={`player-shell relative mx-auto flex h-[100dvh] max-w-md flex-col overflow-x-hidden overflow-y-auto px-4 ${moving ? 'py-3' : 'py-4'}`}>
      <PhoneAttentionBanner
        lookAtTv={!phoneNeedsAction({
          prompt,
          submittedPoison: priv.submittedPoison,
          submittedMiniGame: priv.submittedMiniGame,
          ready: Boolean(me?.ready),
          alive: Boolean(me?.isAlive),
          serverNow: pub.serverNow,
        })}
      />

      <header className={`flex items-center justify-between gap-2 ${moving ? 'mb-2' : 'mb-4'}`}>
        <div className="relative flex min-w-0 items-center gap-2">
          <FloatBadges items={floatItems} />
          {me && <AvatarView avatar={me.avatar} size={36} />}
          <div className="min-w-0">
            <div className="text-body truncate">{me?.name}</div>
            <div className="mt-1 flex items-center gap-2">
              <LifePips lives={me?.lives ?? 0} max={pub.maxLives} />
              <ShieldBadge count={(me?.shields ?? 0) + (me?.pendingShield ? 1 : 0)} />
            </div>
          </div>
        </div>
        <div className="phone-utility-row">
          {pub.phase !== 'LOBBY' && (
            <TimerBar
              compact
              endsAt={pub.phaseEndsAt}
              startedAt={pub.phaseStartedAt}
              serverNow={pub.serverNow}
              paused={Boolean(pub.paused)}
              tension={pub.phase === 'MOVEMENT' || pub.phase === 'MINIGAMES_AND_BOXES'}
            />
          )}
          <AudioControls
            compact
            muted={muted}
            musicVolume={musicVolume}
            sfxVolume={sfxVolume}
            onToggleMute={toggleMute}
            onMusicVolume={setMusicVolume}
            onSfxVolume={setSfxVolume}
          />
          <button
            type="button"
            aria-label="Stats"
            onClick={() => setStatsOpen(true)}
            className="stats-pill"
          >
            Stats
          </button>
          <button
            aria-label="How to play"
            onClick={() => setShowGuide(true)}
            className="phone-utility-btn text-body"
          >
            ?
          </button>
          {me?.isAlive && pub.phase !== 'LOBBY' && pub.phase !== 'GAME_OVER' && (
            <button
              type="button"
              aria-label="Craft"
              data-craft-open="true"
              onClick={() => setCraftOpen(true)}
              className="phone-utility-btn phone-craft-btn text-meta"
            >
              Craft
            </button>
          )}
          {pub.phase !== 'LOBBY' && (
            <button
              aria-label="Map"
              onClick={() => setMapOpen(true)}
              className="phone-utility-btn"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
                <polygon points="12,3 20,8 20,16 12,21 4,16 4,8" stroke="#111111" strokeWidth="1.8" />
              </svg>
            </button>
          )}
        </div>
      </header>

      <div className={`phone-resource-row flex flex-wrap items-center justify-between gap-1 ${moving ? 'mb-2' : 'mb-4'}`} data-phone-resources="true">
        <div className="relative flex flex-wrap items-center gap-2">
          <ResourceChips resources={priv.resources} />
          {priv.cloaked && (
            <span
              className="chip"
              data-cloaked-badge="true"
              style={{ background: '#c7d2fe', color: '#312e81' }}
            >
              <CloakIcon size={14} />
              Cloaked
            </span>
          )}
          {canTrade && (
            <button
              type="button"
              className="btn btn-ghost relative px-3 py-1"
              onClick={() => setTradeOpen(true)}
            >
              Trade
              {incomingTrades.length > 0 && (
                <span
                  className="absolute -right-1 -top-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-meta"
                  style={{ background: '#6b0f0f', color: '#fff', textTransform: 'none', letterSpacing: 0 }}
                  aria-label={`${incomingTrades.length} incoming trade offer${incomingTrades.length === 1 ? '' : 's'}`}
                >
                  {incomingTrades.length}
                </span>
              )}
            </button>
          )}
        </div>
        {prompt.type === 'move' && <>
          <button type="button" className="btn btn-ghost px-2 py-1" popoverTarget="phone-craft-key">Craft key</button>
          <div
            id="phone-craft-key"
            popover="auto"
            className="card fixed inset-x-4 bottom-auto top-24 mx-auto my-0 max-w-sm p-2"
          >
            <CraftKey />
            <button type="button" className="btn btn-ghost mt-2 w-full" popoverTarget="phone-craft-key" popoverTargetAction="hide">Close</button>
          </div>
        </>}
      </div>

      {pub.phase !== 'LOBBY' && pub.phase !== 'GAME_OVER' && prompt.type !== 'role' && prompt.type !== 'minigame' && (
        <div className="mb-3">
          <FallenRow players={pub.players} />
        </div>
      )}

      {pub.phase === 'GAME_OVER' && (
        <WinnerCelebration pub={pub} muted={muted} youId={priv.playerId} variant="phone" />
      )}

      {prompt.type === 'move' && me && (
        <div className="mb-3 grid grid-cols-2 gap-1.5" aria-label="Powers">
          <CraftAction
            label="Shield"
            cost={CRAFT_COSTS.shield}
            disabled={!prompt.canCraftShield}
            reason={craftDisabledReason('shield', { resources: priv.resources, shields: me.shields, lives: me.lives, maxLives: pub.maxLives, pendingShield: priv.pendingShield, paused: Boolean(pub.paused) })}
            ariaLabel={`Shield, ${formatCraftCost(CRAFT_COSTS.shield)}`}
            onClick={() => socket.emit('player:craft', { item: 'shield' })}
          />
          <CraftAction
            label="Extra Life"
            cost={CRAFT_COSTS.extraLife}
            disabled={!prompt.canCraftMedkit}
            reason={craftDisabledReason('extraLife', { resources: priv.resources, shields: me.shields, lives: me.lives, maxLives: pub.maxLives, pendingExtraLives: priv.pendingExtraLives, paused: Boolean(pub.paused) })}
            ariaLabel={`Extra Life, ${formatCraftCost(CRAFT_COSTS.extraLife)}`}
            onClick={() => socket.emit('player:craft', { item: 'medkit' })}
          />
          <CraftAction
            label={priv.doubleMoveArmed ? '2-step on' : 'Double Move'}
            cost={CRAFT_COSTS.doubleMove}
            disabled={!prompt.canCraftDoubleMove}
            reason={craftDisabledReason('doubleMove', { resources: priv.resources, shields: me.shields, lives: me.lives, maxLives: pub.maxLives, doubleMoveArmed: priv.doubleMoveArmed })}
            ariaLabel={priv.doubleMoveArmed ? '2-step on' : `Double Move, ${formatCraftCost(CRAFT_COSTS.doubleMove)}`}
            primary={priv.doubleMoveArmed}
            lightCost={priv.doubleMoveArmed}
            onClick={() => socket.emit('player:usePower', { item: 'doubleMove' })}
          />
          <CraftAction
            label="Invisibility Cloak"
            cost={CRAFT_COSTS.cloak}
            disabled={!prompt.canCraftCloak}
            reason={craftDisabledReason('cloak', { resources: priv.resources, shields: me.shields, lives: me.lives, maxLives: pub.maxLives, cloaked: priv.cloaked })}
            ariaLabel={`Invisibility Cloak, ${formatCraftCost(CRAFT_COSTS.cloak)}`}
            onClick={() => socket.emit('player:craft', { item: 'cloak' })}
          />
        </div>
      )}

      {statusBanner}
      {pub.phase !== 'LOBBY' && pub.players.some((player) => !player.isBot && !player.connected && player.isAlive) && (
        <div className="mb-3 flex flex-wrap items-center gap-2" data-away-players="true">
          {pub.players.filter((player) => !player.isBot && !player.connected && player.isAlive).map((player) => (
            <span key={player.id} className="inline-flex items-center gap-1.5">
              <span className="text-meta" style={{ textTransform: 'none', letterSpacing: 0 }}>{player.name}</span>
              <AwayBadge compact />
            </span>
          ))}
        </div>
      )}
      <LifeNoticeBanner notices={priv.lifeNotices ?? []} />

      {toast && (
        <div role="status" className="mb-3 rounded-xl px-3 py-2 text-body" style={{ background: '#e0e7ff', color: '#312e81' }}>
          {toast}
        </div>
      )}

      {canTrade && incomingTrades.length > 0 && !tradeOpen && (
        <button
          type="button"
          className="trade-offer-pill mb-3"
          onClick={() => setTradeOpen(true)}
        >
          Trade offer ({incomingTrades.length}) - Tap to view
        </button>
      )}

      {pub.roundUpBanner && (
        <div className="mb-3 rounded-xl px-3 py-2 text-body" style={{ background: '#ede9fe', color: '#5b21b6' }} role="status" data-round-up-banner="true">
          {pub.roundUpBanner}
        </div>
      )}

      {priv.recruitmentNotice && (
        <div className="mb-3 rounded-xl px-3 py-2 text-body font-bold" style={{ background: '#ff8a8a', color: '#6b0f0f' }} role="status">
          {priv.recruitmentNotice}
        </div>
      )}

      {priv.role === 'MURDERER' && me?.isAlive && sync && prompt.type !== 'minigame' && (
        <MurdererActionPanel sync={sync} />
      )}

      {prompt.type === 'lobby' && (
        <Card title="Lobby">
          <LobbyCountdown
            endsAt={pub.phaseEndsAt}
            serverNow={pub.serverNow}
            paused={Boolean(pub.paused)}
            waitingForPlayers={pub.lobbyWaitingForPlayers}
          />
          <div className="mt-3">
            <RoundLoopDiagram compact />
          </div>
          <p className="text-body mt-3">{pub.readyCount}/{pub.readyNeeded} ready</p>
          <p className="text-meta mt-2">{pub.includeTrivia ? 'Trivia: On' : 'Trivia: Off'}</p>
          <p className="text-meta mt-1">{pub.includeMassBrawl !== false ? 'Mass Brawl: On' : 'Mass Brawl: Off'}</p>
          <p className="text-meta mt-1">{pub.includeMurderer !== false ? 'Murderer: On' : 'Murderer: Off'}</p>
          <ul className="mt-3 grid gap-1.5" data-phone-lobby-players="true">
            {pub.players.map((player) => (
              <li key={player.id} className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200 px-2 py-1.5">
                <span className="text-body truncate">{player.name}</span>
                <span className="text-meta" data-lobby-badge={lobbyPlayerBadge(player)}>{lobbyPlayerBadge(player)}</span>
              </li>
            ))}
          </ul>
          <ReadyButton key={`${pub.phase}:${pub.round}`} ready={Boolean(me?.ready)} label="Ready" />
          <AudioCredits compact />
        </Card>
      )}

      {prompt.type === 'ready' && (
        <Card title={pub.suddenDeath ? 'Centre brawl' : 'Next round'}>
          {pub.suddenDeath && <p>The bottom half take {pub.centreDamage ?? 1} damage. A shield absorbs one point.</p>}
          <p className="text-body" data-wait-status="true">{waitContext.status}</p>
          {pub.phaseEndsAt != null && (
            <ReadyCountdown
              className="ready-countdown mt-2 rounded-xl px-3 py-2 text-center text-heading"
              endsAt={pub.phaseEndsAt}
              serverNow={pub.serverNow}
              paused={Boolean(pub.paused)}
              prefix="Next game in"
            />
          )}
          <ReadyButton key={`${pub.phase}:${pub.round}`} ready={Boolean(me?.ready)} label="Tap Ready" readyLabel="Ready. Waiting for the others." />
        </Card>
      )}

      {prompt.type === 'role' && (
        <Card title="Your role">
          <p className="text-display">{priv.role === 'MURDERER' ? 'Murderer' : 'Survivor'}</p>
          {pub.hasMurderer && (
            <div className="mt-3">
              <RolePoisonDiagram role={priv.role} />
            </div>
          )}
          <p className="text-body mt-3">{prompt.message}</p>
          {priv.role === 'MURDERER' && pub.playerCount >= 8 && (
            <p className="text-body mt-2">At 4 lives you can Recruit one Survivor, once.</p>
          )}
          <p className="text-body mt-3" data-wait-status="true">{waitContext.status}</p>
          {pub.phaseEndsAt != null && (
            <ReadyCountdown
              className="ready-countdown mt-2 rounded-xl px-3 py-2 text-center text-heading"
              endsAt={pub.phaseEndsAt}
              serverNow={pub.serverNow}
              paused={Boolean(pub.paused)}
              prefix="Next game in"
            />
          )}
          <ReadyButton key={`${pub.phase}:${pub.round}`} ready={Boolean(me?.ready)} label="Tap Ready" readyLabel="Ready. Waiting for the others." />
        </Card>
      )}

      {prompt.type === 'move' && priv.submittedMove && (
        <div className="mb-3">
          <WaitStatusCard context={waitContext} serverNow={pub.serverNow} paused={Boolean(pub.paused)} />
        </div>
      )}

      {prompt.type === 'move' && me && me.q !== null && me.r !== null && (
        <>
          <section className="card p-3">
            <div className="mb-2 flex items-baseline justify-between gap-2 px-1">
              <h2 className="text-heading">{pub.suddenDeath ? 'Centre' : 'Move'}</h2>
              <p className="text-meta" style={{ textTransform: 'none', letterSpacing: 0 }}>
                {priv.submittedMove ? 'Tap to change' : 'Tap a hex to move'}
              </p>
            </div>
            <HexMap
              map={pub.map}
              players={pub.players}
              suddenDeath={pub.suddenDeath}
              fit
              interactive
              here={{ q: me.q, r: me.r }}
              legalMoves={prompt.legalMoves ?? []}
              selected={picked ?? priv.pendingMove}
              onHexTap={submitMove}
              youId={priv.playerId}
            />
            <div className="mt-2">
              <TileLegend compact showMoveStates />
            </div>
          </section>
          <div className="mt-auto flex flex-col gap-2 pt-3 pb-[env(safe-area-inset-bottom)]">
            <div className="flex gap-2">
              <button
                onClick={() => submitMove({ q: me.q!, r: me.r! })}
                className="btn btn-ghost flex-1"
              >
                Stay
              </button>
              {prompt.canAccuse && <AccuseButton targets={prompt.accusationTargets ?? []} clues={pub.clues ?? []} players={pub.players} />}
            </div>
            {prompt.canAccuse && pub.hasMurderer && <CluesPanel clues={pub.clues ?? []} players={pub.players} />}
          </div>
        </>
      )}

      {prompt.type === 'duel_request' && (
        <Card title="Challenge a Duel">
          <p className="text-body mb-3">
            {(prompt.duelTargets ?? []).length > 0
              ? 'Challenge another lone player, or skip.'
              : 'No one left to challenge.'}
          </p>
          <div className="space-y-2">
            {(prompt.duelTargets ?? []).map((target) => (
              <button
                key={target.id}
                className="btn btn-danger w-full"
                onClick={() => socket.emit('player:duelRequest', { targetId: target.id })}
              >
                Challenge {target.name}
              </button>
            ))}
            <button className="btn btn-ghost w-full" onClick={() => socket.emit('player:duelSkip')}>
              Skip
            </button>
          </div>
        </Card>
      )}

      {prompt.type === 'duel_challenge' && (
        <Card title="Duel Challenge">
          <p className="text-body mb-3">{prompt.message}. Loser drops a life.</p>
          <div className="grid grid-cols-2 gap-2">
            <button className="btn btn-primary" onClick={() => socket.emit('player:duelRespond', { accept: true })}>
              Accept
            </button>
            <button className="btn btn-ghost" onClick={() => socket.emit('player:duelRespond', { accept: false })}>
              Decline
            </button>
          </div>
        </Card>
      )}

      {(prompt.type === 'encounter' || (prompt.encounterPartners?.length && (prompt.type === 'poison' || prompt.type === 'wait'))) && (
        <Card title={prompt.encounterPartners?.length ? 'Duel' : 'Wait'}>
          {prompt.encounterPartners && prompt.encounterPartners.length > 1 ? (
            <EncounterBanner kind="brawl" count={1} />
          ) : prompt.encounterPartners?.length ? (
            <EncounterBanner kind="duel" count={1} />
          ) : null}
          {prompt.encounterPartners && prompt.encounterPartners.length > 0 && (
            <div className="mb-4 flex flex-wrap items-center gap-2">
              {prompt.encounterPartners.map((partner) => {
                const person = pub.players.find((p) => p.id === partner.id);
                return (
                  <span key={partner.id} className="inline-flex items-center gap-2 rounded-full border border-zinc-200 px-2 py-1">
                    {person && <AvatarView avatar={person.avatar} size={28} />}
                    <span className="text-body">{partner.name}</span>
                    {person && !person.isBot && !person.connected && <AwayBadge compact />}
                  </span>
                );
              })}
            </div>
          )}
          <p className="text-body">{prompt.message ?? 'Game starting'}</p>
        </Card>
      )}

      {prompt.type === 'minigame' && (!priv.submittedMiniGame || prompt.miniGame?.estimateReveal || prompt.miniGame?.answerFeedback || prompt.miniGame?.ticTacToe || prompt.miniGame?.splitOrSteal || prompt.miniGame?.connectFour || prompt.miniGame?.rps || prompt.miniGame?.kind === 'blind' || prompt.miniGame?.kind === 'hex_tap' || prompt.miniGame?.kind === 'quick_draw' || prompt.miniGame?.kind === 'hot_potato' || prompt.miniGame?.kind === 'speed_tap' || prompt.miniGame?.kind === 'card_higher_lower' || prompt.miniGame?.kind === 'memory' || prompt.miniGame?.kind === 'guess_nearest' || prompt.miniGame?.kind === 'estimate' || prompt.miniGame?.kind === 'cut_the_wire' || prompt.miniGame?.kind === 'hex_snipe' || prompt.miniGame?.kind === 'wordle' || prompt.miniGame?.kind === 'pointless' || prompt.miniGame?.kind === 'trivia') && <MiniGameView prompt={prompt} serverNow={pub.serverNow} players={pub.players} />}
      {prompt.type === 'minigame' && priv.submittedMiniGame && !prompt.miniGame?.estimateReveal && !prompt.miniGame?.answerFeedback && !prompt.miniGame?.ticTacToe && !prompt.miniGame?.splitOrSteal && !prompt.miniGame?.connectFour && !prompt.miniGame?.rps && prompt.miniGame?.kind !== 'blind' && prompt.miniGame?.kind !== 'hex_tap' && prompt.miniGame?.kind !== 'quick_draw' && prompt.miniGame?.kind !== 'hot_potato' && prompt.miniGame?.kind !== 'speed_tap' && prompt.miniGame?.kind !== 'card_higher_lower' && prompt.miniGame?.kind !== 'memory' && prompt.miniGame?.kind !== 'guess_nearest' && prompt.miniGame?.kind !== 'estimate' && prompt.miniGame?.kind !== 'cut_the_wire' && prompt.miniGame?.kind !== 'hex_snipe' && prompt.miniGame?.kind !== 'wordle' && prompt.miniGame?.kind !== 'pointless' && prompt.miniGame?.kind !== 'trivia' && <LockedCard received={priv.miniGameAnswerReceived} />}
      {(prompt.type === 'wait' || prompt.type === 'spectate') && pub.phase === 'MINIGAMES_AND_BOXES' && (
        <PublicAnswerReveal games={pub.miniGames} />
      )}
      {pub.phase !== 'GAME_OVER' && prompt.type === 'wait' && !prompt.encounterPartners?.length && pub.phase !== 'REVEAL_AND_BOX' && (
        <WaitStatusCard context={waitContext} serverNow={pub.serverNow} paused={Boolean(pub.paused)} />
      )}
      {(prompt.type === 'summary' || prompt.type === 'ready' || prompt.type === 'spectate') && (priv.roundResults?.length ?? 0) > 0 && (
        <div className="mb-3 grid gap-3" data-round-results="true">
          <h2 className="text-heading">Your round results</h2>
          {priv.roundResults.map((contest) => (
            <RoundResultCard key={contest.id} contest={contest} players={pub.players} youId={priv.playerId} />
          ))}
        </div>
      )}
      {prompt.type === 'summary' && prompt.estimateReveal && <EstimateRevealBar reveal={prompt.estimateReveal} />}
      {prompt.type === 'summary' && (
        <WaitStatusCard context={waitContext} serverNow={pub.serverNow} paused={Boolean(pub.paused)} />
      )}
      {prompt.type === 'summary' && (
        <Card title="Summary">
          <div className="space-y-2">
            <ResourceChips resources={priv.resources} />
            {me && pub.lastSummary.filter((event) => event.text.startsWith(`${me.name} finished the round`)).map((event) => (
              <p key={event.id} className="text-body font-bold">{event.text}</p>
            ))}
            {pub.lastSummary.slice().reverse().map((event) => (
              <FeedCard key={event.id} event={event} players={pub.players} />
            ))}
            {pub.lastSummary.length === 0 && <p className="text-body">Watch the board</p>}
          </div>
        </Card>
      )}
      {pub.phase !== 'GAME_OVER' && prompt.type === 'spectate' && <WaitStatusCard title="Out" context={waitContext} serverNow={pub.serverNow} paused={Boolean(pub.paused)} />}

      {craftOpen && me?.isAlive && (
        <div className="fixed inset-0 z-30 bg-black/30 p-4" onClick={() => setCraftOpen(false)}>
          <div className="card mx-auto mt-6 max-h-[88dvh] max-w-sm overflow-y-auto p-3" data-craft-panel="true" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-heading">Craft</h3>
              <button type="button" className="btn btn-ghost px-3 py-1" onClick={() => setCraftOpen(false)}>Close</button>
            </div>
            <div className="mt-3">
              <ResourceChips resources={priv.resources} />
            </div>
            <p className="text-body mt-3">A Shield lasts until it saves you.</p>
            {priv.craftCountsFromNextGame && (
              <p className="text-body mt-2" data-craft-next-game="true">Shield and Extra Life count from the next game.</p>
            )}
            {pub.paused && (
              <p className="text-body mt-3" data-craft-paused="true">Crafting is paused.</p>
            )}
            <CraftAction
              className="mt-4 w-full"
              label="Shield"
              cost={CRAFT_COSTS.shield}
              disabled={!priv.canCraftShield}
              reason={craftDisabledReason('shield', { resources: priv.resources, shields: me.shields, lives: me.lives, maxLives: pub.maxLives, pendingShield: priv.pendingShield, paused: Boolean(pub.paused) })}
              ariaLabel={`Shield, ${formatCraftCost(CRAFT_COSTS.shield)}`}
              onClick={() => socket.emit('player:craft', { item: 'shield' })}
            />
            <CraftAction
              className="mt-2 w-full"
              label="Extra Life"
              cost={CRAFT_COSTS.extraLife}
              disabled={!priv.canCraftMedkit}
              reason={craftDisabledReason('extraLife', { resources: priv.resources, shields: me.shields, lives: me.lives, maxLives: pub.maxLives, pendingExtraLives: priv.pendingExtraLives, paused: Boolean(pub.paused) })}
              ariaLabel={`Extra Life, ${formatCraftCost(CRAFT_COSTS.extraLife)}`}
              onClick={() => socket.emit('player:craft', { item: 'medkit' })}
            />
            {pub.phase === 'MOVEMENT' ? (
              <>
                <CraftAction
                  className="mt-2 w-full"
                  label={priv.doubleMoveArmed ? '2-step on' : 'Double Move'}
                  cost={CRAFT_COSTS.doubleMove}
                  disabled={Boolean(pub.paused) || !(prompt.canCraftDoubleMove)}
                  reason={pub.paused ? 'Paused' : craftDisabledReason('doubleMove', { resources: priv.resources, shields: me.shields, lives: me.lives, maxLives: pub.maxLives, doubleMoveArmed: priv.doubleMoveArmed })}
                  ariaLabel={`Double Move, ${formatCraftCost(CRAFT_COSTS.doubleMove)}`}
                  onClick={() => socket.emit('player:usePower', { item: 'doubleMove' })}
                />
                <CraftAction
                  className="mt-2 w-full"
                  label="Invisibility Cloak"
                  cost={CRAFT_COSTS.cloak}
                  disabled={Boolean(pub.paused) || !prompt.canCraftCloak}
                  reason={pub.paused ? 'Paused' : craftDisabledReason('cloak', { resources: priv.resources, shields: me.shields, lives: me.lives, maxLives: pub.maxLives, cloaked: priv.cloaked })}
                  ariaLabel={`Invisibility Cloak, ${formatCraftCost(CRAFT_COSTS.cloak)}`}
                  onClick={() => socket.emit('player:craft', { item: 'cloak' })}
                />
              </>
            ) : (
              <p className="text-body mt-3">Double Move and Cloak stay on the Move screen.</p>
            )}
          </div>
        </div>
      )}

      {tradeOpen && canTrade && !lifeLoss && (
        <TradeModal
          youId={priv.playerId}
          players={pub.players}
          resources={priv.resources}
          trades={trades}
          error={error}
          onClose={() => {
            setTradeOpen(false);
            setError(null);
          }}
          onOffer={(toPlayerIds, offer, request) => {
            gameSounds.trade();
            socket.emit('player:tradeOffer', { toPlayerIds, offer, request });
          }}
          onRespond={(offerId, action) => {
            gameSounds.trade();
            socket.emit('player:tradeRespond', { offerId, action });
          }}
          onCancel={(offerId) => {
            gameSounds.ui();
            socket.emit('player:tradeCancel', { offerId });
          }}
          bankTradeAvailable={pub.phase === 'MOVEMENT'}
          onBankTrade={(giveResource, receiveResource) => {
            gameSounds.trade();
            socket.emit('player:bankTrade', { giveResource, receiveResource });
          }}
        />
      )}

      <PlayerStatsModal
        open={statsOpen && !lifeLoss}
        onClose={() => setStatsOpen(false)}
        matchStats={priv.matchStats ?? null}
        allTime={allTimeStats}
        onResetAllTime={setAllTimeStats}
        inLobby={pub.phase === 'LOBBY'}
      />

      {mapOpen && !lifeLoss && (
        <div className="fixed inset-0 z-30 flex flex-col p-4" style={{ background: '#0b1020' }}>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-heading">Map</h2>
            <button className="btn btn-ghost" onClick={() => setMapOpen(false)}>
              Close
            </button>
          </div>
          <div className="card flex min-h-0 flex-1 items-center p-2">
            <HexMap
              map={pub.map}
              players={pub.players}
              suddenDeath={pub.suddenDeath}
              fit
              here={me && me.q !== null && me.r !== null ? { q: me.q, r: me.r } : null}
              youId={priv.playerId}
            />
          </div>
          <div className="mt-3">
            <TileLegend compact />
          </div>
        </div>
      )}

      {lifeLoss && <LifeLossOverlay key={lifeLoss.id} event={lifeLoss} onDismiss={dismissLifeLoss} />}
      <PausedBanner paused={Boolean(pub?.paused)} />
    </main>
  );
}

function ReadyButton({ ready, label, readyLabel = 'Ready. Waiting for the others.' }: { ready: boolean; label: string; readyLabel?: string }) {
  const [pending, setPending] = useState(false);
  useUnlockUnconfirmed(ready, () => setPending(false));
  const status = ready ? readyLabel : pending ? 'Sending…' : '';
  return (
    <>
      <button
        disabled={ready || pending}
        onClick={() => {
          gameSounds.ready();
          setPending(true);
          socket.emit('player:ready');
        }}
        className={`btn btn-primary mt-4 w-full py-4 text-heading ${ready || pending ? 'is-locked' : ''}`}
      >
        {ready && <span aria-hidden>✓ </span>}
        {status || label}
      </button>
      <p role="status" className="sr-only">{status}</p>
    </>
  );
}

function CraftAction({
  label,
  cost,
  disabled,
  reason,
  ariaLabel,
  onClick,
  className = '',
  primary = false,
  lightCost = false,
}: {
  label: string;
  cost: { wood: number; food: number; iron: number };
  disabled: boolean;
  reason: string | null;
  ariaLabel: string;
  onClick: () => void;
  className?: string;
  primary?: boolean;
  lightCost?: boolean;
}) {
  return (
    <div className={`flex min-w-0 flex-col gap-1 ${className}`}>
      <button
        type="button"
        className={`btn craft-btn spring-pop disabled:opacity-35 ${primary ? 'btn-primary' : 'btn-ghost'}`}
        disabled={disabled}
        aria-label={ariaLabel}
        onClick={onClick}
      >
        {label}
        <CraftCost {...cost} light={lightCost} />
      </button>
      {disabled && reason && (
        <p className="craft-disabled-reason text-center" data-craft-reason={label} style={{ textTransform: 'none', letterSpacing: 0 }}>
          {reason}
        </p>
      )}
    </div>
  );
}

function LockedCard({ received }: { received: boolean }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <section className="card p-4">
      <h2 ref={heading} tabIndex={-1} aria-describedby="locked-answer" className="text-heading mb-3">{received ? 'Locked in' : 'Waiting'}</h2>
      <p id="locked-answer" className="text-body">
        {received ? <><span aria-hidden>✓ </span>Answer received. Waiting for the other players…</> : 'Waiting for the other players…'}
      </p>
    </section>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card action-card-pop p-4">
      <h2 className="text-heading mb-3">{title}</h2>
      {children}
    </section>
  );
}

function AccuseButton({ targets, clues, players }: { targets: { id: string; name: string }[]; clues: MurderClue[]; players: StateSyncPayload['public']['players'] }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)} className="btn btn-danger flex-1">
        Accuse
      </button>
      {open && (
        <div className="fixed inset-0 z-20 bg-black/20 p-4" onClick={() => setOpen(false)}>
          <div className="card mx-auto mt-16 max-w-md p-5" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-heading">Accuse</h3>
            <div className="mt-3">
              <AccuseStakeStrip />
            </div>
            <div className="mt-3">
              <CluesPanel clues={clues} players={players} />
            </div>
            <div className="mt-3 space-y-2">
              {targets.map((t) => (
                <button
                  key={t.id}
                  onClick={() => {
                    gameSounds.accuseSuspense();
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
