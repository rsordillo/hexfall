import { useEffect, useRef, useState } from 'react';
import type { AnswerFeedback, MiniGameKind, PlayerPrompt, PublicPlayer } from '@shared/types';
import { GAME_RULES, GAME_TITLES, speedTieBreakNote, trustOrTrickChoiceLabel } from '@shared/gameRules';
import { roundMs } from '@shared/ms';
import { HEX_TAP_SOLO_PASS, pendingQuickDrawScore, quickDrawEffectiveUnlockAt, reactionTapResult, reconcilePendingQuickDrawTaps, speedTapAccepts } from '@shared/tap';
import { socket } from '../lib/socket';
import { formatBlindTarget } from '@shared/blindClock';
import { gameSounds } from '../lib/gameSounds';
import { useUnlockUnconfirmed } from '../lib/useUnlockOnError';
import { useKeyboardInset } from '../hooks/useKeyboardInset';
import HexTapGame from './HexTapGame';
import PointlessGame from './PointlessGame';
import { BlindClockBoard, useBlindServerNow } from './BlindClockBoard';
import { tapPressHandlers } from './tapPress';
import { isClientPaused, onClientPaused, playNow } from '../lib/pauseClock';
import { MinigameDiagram, SplitOrStealGrid } from '../components/GameVisuals';
import HotPotatoStage from '../components/HotPotatoStage';
import CutTheWireStage from '../components/CutTheWireStage';
import HexSnipeBoard from '../components/HexSnipeBoard';
import { WordleGrid, WordleKeyboard } from '../components/WordleBoard';
import { HEX_SNIPE_SHOT_COUNT, HEX_SNIPE_TOKEN_COUNT } from '@shared/hexSnipe';
import { WORDLE_LENGTH } from '@shared/wordle';

const FEEDBACK_MS = 1100;

function toneStyle(tone: AnswerFeedback['tone']) {
  if (tone === 'good') return { background: '#3ddc64', color: '#053d14' };
  if (tone === 'close') return { background: '#fef3c7', color: '#92400e' };
  return { background: '#ff8a8a', color: '#6b0f0f' };
}

function AnswerFeedbackCard({ feedback }: { feedback: AnswerFeedback }) {
  return (
    <section className="card space-y-4 p-5">
      <span className="chip" style={toneStyle(feedback.tone)}>{feedback.message}</span>
      {feedback.prompt && <p className="text-body">{feedback.prompt}</p>}
      {feedback.options && (
        <div className="grid gap-2">
          {feedback.options.map((opt, i) => {
            const isCorrect = i === feedback.correctIndex;
            const isPick = i === feedback.pickedIndex;
            const background = isCorrect ? '#3ddc64' : isPick ? '#ff8a8a' : '#efe6c8';
            const color = isCorrect ? '#053d14' : isPick ? '#6b0f0f' : '#111111';
            return (
              <div key={`${opt}-${i}`} className="btn text-left" style={{ background, color }}>
                {opt}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default function MiniGameView(props: { prompt: PlayerPrompt; serverNow: number; players?: PublicPlayer[] }) {
  const game = props.prompt.miniGame;
  const note = game?.speedNote ?? (game ? speedTieBreakNote(game.kind, game.mode) : null);
  const view = <MiniGamePlay {...props} />;
  if (!note || !game || props.serverNow < game.playStartsAt) return view;
  return (
    <div className="space-y-2">
      <p className="text-meta px-1" data-speed-tiebreak="true" style={{ textTransform: 'none', letterSpacing: 0 }}>{note}</p>
      {view}
    </div>
  );
}

function MiniGamePlay({ prompt, serverNow, players = [] }: { prompt: PlayerPrompt; serverNow: number; players?: PublicPlayer[] }) {
  const game = prompt.miniGame;
  const feedback = game?.answerFeedback;
  const [holdFeedback, setHoldFeedback] = useState(Boolean(feedback));
  const seenSeq = useRef(0);
  const startKey = game ? `hexpulsion.start.${game.id}` : '';
  const [ready, setReady] = useState(() => Boolean(game && (sessionStorage.getItem(startKey) === '1' || serverNow >= game.playStartsAt)));
  const clock = useRef({ serverNow, at: playNow() });
  if (clock.current.serverNow !== serverNow) clock.current = { serverNow, at: playNow() };
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    setNow(serverNow);
  }, [serverNow]);

  const feedbackSeq = feedback?.seq ?? 0;
  useEffect(() => {
    if (!feedbackSeq || feedbackSeq === seenSeq.current) return;
    seenSeq.current = feedbackSeq;
    setHoldFeedback(true);
    if (game?.kind === 'estimate' || game?.kind === 'guess_nearest' || game?.kind === 'blind' || game?.kind === 'memory') return;
    const t = window.setTimeout(() => setHoldFeedback(false), FEEDBACK_MS);
    return () => window.clearTimeout(t);
  }, [feedbackSeq, game?.kind]);

  const needsReadyClock = Boolean(game && (!ready || now < game.playStartsAt));
  useEffect(() => {
    if (!needsReadyClock) return;
    const id = window.setInterval(() => {
      if (isClientPaused()) return;
      setNow(clock.current.serverNow + (playNow() - clock.current.at));
    }, 200);
    return () => window.clearInterval(id);
  }, [needsReadyClock]);

  useEffect(() => {
    if (!game || ready) return;
    if (now >= game.readyEndsAt) {
      sessionStorage.setItem(startKey, '1');
      setReady(true);
    }
  }, [game, now, startKey, ready]);

  if (!game) {
    return (
      <section className="card space-y-3 p-5">
        <h2 className="text-heading">Get ready</h2>
        <p className="text-body">Waiting for the game…</p>
      </section>
    );
  }
  if (!ready) {
    if (now >= game.readyEndsAt) {
      return (
        <section className="card space-y-3 p-5">
          <h2 className="text-heading">{game.title || GAME_TITLES[game.kind]}</h2>
          <p className="text-body">Starting…</p>
        </section>
      );
    }
    const seconds = Math.max(0, Math.ceil((game.readyEndsAt - now) / 1000));
    return (
      <StartGate
        title={game.title || GAME_TITLES[game.kind]}
        rule={game.rules || GAME_RULES[game.kind]}
        kind={game.kind}
        seconds={seconds}
        speedNote={game.speedNote ?? speedTieBreakNote(game.kind, game.mode)}
        onStart={() => {
          sessionStorage.setItem(startKey, '1');
          setReady(true);
          socket.emit('player:minigame', { gameId: game.id, tapToStart: true });
        }}
      />
    );
  }
  if (Math.max(now, serverNow) < game.playStartsAt) {
    return (
      <section className="card space-y-3 p-5">
        <h2 className="text-heading">{game.title || GAME_TITLES[game.kind]}</h2>
        <p className="text-body">Waiting for everyone to start…</p>
      </section>
    );
  }
  if (game.kind === 'trivia' && (game.triviaAnswers?.length ?? 0) > 0 && game.trivia) {
    return (
      <TriviaGame
        gameId={game.id}
        trivia={game.trivia}
        answers={game.triviaAnswers}
        locked={Boolean(game.locked)}
      />
    );
  }
  if (feedback && game.kind !== 'estimate' && game.kind !== 'guess_nearest' && game.kind !== 'blind' && game.kind !== 'memory' && (holdFeedback || game.locked)) {
    return <AnswerFeedbackCard feedback={feedback} />;
  }
  if (game.kind === 'precision') return <PrecisionStop key={game.id} gameId={game.id} edge={game.edgeActive} remainingMs={game.remainingMs} durationMs={game.durationMs} />;
  if (game.kind === 'trivia') {
    if (!game.trivia?.options?.length) {
      if (game.triviaAnswers?.length) {
        return (
          <section className="card space-y-3 p-5" data-trivia-reveal="true">
            <h2 className="text-heading">Trivia answers</h2>
            <ol className="list-decimal space-y-2 pl-5">
              {game.triviaAnswers.map((item, index) => (
                <li key={`${item.prompt}-${index}`} className="text-body">
                  {item.prompt} <strong>{item.answer}</strong>
                </li>
              ))}
            </ol>
          </section>
        );
      }
      return (
        <section className="card space-y-3 p-5">
          <h2 className="text-heading">Trivia</h2>
          <p className="text-body">Loading questions…</p>
        </section>
      );
    }
    return (
      <TriviaGame
        gameId={game.id}
        trivia={game.trivia}
        answers={game.triviaAnswers}
        locked={Boolean(game.locked)}
      />
    );
  }
  if (game.kind === 'estimate' || game.kind === 'guess_nearest') {
    return <EstimateGame gameId={game.id} game={game} />;
  }
  if (game.kind === 'pointless') {
    return <PointlessGame gameId={game.id} game={game} serverNow={serverNow} />;
  }
  if (game.kind === 'blind') {
    return (
      <BlindClock
        gameId={game.id}
        clock={game.blindClock}
        serverNow={serverNow}
        feedback={game.answerFeedback}
        mode={game.mode}
        submitted={Boolean(game.locked || game.answerFeedback)}
      />
    );
  }
  if (game.kind === 'memory') {
    return (
      <MemoryFlash
        gameId={game.id}
        sequence={game.memory?.sequence ?? []}
        flashMs={game.memory?.flashMs ?? 6140}
        introMs={game.memory?.introMs ?? 2500}
        stepOnMs={game.memory?.stepOnMs ?? 420}
        stepOffMs={game.memory?.stepOffMs ?? 100}
        remainingMs={game.remainingMs}
        durationMs={game.durationMs}
        locked={Boolean(game.locked)}
        feedback={game.answerFeedback}
      />
    );
  }
  if (game.kind === 'math') {
    if (!game.math?.options?.length) {
      return (
        <section className="card space-y-3 p-5">
          <h2 className="text-heading">Math</h2>
          <p className="text-body">Loading questions…</p>
        </section>
      );
    }
    return <MathSprint gameId={game.id} math={game.math} remainingMs={game.remainingMs} durationMs={game.durationMs} />;
  }
  if (game.kind === 'higher_lower') {
    if (!game.higherLower) {
      return (
        <section className="card space-y-3 p-5">
          <h2 className="text-heading">Higher or Lower</h2>
          <p className="text-body">Loading…</p>
        </section>
      );
    }
    return <HigherLower gameId={game.id} question={game.higherLower} remainingMs={game.remainingMs} durationMs={game.durationMs} />;
  }
  if (game.kind === 'tic_tac_toe') {
    if (!game.ticTacToe) {
      return (
        <section className="card space-y-3 p-5">
          <h2 className="text-heading">Tic-Tac-Toe</h2>
          <p className="text-body">Loading board…</p>
        </section>
      );
    }
    return <TicTacToeGame gameId={game.id} board={game.ticTacToe} serverNowHint={game.remainingMs} />;
  }
  if (game.kind === 'split_or_steal') {
    if (!game.splitOrSteal) {
      return (
        <section className="card space-y-3 p-5">
          <h2 className="text-heading">{GAME_TITLES.split_or_steal}</h2>
          <p className="text-body">Loading…</p>
        </section>
      );
    }
    return <SplitOrStealGame key={game.id} gameId={game.id} state={game.splitOrSteal} />;
  }
  if (game.kind === 'connect_four') {
    if (!game.connectFour) {
      return (
        <section className="card space-y-3 p-5">
          <h2 className="text-heading">{GAME_TITLES.connect_four}</h2>
          <p className="text-body">Loading board…</p>
        </section>
      );
    }
    return <ConnectFourGame gameId={game.id} state={game.connectFour} />;
  }
  if (game.kind === 'rps') {
    if (!game.rps) {
      return (
        <section className="card space-y-3 p-5">
          <h2 className="text-heading">Rock Paper Scissors</h2>
          <p className="text-body">Loading…</p>
        </section>
      );
    }
    return <RpsGame key={`${game.id}:${game.rps.round}`} gameId={game.id} state={game.rps} />;
  }
  if (game.kind === 'hex_tap') {
    if (!game.hexTap) {
      return (
        <section className="card space-y-3 p-5">
          <h2 className="text-heading">Hex Tap</h2>
          <p className="text-body">Loading…</p>
        </section>
      );
    }
    return (
      <HexTapGame
        gameId={game.id}
        state={game.hexTap}
        remainingMs={game.remainingMs}
        durationMs={game.durationMs}
        soloTarget={game.mode === 'solo' ? HEX_TAP_SOLO_PASS : null}
      />
    );
  }
  if (game.kind === 'quick_draw') {
    if (!game.quickDraw) {
      return (
        <section className="card space-y-3 p-5">
          <h2 className="text-heading">Quick Draw</h2>
          <p className="text-body">Loading…</p>
        </section>
      );
    }
    return <QuickDrawGame gameId={game.id} state={game.quickDraw} serverNow={serverNow} mode={game.mode} rules={game.rules} />;
  }
  if (game.kind === 'hot_potato') {
    return <HotPotatoGame gameId={game.id} state={game.hotPotato!} serverNow={serverNow} players={players} />;
  }
  if (game.kind === 'speed_tap') {
    return <SpeedTapGame gameId={game.id} state={game.speedTap!} serverNow={serverNow} />;
  }
  if (game.kind === 'card_higher_lower') {
    return <CardHigherLowerGame gameId={game.id} state={game.cardHigherLower!} />;
  }
  if (game.kind === 'cut_the_wire') {
    return <CutTheWireGame gameId={game.id} state={game.cutTheWire!} serverNow={serverNow} />;
  }
  if (game.kind === 'hex_snipe') {
    return <HexSnipeGame gameId={game.id} state={game.hexSnipe!} serverNow={serverNow} />;
  }
  if (game.kind === 'wordle') {
    return <WordleGame gameId={game.id} state={game.wordle!} serverNow={serverNow} />;
  }
  return <ReactionDuel gameId={game.id} delayMs={game.reactionDelayMs ?? 3000} remainingMs={game.remainingMs} durationMs={game.durationMs} />;
}

function GameRule({ text }: { text: string }) {
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
  if (lines.length > 1) {
    return (
      <ul className="hex-tap-rules" aria-label="Game rules">
        {lines.map((line) => <li key={line}>{line}</li>)}
      </ul>
    );
  }
  return <p className="text-body">{text}</p>;
}

function LockedNote({ locked, pending = false }: { locked: boolean; pending?: boolean }) {
  return (
    <p role="status" className={locked || pending ? 'text-body font-semibold text-emerald-800' : 'sr-only'}>
      {locked ? 'Locked in. Waiting for the others…' : pending ? 'Sending…' : ''}
    </p>
  );
}

function useStarted(gameId: string) {
  const key = `hexpulsion.start.${gameId}`;
  const [started, setStarted] = useState(() => sessionStorage.getItem(key) === '1');
  const start = () => {
    sessionStorage.setItem(key, '1');
    setStarted(true);
  };
  return { started, start };
}

function StartGate({
  title,
  rule,
  kind,
  seconds,
  speedNote,
  onStart,
}: {
  title: string;
  rule: string;
  kind?: MiniGameKind;
  seconds?: number;
  speedNote?: string | null;
  onStart: () => void;
}) {
  return (
    <section className="card space-y-3 p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-heading">{title}</h2>
        {typeof seconds === 'number' && <span className="chip">{seconds}s</span>}
      </div>
      {kind && <MinigameDiagram kind={kind} />}
      <GameRule text={rule} />
      {speedNote && <p className="text-meta" data-speed-tiebreak="true" style={{ textTransform: 'none', letterSpacing: 0 }}>{speedNote}</p>}
      <button type="button" className="btn btn-primary tap-target w-full py-4" {...tapPressHandlers(onStart)}>
        Tap to Start
      </button>
    </section>
  );
}

function useSeconds(endsAt: number | null | undefined) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = window.setInterval(() => {
      if (isClientPaused()) return;
      setNow(Date.now());
    }, 200);
    return () => window.clearInterval(id);
  }, []);
  return endsAt ? Math.max(0, Math.ceil((endsAt - now) / 1000)) : 0;
}

function SplitOrStealGame({
  gameId,
  state,
}: {
  gameId: string;
  state: NonNullable<PlayerPrompt['miniGame']>['splitOrSteal'];
}) {
  const game = state!;
  const seconds = useSeconds(game.endsAt);
  const [pending, setPending] = useState<'split' | 'steal' | null>(null);
  const picked = game.youChose ?? pending;
  useUnlockUnconfirmed(Boolean(game.youChose), () => setPending(null));
  const pick = (splitChoice: 'split' | 'steal') => {
    if (picked || game.revealed) return;
    setPending(splitChoice);
    socket.emit('player:minigame', { gameId, splitChoice });
  };
  return (
    <section className="card space-y-4 p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-heading">{GAME_TITLES.split_or_steal}</h2>
        {!game.revealed && <span className="chip">{seconds}s</span>}
      </div>
      <GameRule text={GAME_RULES.split_or_steal} />
      <SplitOrStealGrid youChoice={game.revealed ? game.youChose : null} themChoice={game.revealed ? game.opponentChose : null} />
      {game.revealed ? (
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-2xl px-3 py-5 text-center" style={{ background: game.youChose === 'steal' ? '#ff8a8a' : '#3ddc64' }}>
            <p className="text-meta">You</p>
            <p className="text-heading">{trustOrTrickChoiceLabel(game.youChose)}</p>
          </div>
          <div className="rounded-2xl px-3 py-5 text-center" style={{ background: game.opponentChose === 'steal' ? '#ff8a8a' : '#3ddc64' }}>
            <p className="text-meta">Them</p>
            <p className="text-heading">{trustOrTrickChoiceLabel(game.opponentChose)}</p>
          </div>
          <p className="col-span-2 text-body">{game.resultMessage}</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <button disabled={Boolean(picked)} aria-pressed={picked === 'split'} onClick={() => pick('split')} className={`btn py-6 ${picked === 'split' ? 'is-locked' : ''}`} style={{ background: '#3ddc64', color: '#053d14' }}>
            Trust
          </button>
          <button disabled={Boolean(picked)} aria-pressed={picked === 'steal'} onClick={() => pick('steal')} className={`btn btn-danger py-6 ${picked === 'steal' ? 'is-locked' : ''}`}>
            Trick
          </button>
        </div>
      )}
      <LockedNote locked={Boolean(game.youChose) && !game.revealed} pending={Boolean(pending) && !game.revealed} />
    </section>
  );
}

function ConnectFourGame({
  gameId,
  state,
}: {
  gameId: string;
  state: NonNullable<PlayerPrompt['miniGame']>['connectFour'];
}) {
  const game = state!;
  const seconds = useSeconds(game.turnEndsAt);
  const drop = (col: number) => {
    if (!game.yourTurn || game.winnerId || game.draw) return;
    socket.emit('player:minigame', { gameId, connectFourCol: col });
  };
  const rows = [3, 2, 1, 0];
  return (
    <section className="card space-y-4 p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-heading">{GAME_TITLES.connect_four}</h2>
        <span className="chip" style={{ background: '#e9d5ff', color: '#5b21b6' }}>You are {game.you}</span>
      </div>
      <GameRule text={GAME_RULES.connect_four} />
      <p className="text-body">{game.resultMessage ?? (game.yourTurn ? `Your turn · ${seconds}s` : `Opponent · ${seconds}s`)}</p>
      <div className="grid grid-cols-5 gap-2">
        {Array.from({ length: 5 }, (_, col) => (
          <button key={col} type="button" className="btn btn-ghost py-2" disabled={!game.yourTurn} onClick={() => drop(col)}>
            Drop
          </button>
        ))}
      </div>
      <div className="grid grid-cols-5 gap-2 rounded-3xl bg-sky-100 p-3">
        {rows.flatMap((row) =>
          Array.from({ length: 5 }, (_, col) => {
            const cell = game.board[row * 5 + col];
            return (
              <button
                key={`${row}-${col}`}
                type="button"
                className="aspect-square rounded-full"
                style={{ background: cell === 'R' ? '#fb7185' : cell === 'Y' ? '#facc15' : '#ffffff' }}
                onClick={() => drop(col)}
                aria-label={`Column ${col + 1}`}
              />
            );
          }),
        )}
      </div>
    </section>
  );
}

function RpsGame({
  gameId,
  state,
}: {
  gameId: string;
  state: NonNullable<PlayerPrompt['miniGame']>['rps'];
}) {
  const game = state!;
  const seconds = useSeconds(game.endsAt);
  const [pending, setPending] = useState<'rock' | 'paper' | 'scissors' | null>(null);
  const picked = game.youThrow ?? pending;
  useUnlockUnconfirmed(Boolean(game.youThrow), () => setPending(null));
  const pick = (rpsThrow: 'rock' | 'paper' | 'scissors') => {
    if (picked || game.revealed || game.winnerId || game.draw) return;
    setPending(rpsThrow);
    socket.emit('player:minigame', { gameId, rpsThrow, rpsRound: game.round });
  };
  return (
    <section className="card space-y-4 p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-heading">Rock Paper Scissors</h2>
        <span className="chip">R{game.round}/{game.maxRounds}</span>
      </div>
      <GameRule text={GAME_RULES.rps} />
      <p className="text-body">You {game.youScore} · Them {game.opponentScore}{!game.revealed ? ` · ${seconds}s` : ''}</p>
      {game.revealed ? (
        <div className="grid grid-cols-2 gap-2 text-center">
          <div className="rounded-2xl bg-zinc-100 px-3 py-4">
            <p className="text-meta">You</p>
            <p className="text-heading capitalize">{game.youThrow}</p>
          </div>
          <div className="rounded-2xl bg-zinc-100 px-3 py-4">
            <p className="text-meta">Them</p>
            <p className="text-heading capitalize">{game.opponentThrow}</p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2">
          {(['rock', 'paper', 'scissors'] as const).map((choice) => (
            <button key={choice} disabled={Boolean(picked || game.winnerId || game.draw)} aria-pressed={picked === choice} onClick={() => pick(choice)} className={`btn btn-ghost py-5 capitalize ${picked === choice ? 'is-locked' : ''}`}>
              {choice}
            </button>
          ))}
        </div>
      )}
      <LockedNote locked={Boolean(game.youThrow) && !game.revealed} pending={Boolean(pending) && !game.revealed} />
      {game.resultMessage && <p className="text-body">{game.resultMessage}</p>}
    </section>
  );
}

function TicTacToeGame({
  gameId,
  board,
}: {
  gameId: string;
  board: NonNullable<PlayerPrompt['miniGame']>['ticTacToe'];
  serverNowHint: number;
}) {
  const ttt = board!;
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = window.setInterval(() => {
      if (isClientPaused()) return;
      setNow(Date.now());
    }, 200);
    return () => window.clearInterval(id);
  }, []);
  const seconds = ttt.turnEndsAt ? Math.max(0, Math.ceil((ttt.turnEndsAt - now) / 1000)) : 0;
  const play = (index: number) => {
    if (!ttt.yourTurn || ttt.board[index] || ttt.winner || ttt.draw) return;
    socket.emit('player:minigame', { gameId, tttIndex: index });
  };
  return (
    <section className="card space-y-4 p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-heading">Tic-Tac-Toe</h2>
        <span className="chip" style={{ background: '#e9d5ff', color: '#5b21b6' }}>
          You are {ttt.you}
        </span>
      </div>
      <GameRule text={GAME_RULES.tic_tac_toe} />
      <p className="text-body">
        {ttt.resultMessage ?? (ttt.yourTurn ? `Your turn · ${seconds}s` : `Opponent's turn · ${seconds}s`)}
      </p>
      <div className="grid grid-cols-3 gap-2">
        {ttt.board.map((cell, index) => (
          <button
            key={index}
            type="button"
            disabled={!ttt.yourTurn || Boolean(cell) || Boolean(ttt.winner) || ttt.draw}
            onClick={() => play(index)}
            className="aspect-square rounded-2xl text-display"
            style={{
              background: cell === 'X' ? '#ff8a8a' : cell === 'O' ? '#8aa4c8' : '#efe6c8',
              color: cell === 'X' ? '#6b0f0f' : '#12203a',
            }}
            aria-label={`Square ${index + 1}`}
          >
            {cell ?? ''}
          </button>
        ))}
      </div>
    </section>
  );
}

const MEMORY_COLORS = ['#FED7AA', '#3DDC64', '#8AA4C8', '#FFC107', '#E9D5FF', '#FECACA', '#FDE68A', '#A7F3D0', '#C7D2FE'];

function MemoryFlash({
  gameId,
  sequence,
  flashMs,
  introMs,
  stepOnMs,
  stepOffMs,
  remainingMs,
  durationMs,
  locked,
  feedback,
}: {
  gameId: string;
  sequence: number[];
  flashMs: number;
  introMs: number;
  stepOnMs: number;
  stepOffMs: number;
  remainingMs: number;
  durationMs: number;
  locked: boolean;
  feedback?: AnswerFeedback;
}) {
  const alreadyElapsed = Math.max(0, durationMs - remainingMs);
  const stepMs = Math.max(1, stepOnMs + stepOffMs);
  const watchMs = Math.max(flashMs, introMs + sequence.length * stepMs);
  const clock = useRef({ gameId, origin: playNow() - alreadyElapsed });
  if (clock.current.gameId !== gameId) {
    clock.current = { gameId, origin: playNow() - alreadyElapsed };
  }
  const [elapsed, setElapsed] = useState(alreadyElapsed);
  const [taps, setTaps] = useState<number[]>([]);
  const [tapTile, setTapTile] = useState<number | null>(null);
  const [attemptOver, setAttemptOver] = useState(false);
  const lastCue = useRef<string>('');
  const step = taps.length;

  useEffect(() => {
    setElapsed(playNow() - clock.current.origin);
    setTaps([]);
    setAttemptOver(false);
    setTapTile(null);
    lastCue.current = '';
  }, [gameId]);

  useEffect(() => {
    const id = window.setInterval(() => {
      if (isClientPaused()) return;
      setElapsed(playNow() - clock.current.origin);
    }, 40);
    return () => window.clearInterval(id);
  }, [gameId]);

  const phase: 'ready' | 'watch' | 'input' =
    sequence.length === 0 || elapsed >= watchMs ? 'input' : elapsed < introMs ? 'ready' : 'watch';
  const watchOffset = Math.max(0, elapsed - introMs);
  const watchIndex = phase === 'watch' ? Math.min(sequence.length - 1, Math.floor(watchOffset / stepMs)) : -1;
  const lit =
    phase === 'watch' && watchIndex >= 0 && watchOffset - watchIndex * stepMs < stepOnMs
      ? (sequence[watchIndex] ?? null)
      : null;
  const countdown = Math.max(1, Math.ceil(((introMs - elapsed) / introMs) * 3));
  const lastTap = taps.length > 0 ? taps[taps.length - 1]! : null;
  const expectedTap = taps.length > 0 ? sequence[taps.length - 1] : undefined;
  const missed = lastTap !== null && expectedTap !== undefined && lastTap !== expectedTap;
  const finished = attemptOver || locked || missed || (sequence.length > 0 && taps.length >= sequence.length);
  const succeeded = finished && !missed && taps.length >= sequence.length && sequence.length > 0;

  useEffect(() => {
    if (phase === 'ready') {
      const cue = `ready-${countdown}`;
      if (lastCue.current !== cue) {
        lastCue.current = cue;
        gameSounds.memoryCue();
      }
      return;
    }
    if (phase === 'watch' && lit !== null) {
      const cue = `watch-${watchIndex}`;
      if (lastCue.current !== cue) {
        lastCue.current = cue;
        gameSounds.memoryStep(lit);
      }
    }
  }, [countdown, lit, phase, watchIndex]);

  const flashTap = (tile: number, node?: HTMLButtonElement | null) => {
    setTapTile(tile);
    if (!node) return;
    node.classList.remove('is-tapped');
    void node.offsetWidth;
    node.classList.add('is-tapped');
  };

  const tap = (tile: number) => {
    if (phase !== 'input' || finished) return;
    flashTap(tile);
    const nextTaps = [...taps, tile];
    setTaps(nextTaps);
    gameSounds.unlock();
    socket.emit('player:minigame', {
      gameId,
      memoryTap: tile,
      elapsedMs: roundMs(playNow() - clock.current.origin),
    });
    if (tile !== sequence[taps.length] || nextTaps.length >= sequence.length) setAttemptOver(true);
  };

  const prompt =
    phase === 'ready'
      ? GAME_RULES.memory
      : phase === 'watch'
        ? `Watch carefully... ${Math.max(1, watchIndex + 1)} / ${sequence.length}`
        : missed
          ? `Wrong - Box ${(expectedTap ?? 0) + 1} was next`
          : succeeded
            ? 'Correct! You repeated the pattern'
            : `Your turn! Repeat the ${sequence.length}-box pattern`;

  const tileBackground = (tile: number, color: string) => {
    if (phase === 'watch' && lit === tile) return '#16A34A';
    if (missed && lastTap === tile) return '#fca5a5';
    if (missed && expectedTap === tile) return '#86efac';
    if (succeeded && lastTap === tile) return '#86efac';
    if (phase === 'input' && (tapTile === tile || lastTap === tile)) return '#4ade80';
    if (feedback?.memoryTap === tile) return feedback.correct ? '#86efac' : '#fca5a5';
    return color;
  };

  return (
    <section className="card space-y-4 p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-heading">Memory Flash</h2>
        <span className="chip" style={{ background: '#e9d5ff', color: '#5b21b6' }}>
          {phase === 'ready' ? 'Get ready' : phase === 'watch' ? `${Math.max(1, watchIndex + 1)} / ${sequence.length}` : `${step} / ${sequence.length}`}
        </span>
      </div>
      {phase !== 'ready' && <p className="text-body">{GAME_RULES.memory}</p>}
      <p className="text-heading" aria-live="polite">{prompt}</p>
      {phase === 'ready' && (
        <p className="text-display text-center" aria-label={`Starting in ${countdown}`}>{countdown}</p>
      )}
      {phase === 'input' && (
        <p className="text-meta" style={{ textTransform: 'none', letterSpacing: 0 }}>
          {step} / {sequence.length} tapped
        </p>
      )}
      {phase === 'input' && taps.length > 0 && (
        <p className="text-body" aria-label="Your tapped boxes">
          You tapped: {taps.map((tile) => `Box ${tile + 1}`).join(', ')}
        </p>
      )}
      {finished && feedback?.message && (
        <p className="text-body" aria-live="polite">{feedback.message}</p>
      )}
      <div className="grid grid-cols-3 gap-2">
        {MEMORY_COLORS.map((color, tile) => (
          <button
            key={tile}
            type="button"
            disabled={phase !== 'input' || finished}
            onPointerDown={(event) => {
              if (phase === 'input' && !finished) flashTap(tile, event.currentTarget);
            }}
            onClick={() => tap(tile)}
            className={`memory-tile aspect-square rounded-2xl border border-zinc-200${lit === tile ? ' is-lit' : ''}${tapTile === tile && phase === 'input' ? ' is-tapped' : ''}${missed && lastTap === tile ? ' is-miss' : ''}`}
            style={{
              background: tileBackground(tile, color),
              opacity: phase !== 'input' && lit !== tile ? 0.55 : 1,
            }}
            aria-label={`Box ${tile + 1}`}
          />
        ))}
      </div>
    </section>
  );
}

function MathSprint({
  gameId,
  math,
  remainingMs,
  durationMs,
}: {
  gameId: string;
  math: { id: string; prompt: string; options: string[]; questionNumber: number; questionCount: number };
  remainingMs: number;
  durationMs: number;
}) {
  const started = useRef(playNow());
  const alreadyElapsed = Math.max(0, durationMs - remainingMs);
  const [picked, setPicked] = useState<number | null>(null);
  useEffect(() => {
    setPicked(null);
    started.current = playNow();
  }, [math.id, math.questionNumber]);
  const choose = (index: number) => {
    if (picked !== null) return;
    setPicked(index);
    socket.emit('player:minigame', { gameId, mathIndex: index, elapsedMs: roundMs(alreadyElapsed + (playNow() - started.current)) });
  };
  return (
    <section className="card space-y-4 p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-heading">Math</h2>
        <span className="chip" style={{ background: '#dbeafe', color: '#12203a' }}>
          Q{math.questionNumber} / {math.questionCount}
        </span>
      </div>
      <GameRule text={GAME_RULES.math} />
      <p className="text-display text-center">{math.prompt}</p>
      <div className="grid grid-cols-2 gap-2">
        {math.options.map((opt, i) => (
          <button key={`${math.id}-${opt}`} onClick={() => choose(i)} className={`btn ${picked === i ? 'btn-primary' : 'btn-ghost'}`}>
            {opt}
          </button>
        ))}
      </div>
    </section>
  );
}

function HigherLower({
  gameId,
  question,
  remainingMs,
  durationMs,
}: {
  gameId: string;
  question: { id: string; prompt: string; left: string; right: string; questionNumber: number; questionCount: number; hint?: string };
  remainingMs: number;
  durationMs: number;
}) {
  const started = useRef(playNow());
  const alreadyElapsed = Math.max(0, durationMs - remainingMs);
  const [picked, setPicked] = useState<'left' | 'right' | null>(null);
  useEffect(() => {
    setPicked(null);
    started.current = playNow();
  }, [question.id, question.questionNumber]);
  const choose = (pick: 'left' | 'right') => {
    if (picked !== null) return;
    setPicked(pick);
    socket.emit('player:minigame', {
      gameId,
      higherLowerPick: pick,
      elapsedMs: roundMs(alreadyElapsed + (playNow() - started.current)),
    });
  };
  return (
    <section className="card space-y-4 p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-heading">Higher or Lower</h2>
        <span className="chip" style={{ background: '#ffc107', color: '#5c2200' }}>
          Q{question.questionNumber} / {question.questionCount}
        </span>
      </div>
      <GameRule text={GAME_RULES.higher_lower} />
      <p className="text-body">{question.prompt}</p>
      {question.hint && (
        <p className="text-meta" style={{ textTransform: 'none', letterSpacing: 0 }}>
          Hint: {question.hint}
        </p>
      )}
      <div className="grid gap-2">
        <button
          onClick={() => choose('left')}
          className={`btn py-5 ${picked === 'left' ? 'btn-primary' : 'btn-ghost'}`}
          style={picked === 'left' ? undefined : { background: '#ffedd5', color: '#9a3412' }}
        >
          {question.left}
        </button>
        <button
          onClick={() => choose('right')}
          className={`btn py-5 ${picked === 'right' ? 'btn-primary' : 'btn-ghost'}`}
          style={picked === 'right' ? undefined : { background: '#dbeafe', color: '#12203a' }}
        >
          {question.right}
        </button>
      </div>
    </section>
  );
}

function PrecisionStop({ gameId, edge }: { gameId: string; edge: boolean; remainingMs: number; durationMs: number }) {
  const gate = useStarted(gameId);
  const [pos, setPos] = useState(0);
  const [stopped, setStopped] = useState(false);
  useEffect(() => {
    setStopped(false);
    setPos(0);
  }, [gameId]);
  const dir = useRef(1);
  const posRef = useRef(0);

  useEffect(() => {
    if (!gate.started) return;
    let raf = 0;
    let last = playNow();
    const loop = () => {
      const t = playNow();
      const dt = (t - last) / 1000;
      last = t;
      if (!stopped && !isClientPaused()) {
        posRef.current += dir.current * dt * 0.9;
        if (posRef.current >= 1) {
          posRef.current = 1;
          dir.current = -1;
        }
        if (posRef.current <= 0) {
          posRef.current = 0;
          dir.current = 1;
        }
        setPos(posRef.current);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [gate.started, stopped]);

  if (!gate.started) {
    return <StartGate title="Precision Stop" rule={GAME_RULES.precision} kind="precision" onStart={gate.start} />;
  }

  const stop = () => {
    if (stopped) return;
    setStopped(true);
    socket.emit('player:minigame', { gameId, precisionPos: posRef.current });
  };

  return (
    <section className="card space-y-4 p-5">
      <h2 className="text-heading">Precision Stop</h2>
      <GameRule text={GAME_RULES.precision} />
      <div className="relative h-10 rounded-full bg-zinc-100">
        <div
          className="absolute top-0 h-10 rounded-full"
          style={{ left: `${50 - (edge ? 16 : 10)}%`, width: `${edge ? 32 : 20}%`, background: '#ffc107' }}
        />
        <div className="absolute top-0 h-10 w-1 bg-zinc-900" style={{ left: `${pos * 100}%` }} />
      </div>
      <button onClick={stop} disabled={stopped} className={`btn btn-primary w-full ${stopped ? 'is-locked' : ''}`}>
        {stopped ? 'Locked in' : 'Stop'}
      </button>
    </section>
  );
}

function TriviaGame({
  gameId,
  trivia,
  answers,
  locked,
}: {
  gameId: string;
  trivia: { id: string; prompt: string; options: string[]; questionNumber: number; questionCount: number };
  answers?: { prompt: string; answer: string }[];
  locked?: boolean;
}) {
  const started = useRef(playNow());
  const [picked, setPicked] = useState<number | null>(null);
  useEffect(() => {
    setPicked(null);
    started.current = playNow();
  }, [trivia.id, trivia.questionNumber]);
  const choose = (index: number) => {
    if (picked !== null || locked) return;
    setPicked(index);
    socket.emit('player:minigame', { gameId, triviaIndex: index, elapsedMs: roundMs(playNow() - started.current) });
  };
  if (answers?.length) {
    return (
      <section className="card space-y-3 p-5" data-trivia-reveal="true">
        <h2 className="text-heading">Trivia answers</h2>
        <ol className="list-decimal space-y-2 pl-5">
          {answers.map((item, index) => (
            <li key={`${item.prompt}-${index}`} className="text-body">
              {item.prompt} <strong>{item.answer}</strong>
            </li>
          ))}
        </ol>
      </section>
    );
  }
  if (locked) {
    return (
      <section className="card space-y-3 p-5">
        <h2 className="text-heading">Trivia</h2>
        <p className="text-body">Locked in. Waiting for the others…</p>
      </section>
    );
  }
  return (
    <section className="card space-y-4 p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-heading">Trivia</h2>
        <span className="chip" style={{ background: '#e9d5ff', color: '#5b21b6' }} aria-label={`Question ${trivia.questionNumber} of ${trivia.questionCount}`}>
          Q{trivia.questionNumber} / {trivia.questionCount}
        </span>
      </div>
      <GameRule text={GAME_RULES.trivia} />
      <p className="text-body">{trivia.prompt}</p>
      <div className="grid gap-2">
        {trivia.options.map((opt, i) => (
          <button
            key={`${trivia.id}-${opt}`}
            onClick={() => choose(i)}
            className={`btn text-left ${picked === i ? 'btn-primary' : 'btn-ghost'}`}
          >
            {opt}
          </button>
        ))}
      </div>
    </section>
  );
}

function EstimateGame({
  gameId,
  game,
}: {
  gameId: string;
  game: NonNullable<PlayerPrompt['miniGame']>;
}) {
  const estimate = game.estimate!;
  const reveal = game.estimateReveal;
  const nearest = game.kind === 'guess_nearest';
  const locked = Boolean(game.guessNearestLocked || game.locked);
  const [value, setValue] = useState(game.guessNearestGuess != null ? String(game.guessNearestGuess) : '');
  const [pending, setPending] = useState(false);
  const allowsDecimal = !nearest || estimate.integer === false;
  const keyboardInset = useKeyboardInset();
  useUnlockUnconfirmed(locked, () => setPending(false));
  const canSubmit = !pending && Number.isFinite(Number(value)) && value.trim() !== '';
  const submit = () => {
    const guess = Number(value);
    if (value.trim() === '' || !Number.isFinite(guess) || locked || pending) return;
    setPending(true);
    gameSounds.pickup();
    if (nearest) socket.emit('player:minigame', { gameId, guessNearestGuess: guess, estimateGuess: guess });
    else socket.emit('player:minigame', { gameId, estimateGuess: guess });
  };
  if (reveal) {
    return <EstimateRevealBar reveal={reveal} feedback={game.answerFeedback} title={nearest ? 'Guess the Nearest' : 'Close Enough'} />;
  }
  if (locked) {
    return (
      <section className="card space-y-4 p-5">
        <h2 className="text-heading">{nearest ? 'Guess the Nearest' : 'Close Enough'}</h2>
        <p className="text-body">{estimate.prompt}</p>
        <p className="rounded-2xl px-4 py-3 text-body font-semibold" style={{ background: '#3ddc64', color: '#053d14' }} role="status">
          Locked in: {game.guessNearestGuess ?? value} {estimate.unit === 'year' ? '' : estimate.unit}
        </p>
        <LockedNote locked />
      </section>
    );
  }
  return (
    <form
      className={`card guess-nearest-play flex flex-col gap-4 p-5 ${nearest ? 'is-nearest' : ''}`}
      data-guess-nearest={nearest ? 'true' : undefined}
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <h2 className="text-heading">{nearest ? 'Guess the Nearest' : 'Close Enough'}</h2>
      <GameRule text={nearest ? GAME_RULES.guess_nearest : GAME_RULES.estimate} />
      <p className="text-body">{estimate.prompt}</p>
      {game.mode === 'solo' && (
        <p className="text-meta" style={{ textTransform: 'none', letterSpacing: 0 }}>
          Within ±{estimate.tolerance} {estimate.unit === 'year' ? 'years' : estimate.unit}
        </p>
      )}
      {estimate.hint && (
        <p className="text-meta" style={{ textTransform: 'none', letterSpacing: 0 }}>
          Hint: {estimate.hint.low.toFixed(1)}–{estimate.hint.high.toFixed(1)} {estimate.unit}
        </p>
      )}
      <label className="block">
        <span className="text-meta">Your guess</span>
        <div className="mt-2 flex items-center gap-2">
          <input
            inputMode={allowsDecimal ? 'decimal' : 'numeric'}
            enterKeyHint="done"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="w-full rounded-2xl border border-zinc-200 bg-white px-4 py-3"
            aria-label={nearest ? 'Guess the nearest number' : 'Estimate guess'}
            disabled={pending}
          />
          <span className="chip shrink-0" style={{ background: '#efe6c8', color: '#111111' }}>{estimate.unit === 'year' ? 'year' : estimate.unit}</span>
        </div>
      </label>
      <div
        className="guess-nearest-submit"
        data-guess-submit="true"
        style={{ paddingBottom: keyboardInset ? keyboardInset : undefined }}
      >
        <button type="submit" className="btn btn-primary w-full" disabled={!canSubmit}>
          {pending ? 'Submitting…' : 'Submit'}
        </button>
      </div>
    </form>
  );
}

export function EstimateRevealBar({
  reveal,
  feedback,
  title = 'Close Enough',
}: {
  reveal: NonNullable<NonNullable<PlayerPrompt['miniGame']>['estimateReveal']>;
  feedback?: AnswerFeedback;
  title?: string;
}) {
  const guesses = reveal.markers.map((m) => m.guess);
  const min = Math.min(reveal.answer - reveal.tolerance * 3, ...guesses, reveal.answer);
  const max = Math.max(reveal.answer + reveal.tolerance * 3, ...guesses, reveal.answer);
  const span = Math.max(0.001, max - min);
  const pct = (n: number) => `${((n - min) / span) * 100}%`;
  const offBy = Math.abs(reveal.guess - reveal.answer);
  const tone = feedback?.tone ?? (offBy <= reveal.tolerance ? 'good' : offBy <= reveal.tolerance * 2 ? 'close' : 'bad');
  const winners = reveal.markers.filter((marker) => marker.winner);
  return (
    <section className="card space-y-4 p-5">
      <h2 className="text-heading">{title}</h2>
      {reveal.prompt && <p className="text-body">{reveal.prompt}</p>}
      <span className="chip" style={toneStyle(tone)}>
        {feedback?.message ?? `Answer: ${reveal.answer} ${reveal.unit} - You guessed ${reveal.guess} ${reveal.unit} (off by ${Number(offBy.toFixed(3))} ${reveal.unit})`}
      </span>
      {winners.length > 0 && (
        <p className="rounded-2xl px-4 py-3 text-body font-semibold" style={{ background: '#ffc107', color: '#5c2200' }}>
          Closest: {winners.map((winner) => winner.name).join(' & ')}
        </p>
      )}
      <div className="estimate-bar relative h-12 rounded-full bg-zinc-100">
        <div
          className="absolute top-2 h-8 rounded-full"
          style={{
            left: pct(reveal.answer - reveal.tolerance),
            width: `${((reveal.tolerance * 2) / span) * 100}%`,
            background: '#3ddc64',
          }}
        />
        <div className="absolute top-1 h-10 w-0.5 bg-zinc-900" style={{ left: pct(reveal.answer) }} />
        {reveal.markers.map((marker) => (
          <div
            key={marker.id}
            className="absolute top-0 -translate-x-1/2 text-meta"
            style={{ left: pct(marker.guess), textTransform: 'none', letterSpacing: 0 }}
            title={`${marker.name}: ${marker.guess}`}
          >
            ●
          </div>
        ))}
      </div>
      <ul className="grid gap-2">
        {reveal.markers.map((marker) => (
          <li
            key={marker.id}
            className="rounded-xl px-3 py-2 text-body"
            style={{ background: marker.winner ? '#ffc107' : '#efe6c8', color: '#111111' }}
          >
            <strong>{marker.rank != null ? `#${marker.rank} ` : ''}{marker.name}</strong>
            {` · ${marker.guess} ${reveal.unit} · off by ${Number((marker.offBy ?? Math.abs(marker.guess - reveal.answer)).toFixed(3))} ${reveal.unit}`}
          </li>
        ))}
      </ul>
    </section>
  );
}

function BlindClock({
  gameId,
  clock,
  serverNow,
  feedback,
  mode,
  submitted,
}: {
  gameId: string;
  clock?: NonNullable<PlayerPrompt['miniGame']>['blindClock'];
  serverNow: number;
  feedback?: AnswerFeedback;
  mode: NonNullable<PlayerPrompt['miniGame']>['mode'];
  submitted: boolean;
}) {
  const now = useBlindServerNow(serverNow);
  const [stopped, setStopped] = useState(submitted);
  const [localResult, setLocalResult] = useState<string | null>(null);
  const targetMs = clock?.targetMs ?? 7000;
  const target = formatBlindTarget(targetMs);
  const goAt = clock?.goAt ?? 0;
  const running = Boolean(clock && now >= goAt);
  const canStop = running && !stopped && !submitted;

  useEffect(() => {
    if (submitted) setStopped(true);
  }, [submitted]);

  const stop = () => {
    if (!canStop || !clock) return;
    const stoppedAt = roundMs(Math.max(0, now - clock.goAt));
    setStopped(true);
    const off = Math.abs(stoppedAt - targetMs);
    setLocalResult(`Target: ${target}s · You stopped at ${(stoppedAt / 1000).toFixed(1)}s (off by ${(off / 1000).toFixed(1)}s)`);
    socket.emit('player:minigame', { gameId, elapsedMs: stoppedAt });
  };

  if (!clock) {
    return (
      <section className="card space-y-3 p-5">
        <h2 className="text-heading">Blind Clock</h2>
        <p className="text-body">Get ready...</p>
      </section>
    );
  }

  const result = feedback?.message ?? localResult;
  const waiting = stopped && !feedback;

  return (
    <section className="card space-y-3 p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-heading">Blind Clock</h2>
        <span className="chip" style={{ background: '#efe6c8', color: '#111111' }}>Target {target}s</span>
      </div>
      {stopped ? (
        <div className="blind-clock-stage">
          <p className="text-heading">
            {waiting ? (mode === 'solo' ? 'Stopped!' : 'Stopped! Waiting for others...') : 'Stopped!'}
          </p>
          {result && <p className="text-body">{result}</p>}
        </div>
      ) : (
        <BlindClockBoard clock={clock} now={now} />
      )}
      <button
        type="button"
        disabled={!canStop}
        className={`btn tap-target w-full blind-clock-stop ${canStop ? 'btn-danger' : 'btn-ghost'} ${stopped ? 'is-locked' : ''}`}
        {...(canStop ? tapPressHandlers(stop) : {})}
      >
        {stopped ? 'Stopped' : canStop ? 'STOP' : running ? 'STOP' : now < (clock.explainUntil) ? 'Get ready...' : 'Wait for GO!'}
      </button>
    </section>
  );
}

function ReactionDuel({ gameId, delayMs, remainingMs, durationMs }: { gameId: string; delayMs: number; remainingMs: number; durationMs: number }) {
  const gate = useStarted(gameId);
  const waitMs = useRef(Math.max(0, delayMs - Math.max(0, durationMs - remainingMs)));
  const [green, setGreen] = useState(false);
  const greenAt = useRef<number | null>(null);
  const done = useRef(false);
  const [locked, setLocked] = useState(false);

  useEffect(() => {
    done.current = false;
    setLocked(false);
    setGreen(false);
    greenAt.current = null;
  }, [gameId]);

  useEffect(() => {
    if (!gate.started) return;
    let raf = 0;
    let timer = 0;
    let remaining = waitMs.current;
    let armedAt = playNow();
    const arm = () => {
      armedAt = playNow();
      timer = window.setTimeout(() => {
        raf = window.requestAnimationFrame(() => {
          greenAt.current = playNow();
          setGreen(true);
        });
      }, remaining);
    };
    const unbind = onClientPaused((paused) => {
      if (paused) {
        remaining = Math.max(0, remaining - (playNow() - armedAt));
        window.clearTimeout(timer);
        window.cancelAnimationFrame(raf);
        return;
      }
      if (greenAt.current == null) arm();
    });
    arm();
    return () => {
      unbind();
      window.clearTimeout(timer);
      window.cancelAnimationFrame(raf);
    };
  }, [gate.started]);

  if (!gate.started) {
    return <StartGate title="Reaction Duel" rule={GAME_RULES.reaction} kind="reaction" onStart={gate.start} />;
  }

  const tap = () => {
    if (done.current) return;
    done.current = true;
    setLocked(true);
    const result = reactionTapResult(greenAt.current, playNow());
    if (result.falseStart) gameSounds.quickDrawPenalty();
    else gameSounds.quickDrawTap();
    socket.emit('player:minigame', { gameId, falseStart: result.falseStart, reactionMs: result.reactionMs });
  };

  return (
    <section className="space-y-3">
      <div className="card p-5">
        <h2 className="text-heading">Reaction Duel</h2>
        <GameRule text={GAME_RULES.reaction} />
      </div>
      <button
        type="button"
        disabled={locked}
        className="tap-target flex min-h-[50vh] w-full flex-col items-center justify-center rounded-3xl text-display"
        style={{ background: green ? '#3ddc64' : '#ff8a8a', color: green ? '#053d14' : '#6b0f0f' }}
        {...tapPressHandlers(tap)}
      >
        {locked ? 'Locked in' : green ? 'GO!' : 'WAIT'}
      </button>
    </section>
  );
}

function QuickDrawGame({
  gameId,
  state,
  serverNow,
  mode,
  rules,
}: {
  gameId: string;
  state: NonNullable<PlayerPrompt['miniGame']>['quickDraw'];
  serverNow: number;
  mode: NonNullable<PlayerPrompt['miniGame']>['mode'];
  rules: string;
}) {
  const game = state!;
  const [now, setNow] = useState(() => playNow());
  const [clock, setClock] = useState(() => ({ gameId, goAt: game.goAt, offset: playNow() - serverNow }));
  if (clock.gameId !== gameId || clock.goAt !== game.goAt) {
    setClock({ gameId, goAt: game.goAt, offset: playNow() - serverNow });
  }
  const [taps, setTaps] = useState(game.taps);
  const [penaltyFlash, setPenaltyFlash] = useState(false);
  const lastPenalty = useRef(game.penaltyCount);
  const pendingTaps = useRef({ penalties: 0, scores: 0 });
  const ackedTaps = useRef(game.taps);
  const ackedPenalties = useRef(game.penaltyCount);
  const localFalseStart = useRef(game.penaltyCount > 0);
  const scoreGameId = useRef(gameId);
  const goCued = useRef(false);
  const done = useRef(false);
  const flashTimer = useRef<number | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      if (isClientPaused()) return;
      setNow(playNow());
    }, 40);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (scoreGameId.current !== gameId) {
      scoreGameId.current = gameId;
      pendingTaps.current = { penalties: 0, scores: 0 };
      ackedTaps.current = game.taps;
      ackedPenalties.current = game.penaltyCount;
      localFalseStart.current = game.penaltyCount > 0;
      setTaps(game.taps);
      return;
    }
    if (game.penaltyCount > 0) localFalseStart.current = true;
    if (game.locked || game.phase === 'done') {
      pendingTaps.current = { penalties: 0, scores: 0 };
      ackedTaps.current = game.taps;
      ackedPenalties.current = game.penaltyCount;
      setTaps(game.taps);
      return;
    }
    const tapDelta = game.taps - ackedTaps.current;
    const penaltyDelta = game.penaltyCount - ackedPenalties.current;
    ackedTaps.current = game.taps;
    ackedPenalties.current = game.penaltyCount;
    pendingTaps.current = reconcilePendingQuickDrawTaps(pendingTaps.current, { penaltyDelta, tapDelta });
    setTaps(pendingQuickDrawScore(game.taps, pendingTaps.current));
  }, [game.locked, game.penaltyCount, game.phase, game.taps, gameId]);

  useEffect(() => {
    if (game.penaltyCount > lastPenalty.current) {
      lastPenalty.current = game.penaltyCount;
      setPenaltyFlash(true);
      if (flashTimer.current) window.clearTimeout(flashTimer.current);
      flashTimer.current = window.setTimeout(() => setPenaltyFlash(false), 900);
    }
  }, [game.penaltyCount]);

  const serverTime = now - clock.offset;
  const waiting = serverTime < game.goAt;
  const over = game.locked || game.phase === 'done' || serverTime >= game.endsAt;
  const unlockAt = quickDrawEffectiveUnlockAt(
    game.goAt,
    game.unlockAt,
    localFalseStart.current || pendingTaps.current.penalties > 0 || game.penaltyCount > 0,
    game.penaltyMs,
  );
  const penalized = !waiting && !over && serverTime < unlockAt;
  const remain = Math.max(0, game.endsAt - serverTime);
  const penaltyRemain = Math.max(0, unlockAt - serverTime);

  useEffect(() => {
    if (goCued.current || waiting || over) return;
    goCued.current = true;
    gameSounds.quickDrawGo();
  }, [waiting, over]);

  useEffect(() => {
    if (done.current || serverTime < game.endsAt) return;
    done.current = true;
    socket.emit('player:minigame', { gameId, quickDrawDone: true });
  }, [game.endsAt, gameId, serverTime]);

  const flashPenalty = () => {
    setPenaltyFlash(true);
    gameSounds.quickDrawPenalty();
    if (flashTimer.current) window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setPenaltyFlash(false), 900);
  };

  const tap = () => {
    const at = playNow() - clock.offset;
    if (game.locked || at >= game.endsAt) return;
    if (at < game.goAt) {
      flashPenalty();
      localFalseStart.current = true;
      pendingTaps.current = { ...pendingTaps.current, penalties: pendingTaps.current.penalties + 1 };
      setTaps((value) => value - 1);
      socket.emit('player:minigame', { gameId, quickDrawTap: true, falseStart: true });
      return;
    }
    const tapUnlockAt = quickDrawEffectiveUnlockAt(
      game.goAt,
      game.unlockAt,
      localFalseStart.current || pendingTaps.current.penalties > 0 || game.penaltyCount > 0,
      game.penaltyMs,
    );
    if (at < tapUnlockAt) {
      flashPenalty();
      socket.emit('player:minigame', { gameId, quickDrawTap: true });
      return;
    }
    pendingTaps.current = { ...pendingTaps.current, scores: pendingTaps.current.scores + 1 };
    setTaps((value) => value + 1);
    gameSounds.quickDrawTap();
    socket.emit('player:minigame', { gameId, quickDrawTap: true });
  };
  const tapHandlers = tapPressHandlers(tap);

  const buttonLabel = over
    ? 'Time!'
    : waiting && penaltyFlash
      ? 'False start! -1'
      : waiting
        ? 'WAIT...'
        : penalized
          ? `+2s delay! Wait ${(penaltyRemain / 1000).toFixed(1)}s...`
          : 'TAP!';

  return (
    <section className="space-y-3">
      <div className="card p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-heading">Quick Draw</h2>
          <span className="chip" style={{ background: '#efe6c8', color: '#111111' }}>
            {over ? '0.0s' : waiting ? 'WAIT' : `${(remain / 1000).toFixed(1)}s`}
          </span>
        </div>
        <GameRule text={rules || GAME_RULES.quick_draw} />
        {mode === 'solo' && game.target != null && (
          <p className="text-body mt-2">Win target: {game.target} taps</p>
        )}
        <p className="text-display text-center mt-3">{taps} taps</p>
        {(penaltyFlash || game.penaltyCount > 0) && waiting && (
          <p className="text-body mt-2" style={{ color: '#6b0f0f' }}>False start! Each WAIT tap is -1, then +2s delay after TAP!</p>
        )}
        {penalized && (
          <p className="text-body mt-2" style={{ color: '#6b0f0f' }}>
            Delayed start: taps do not count for {(penaltyRemain / 1000).toFixed(1)}s
          </p>
        )}
        {penaltyFlash && penalized && (
          <p className="text-body mt-2" style={{ color: '#6b0f0f' }}>Still locked. Wait for the +2s delay to finish.</p>
        )}
        {game.resultMessage && <p className="text-body mt-3">{game.resultMessage}</p>}
      </div>
      <button
        type="button"
        className="tap-target flex min-h-[50vh] w-full flex-col items-center justify-center rounded-3xl text-display"
        {...tapHandlers}
        style={{
          background: over ? '#d5d9e4' : waiting || penalized || penaltyFlash ? '#ff8a8a' : '#3ddc64',
          color: over ? '#3f3f46' : waiting || penalized || penaltyFlash ? '#6b0f0f' : '#053d14',
        }}
      >
        {buttonLabel}
      </button>
    </section>
  );
}

function HotPotatoGame({
  gameId,
  state,
  serverNow,
  players,
}: {
  gameId: string;
  state: NonNullable<PlayerPrompt['miniGame']>['hotPotato'];
  serverNow: number;
  players: PublicPlayer[];
}) {
  const game = state!;
  const clock = useRef({ serverNow, at: playNow() });
  if (clock.current.serverNow !== serverNow) clock.current = { serverNow, at: playNow() };
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const id = window.setInterval(() => {
      if (isClientPaused()) return;
      setNow(clock.current.serverNow + (playNow() - clock.current.at));
    }, 80);
    return () => window.clearInterval(id);
  }, []);
  const canPass = game.youHold && !game.exploding && (game.canPass || now >= (game.passReadyAt ?? 0));
  const pass = (targetId: string) => {
    if (!canPass) return;
    socket.emit('player:minigame', { gameId, hotPotatoPass: targetId });
  };
  const seats = (game.players ?? game.targets.concat([{ id: game.holderId, name: game.holderName }])).map((seat) => ({
    ...seat,
    avatar: players.find((player) => player.id === seat.id)?.avatar,
  }));
  return (
    <section className={`card space-y-3 p-5 ${game.youHold ? 'hot-potato-bomb' : ''}`}>
      <h2 className="text-heading">Hot Potato Bomb</h2>
      <HotPotatoStage
        compact
        players={seats}
        holderId={game.holderId}
        holderName={game.holderName}
        lastPasserName={game.lastPasserName}
        passCount={game.passCount}
        exploding={game.exploding}
      />
      <p className="text-body">
        {game.exploding
          ? `${game.holderName} was holding the bomb!`
          : game.youHold
            ? canPass
              ? 'You have the bomb! Tap another player to pass it.'
              : 'You have the bomb! Pass unlocks in a moment.'
            : `${game.holderName} has the bomb.`}
      </p>
      <div className="grid gap-2">
        {game.targets.map((target) => (
          <button
            key={target.id}
            type="button"
            disabled={!canPass}
            onClick={() => pass(target.id)}
            className="btn btn-danger w-full py-4"
          >
            Pass to {target.name}
          </button>
        ))}
      </div>
    </section>
  );
}

function SpeedTapGame({
  gameId,
  state,
  serverNow,
}: {
  gameId: string;
  state: NonNullable<PlayerPrompt['miniGame']>['speedTap'];
  serverNow: number;
}) {
  const game = state!;
  const [taps, setTaps] = useState(game.taps);
  const clock = useRef({ serverNow, at: playNow() });
  if (clock.current.serverNow !== serverNow) clock.current = { serverNow, at: playNow() };
  const [now, setNow] = useState(serverNow);
  const done = useRef(false);
  const lockedRef = useRef(game.locked);
  const endsAtRef = useRef(game.endsAt);
  lockedRef.current = game.locked;
  endsAtRef.current = game.endsAt;
  useEffect(() => {
    const id = window.setInterval(() => {
      if (isClientPaused()) return;
      setNow(clock.current.serverNow + (playNow() - clock.current.at));
    }, 80);
    return () => window.clearInterval(id);
  }, []);
  useEffect(() => {
    if (done.current || now < game.endsAt) return;
    done.current = true;
    socket.emit('player:minigame', { gameId, speedTapDone: true });
  }, [game.endsAt, gameId, now]);
  const remain = Math.max(0, game.endsAt - now);
  const tap = () => {
    const liveNow = clock.current.serverNow + (playNow() - clock.current.at);
    if (!speedTapAccepts(lockedRef.current, liveNow, endsAtRef.current)) return;
    setTaps((value) => value + 1);
    gameSounds.quickDrawTap();
    socket.emit('player:minigame', { gameId, speedTap: true });
  };
  return (
    <section className="card space-y-3 p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-heading">Speed Tap Race</h2>
        <span className="chip">{Math.ceil(remain / 1000)}s</span>
      </div>
      <p className="text-display text-center">{taps}</p>
      <div className="hex-tap-timer" aria-label={`${Math.ceil(remain / 1000)} seconds left`}>
        <div className="hex-tap-timer-fill" style={{ width: `${(remain / game.durationMs) * 100}%` }} />
      </div>
      <button type="button" className="btn btn-primary tap-target w-full py-16 text-display" {...tapPressHandlers(tap)}>
        TAP!
      </button>
    </section>
  );
}

function CardHigherLowerGame({
  gameId,
  state,
}: {
  gameId: string;
  state: NonNullable<PlayerPrompt['miniGame']>['cardHigherLower'];
}) {
  const game = state!;
  const seconds = useSeconds(game.flipEndsAt);
  const shown = game.phase === 'reveal' && game.next ? game.next : game.face;
  const red = shown.suit === 'hearts' || shown.suit === 'diamonds';
  const lastFlip = useRef<string | null>(null);
  useEffect(() => {
    const key = `${game.phase}:${game.flipNumber}:${game.next?.label ?? ''}`;
    if (game.phase === 'reveal' && lastFlip.current !== key) {
      gameSounds.cardFlip();
      if (game.lastResult === 'win' || game.lastResult === 'push') gameSounds.cardCorrect();
      else if (game.lastResult === 'lose' || game.lastResult === 'miss') gameSounds.cardWrong();
    }
    lastFlip.current = key;
  }, [game.phase, game.flipNumber, game.next?.label, game.lastResult]);
  const guess = (cardGuess: 'higher' | 'lower') => {
    if (game.phase !== 'answer' || game.locked) return;
    socket.emit('player:minigame', { gameId, cardGuess });
  };
  return (
    <section className="card space-y-2 p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-heading">Higher or Lower</h2>
        {game.phase === 'answer' && <span className="chip">{seconds}s</span>}
      </div>
      <p className="text-meta text-center">Card {game.flipNumber} / {game.flipCount} · {game.rankHint}</p>
      <div className={`playing-card playing-card-phone mx-auto ${game.phase === 'reveal' ? 'is-flipped' : ''}`} style={{ color: red ? '#b91c1c' : '#111111' }}>
        <span>{shown.label}</span>
      </div>
      <p className="text-body text-center" role="status">{game.resultMessage ?? 'Will the next card be higher or lower?'}</p>
      <p className="text-meta text-center">Score {game.yourScore}</p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" disabled={game.phase !== 'answer' || game.locked} onClick={() => guess('higher')} className="btn btn-primary py-5 text-heading">
          HIGHER
        </button>
        <button type="button" disabled={game.phase !== 'answer' || game.locked} onClick={() => guess('lower')} className="btn btn-ghost py-5 text-heading">
          LOWER
        </button>
      </div>
    </section>
  );
}

function CutTheWireGame({
  gameId,
  state,
  serverNow,
}: {
  gameId: string;
  state: NonNullable<PlayerPrompt['miniGame']>['cutTheWire'];
  serverNow: number;
}) {
  const game = state!;
  const remaining = game.wires.filter((wire) => !wire.cut);
  const cut = (index: number) => {
    if (!game.yourTurn || game.exploding) return;
    gameSounds.wireSnip();
    socket.emit('player:minigame', { gameId, cutWireIndex: index });
  };
  useEffect(() => {
    if (game.exploding) gameSounds.wireBoom();
  }, [game.exploding]);
  return (
    <section className="card space-y-3 p-5">
      <h2 className="text-heading">Cut the Wire</h2>
      <CutTheWireStage
        compact
        serverNow={serverNow}
        state={{
          wires: game.wires,
          turnPlayerId: game.turnPlayerId,
          turnPlayerName: game.turnPlayerName,
          turnEndsAt: game.turnEndsAt,
          exploding: game.exploding,
          loserId: game.loserId,
          lastCutIndex: null,
          lastCutByName: game.lastCutName,
        }}
      />
      {game.yourTurn && !game.exploding ? (
        <div className="grid gap-2">
          {remaining.map((wire) => (
            <button
              key={wire.index}
              type="button"
              className="btn tap-target w-full py-4 text-heading"
              style={{ background: wire.fill, color: wireButtonInk(wire.colorId) }}
              onClick={() => cut(wire.index)}
            >
              Cut {wire.name}
            </button>
          ))}
        </div>
      ) : (
        <p className="text-body">
          {game.exploding
            ? game.resultMessage
            : `${game.turnPlayerName ?? 'Someone'} is cutting. ${remaining.map((wire) => wire.name).join(', ')} remain.`}
        </p>
      )}
    </section>
  );
}

function wireButtonInk(colorId: string): string {
  return colorId === 'yellow' || colorId === 'cyan' || colorId === 'green' ? '#111111' : '#ffffff';
}

function useServerSeconds(endsAt: number | null | undefined, serverNow: number) {
  const now = useBlindServerNow(serverNow);
  return endsAt ? Math.max(0, Math.ceil((endsAt - now) / 1000)) : 0;
}

function HexSnipeGame({
  gameId,
  state,
  serverNow,
}: {
  gameId: string;
  state: NonNullable<PlayerPrompt['miniGame']>['hexSnipe'];
  serverNow: number;
}) {
  const game = state!;
  const seconds = useServerSeconds(game.endsAt, serverNow);
  const [picked, setPicked] = useState<number[]>([]);
  useEffect(() => {
    setPicked([]);
  }, [game.phase, game.hideLocked, game.fireLocked]);
  const needed = game.phase === 'hide' ? HEX_SNIPE_TOKEN_COUNT : HEX_SNIPE_SHOT_COUNT;
  const locked = game.phase === 'hide' ? game.hideLocked : game.fireLocked;
  const toggle = (index: number) => {
    if (locked || game.phase === 'reveal') return;
    setPicked((current) => {
      if (current.includes(index)) return current.filter((cell) => cell !== index);
      if (current.length >= needed) return current;
      return [...current, index];
    });
  };
  const lock = () => {
    if (picked.length !== needed || locked) return;
    if (game.phase === 'hide') socket.emit('player:minigame', { gameId, hexSnipeHide: picked });
    if (game.phase === 'fire') socket.emit('player:minigame', { gameId, hexSnipeFire: picked });
  };
  useEffect(() => {
    if (!game.revealed) return;
    if (game.yourHits > 0) gameSounds.snipeHit();
    else gameSounds.snipeMiss();
  }, [game.revealed, game.yourHits]);
  if (game.revealed) {
    return (
      <section className="card space-y-3 p-5">
        <h2 className="text-heading">Hex Snipe</h2>
        <p className="text-body">You {game.yourHits} hits · Them {game.opponentHits} hits</p>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <p className="text-meta text-center">Your grid</p>
            <HexSnipeBoard
              label="Your revealed grid"
              tokens={game.yourBoard?.tokens ?? []}
              shots={game.yourBoard?.incomingShots ?? []}
              revealed
            />
          </div>
          <div>
            <p className="text-meta text-center">Their grid</p>
            <HexSnipeBoard
              label="Opponent revealed grid"
              tokens={game.opponentBoard?.tokens ?? []}
              shots={game.opponentBoard?.yourShots ?? []}
              revealed
            />
          </div>
        </div>
        <p className="text-body">{game.resultMessage}</p>
      </section>
    );
  }
  return (
    <section className="card space-y-3 p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-heading">Hex Snipe</h2>
        <span className="chip">{seconds}s</span>
      </div>
      <p className="text-body">
        {game.phase === 'hide'
          ? `Hide ${HEX_SNIPE_TOKEN_COUNT} tokens · ${game.opponentHideLocked ? 'Opponent locked' : 'Opponent hiding'}`
          : `Fire ${HEX_SNIPE_SHOT_COUNT} shots · ${game.opponentFireLocked ? 'Opponent locked' : 'Opponent firing'}`}
      </p>
      <HexSnipeBoard
        label={game.phase === 'hide' ? 'Your hide grid' : 'Opponent fire grid'}
        selected={locked ? (game.phase === 'hide' ? game.yourTokens : game.yourShots) : picked}
        interactive={!locked}
        onToggle={toggle}
      />
      <button type="button" className="btn btn-primary tap-target w-full py-4" disabled={locked || picked.length !== needed} onClick={lock}>
        {locked ? 'Locked in' : `Lock ${picked.length}/${needed}`}
      </button>
    </section>
  );
}

function WordleGame({
  gameId,
  state,
  serverNow,
}: {
  gameId: string;
  state: NonNullable<PlayerPrompt['miniGame']>['wordle'];
  serverNow: number;
}) {
  const game = state!;
  const seconds = useServerSeconds(game.endsAt, serverNow);
  const [current, setCurrent] = useState('');
  const [pending, setPending] = useState(false);
  const guessCount = game.guesses.length;
  useEffect(() => {
    setPending(false);
  }, [guessCount, game.solved, game.revealed]);
  useEffect(() => {
    if (game.solved || game.revealed) setCurrent('');
  }, [game.solved, game.revealed]);
  const onKey = (key: string) => {
    if (game.locked || game.revealed || pending) return;
    if (key === 'BACK') {
      setCurrent((value) => value.slice(0, -1));
      return;
    }
    if (key === 'ENTER') {
      if (current.length !== WORDLE_LENGTH) return;
      gameSounds.wordleGuess();
      setPending(true);
      socket.emit('player:minigame', { gameId, wordleGuess: current });
      setCurrent('');
      return;
    }
    if (/^[A-Z]$/.test(key) && current.length < WORDLE_LENGTH) {
      setCurrent((value) => value + key);
    }
  };
  useEffect(() => {
    if (game.solved) gameSounds.wordleSolved();
  }, [game.solved]);
  const enterReady = current.length === WORDLE_LENGTH && !game.locked && !game.revealed && !pending;
  return (
    <section className="card wordle-play space-y-2 p-3" data-wordle-phone="true">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-heading">{GAME_TITLES.wordle}</h2>
        {!game.revealed && <span className="chip">{seconds}s</span>}
      </div>
      {game.revealed && game.secret && (
        <p className="wordle-secret text-heading text-center" data-wordle-secret="true">Word: {game.secret}</p>
      )}
      <p className="text-meta text-center">{game.solvedCount}/{game.playerCount} solved</p>
      <WordleGrid rows={game.guesses} current={current} />
      {game.resultMessage && <p className="text-body text-center">{game.resultMessage}</p>}
      {!game.revealed && (
        <>
          <p className="wordle-enter-cue text-body text-center" data-wordle-enter-cue="true">
            Type a 4-letter word, then tap Enter.
          </p>
          <WordleKeyboard
            keys={game.keys}
            disabled={game.locked || game.revealed || pending}
            enterReady={enterReady}
            onKey={onKey}
          />
        </>
      )}
    </section>
  );
}
