import { useEffect, useRef, useState } from 'react';
import type { PublicMiniGame, PublicPlayer, PublicRoomState } from '@shared/types';
import AvatarView from '../components/AvatarView';
import { LifePips, ShieldBadge } from '../components/StatusPips';
import { HostBlindClockStage } from '../minigames/BlindClockBoard';
import { SplitOrStealGrid } from '../components/GameVisuals';
import HotPotatoStage from '../components/HotPotatoStage';
import { isClientPaused } from '../lib/pauseClock';
import CutTheWireStage from '../components/CutTheWireStage';
import HexSnipeBoard from '../components/HexSnipeBoard';
import { WordleGrid } from '../components/WordleBoard';
import PointlessReveal from './PointlessReveal';

const GAME_LABEL: Record<string, string> = {
  precision: 'Precision Stop',
  trivia: 'Trivia',
  blind: 'Blind Clock',
  reaction: 'Reaction',
  estimate: 'Estimate',
  memory: 'Memory Flash',
  math: 'Math Sprint',
  higher_lower: 'Higher or Lower',
  tic_tac_toe: 'Tic-Tac-Toe',
  split_or_steal: 'Split or Steal',
  connect_four: 'Connect 4 Mini',
  rps: 'Rock Paper Scissors',
  hex_tap: 'Hex Tap',
  quick_draw: 'Quick Draw',
  hot_potato: 'Hot Potato Bomb',
  speed_tap: 'Speed Tap Race',
  card_higher_lower: 'Higher or Lower',
  guess_nearest: 'Guess the Nearest',
  cut_the_wire: 'Cut the Wire',
  hex_snipe: 'Hex Snipe',
  wordle: '4-Letter Wordle',
  pointless: 'Pointless',
};

function Finalist({ player, maxLives }: { player: PublicPlayer; maxLives: number }) {
  return (
    <div className="flex min-w-0 flex-col items-center gap-2 rounded-3xl border border-zinc-200 bg-white px-4 py-3">
      <AvatarView avatar={player.avatar} size={64} />
      <div className="text-heading truncate">{player.name}</div>
      <div className="flex items-center gap-2">
        <LifePips lives={player.lives} max={maxLives} />
        <ShieldBadge count={player.shields} />
      </div>
    </div>
  );
}

function QuickDrawStage({ game, players, serverNow }: { game: PublicMiniGame; players: PublicPlayer[]; serverNow: number }) {
  const clock = useRef({ serverNow, at: performance.now() });
  if (clock.current.serverNow !== serverNow) clock.current = { serverNow, at: performance.now() };
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const id = window.setInterval(() => {
      if (isClientPaused()) return;
      setNow(clock.current.serverNow + (performance.now() - clock.current.at));
    }, 50);
    return () => window.clearInterval(id);
  }, []);
  const waiting = Boolean(game.quickDraw && now < game.quickDraw.goAt);
  const over = Boolean(game.quickDraw && (game.quickDraw.phase === 'done' || now >= game.quickDraw.endsAt));
  const remain = Math.max(0, (game.quickDraw?.endsAt ?? now) - now);
  return (
    <div className="space-y-4">
      <div
        className="rounded-[28px] px-6 py-10 text-center text-display"
        style={{
          background: over ? '#d5d9e4' : waiting ? '#ff8a8a' : '#3ddc64',
          color: over ? '#16120c' : waiting ? '#6b0f0f' : '#053d14',
        }}
      >
        {over ? 'Quick Draw over' : waiting ? 'WAIT...' : `TAP! · ${(remain / 1000).toFixed(1)}s`}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {game.playerIds.map((id) => {
          const player = players.find((p) => p.id === id);
          return (
            <div key={id} className="rounded-3xl border border-zinc-200 px-4 py-4 text-center">
              <div className="text-heading">{player?.name}</div>
              <div className="text-display mt-3">{game.quickDraw!.scores[id] ?? 0}</div>
              <div className="text-meta mt-2">
                {(game.quickDraw!.penalties?.[id] ?? 0) > 0 ? 'False start · -1 / +2s' : 'Taps'}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function LiveGame({ game, players, serverNow }: { game: PublicMiniGame; players: PublicPlayer[]; serverNow: number }) {
  if (game.ticTacToe) {
    return (
      <div className="mx-auto grid w-[min(100%,420px)] grid-cols-3 gap-3">
        {game.ticTacToe.board.map((cell, index) => (
          <div
            key={index}
            className="flex aspect-square items-center justify-center rounded-3xl text-display"
            style={{
              background: cell === 'X' ? '#ff8a8a' : cell === 'O' ? '#8aa4c8' : '#efe6c8',
              color: cell === 'X' ? '#6b0f0f' : '#12203a',
            }}
          >
            {cell ?? ''}
          </div>
        ))}
      </div>
    );
  }
  if (game.connectFour) {
    const rows = [3, 2, 1, 0];
    return (
      <div className="mx-auto grid w-[min(100%,460px)] grid-cols-5 gap-3 rounded-[28px] bg-sky-100 p-4">
        {rows.flatMap((row) =>
          Array.from({ length: 5 }, (_, col) => {
            const cell = game.connectFour!.board[row * 5 + col];
            return (
              <div
                key={`${row}-${col}`}
                className="aspect-square rounded-full"
                style={{ background: cell === 'R' ? '#fb7185' : cell === 'Y' ? '#facc15' : '#ffffff' }}
              />
            );
          }),
        )}
      </div>
    );
  }
  if (game.rps) {
    return (
      <div className="grid gap-4 md:grid-cols-2">
        {game.playerIds.map((id) => {
          const player = players.find((p) => p.id === id);
          const thrown = game.rps!.revealed ? game.rps!.throws[id] : game.rps!.throws[id] ? 'Locked' : '…';
          return (
            <div key={id} className="rounded-3xl border border-zinc-200 px-4 py-6 text-center">
              <div className="text-heading">{player?.name}</div>
              <div className="text-display mt-3 capitalize">{thrown ?? '…'}</div>
              <div className="text-meta mt-2">Score {game.rps!.scores[id] ?? 0}</div>
            </div>
          );
        })}
      </div>
    );
  }
  if (game.quickDraw) {
    return <QuickDrawStage game={game} players={players} serverNow={serverNow} />;
  }
  if (game.kind === 'blind') {
    return <HostBlindClockStage game={game} players={players} serverNow={serverNow} />;
  }
  if (game.cutTheWire) {
    return <CutTheWireStage state={game.cutTheWire} serverNow={serverNow} />;
  }
  if (game.hexSnipe) {
    return (
      <div className="space-y-3">
        <p className="text-heading text-center">
          {game.hexSnipe.phase === 'reveal' ? 'Hex Snipe reveal' : game.hexSnipe.phase === 'fire' ? 'Fire!' : 'Hide tokens'}
        </p>
        {game.hexSnipe.revealed && game.hexSnipe.boards ? (
          <div className="grid gap-4 md:grid-cols-2">
            {game.playerIds.map((id) => {
              const player = players.find((entry) => entry.id === id);
              const board = game.hexSnipe!.boards![id];
              return (
                <div key={id} className="text-center">
                  <p className="text-heading">{player?.name} · {board?.hits ?? 0} hits taken · {game.hexSnipe!.hits?.[id] ?? 0} scored</p>
                  <HexSnipeBoard label={`${player?.name ?? 'Player'} grid`} tokens={board?.tokens ?? []} shots={board?.shots ?? []} revealed />
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-body text-center">{Object.values(game.hexSnipe.locked).filter(Boolean).length}/{game.playerIds.length} locked in</p>
        )}
      </div>
    );
  }
  if (game.wordle) {
    return (
      <div className="space-y-3">
        {game.wordle.revealed && game.wordle.secret && <p className="text-display text-center">{game.wordle.secret}</p>}
        <div className="wordle-host-boards">
          {game.playerIds.map((id) => {
            const player = players.find((entry) => entry.id === id);
            const board = game.wordle!.boards[id];
            return (
              <div key={id} className="text-center">
                <p className="text-heading">{player?.name}{board?.solved ? ' · SOLVED!' : ''}</p>
                <WordleGrid rows={board?.tiles ?? []} hideLetters />
              </div>
            );
          })}
        </div>
      </div>
    );
  }
  if (game.hotPotato) {
    return (
      <HotPotatoStage
        players={game.playerIds.map((id) => players.find((player) => player.id === id)).filter((player): player is PublicPlayer => Boolean(player))}
        holderId={game.hotPotato.holderId}
        holderName={game.hotPotato.holderName}
        lastPasserName={game.hotPotato.lastPasserName}
        passCount={game.hotPotato.passCount}
        exploding={game.hotPotato.exploding}
      />
    );
  }
  if (game.speedTap) {
    return (
      <div className="grid gap-4 md:grid-cols-2">
        {game.playerIds.map((id) => {
          const player = players.find((p) => p.id === id);
          return (
            <div key={id} className="rounded-3xl border border-zinc-200 px-4 py-6 text-center">
              <div className="text-heading">{player?.name}</div>
              <div className="text-display mt-3">{game.speedTap!.scores[id] ?? 0}</div>
              <div className="text-meta mt-2">Taps</div>
            </div>
          );
        })}
      </div>
    );
  }
  if (game.cardHigherLower) {
    const shown = game.cardHigherLower.phase === 'reveal' && game.cardHigherLower.next
      ? game.cardHigherLower.next
      : game.cardHigherLower.face;
    return (
      <div className="rounded-[28px] border border-zinc-200 bg-white px-6 py-8 text-center">
        <p className="text-meta">Higher or Lower · Card {game.cardHigherLower.flipNumber} / {game.cardHigherLower.flipCount}</p>
        <p className="text-body mt-2">2 low · Ace high</p>
        <div className={`playing-card mx-auto mt-4 ${game.cardHigherLower.phase === 'reveal' ? 'is-flipped' : ''}`}>
          <span>{shown.label}</span>
        </div>
        <p className="text-meta mt-4">{game.cardHigherLower.lockedCount}/{game.cardHigherLower.playerCount} locked in</p>
        <div className="mt-4 grid gap-2 md:grid-cols-2">
          {game.playerIds.map((id) => {
            const player = players.find((entry) => entry.id === id);
            return (
              <div key={id} className="rounded-2xl px-4 py-3" style={{ background: '#efe6c8' }}>
                <div className="text-heading">{player?.name}</div>
                <div className="text-display mt-2">{game.cardHigherLower!.scores[id] ?? 0}</div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }
  if (game.kind === 'pointless' && game.pointless) {
    return <PointlessReveal state={game.pointless} players={players} serverNow={serverNow} large />;
  }
  if (game.kind === 'guess_nearest' && game.guessNearest) {
    return (
      <div className="rounded-[28px] border border-zinc-200 bg-white px-6 py-8 text-center">
        <p className="text-heading">{game.guessNearest.prompt}</p>
        {!game.guessNearest.revealed && (
          <p className="text-meta mt-4">{game.guessNearest.submittedCount}/{game.guessNearest.playerCount} locked in</p>
        )}
        {game.guessNearest.revealed && (
          <div className="mt-4 space-y-3">
            <p className="text-display">{game.guessNearest.answer} {game.guessNearest.unit}</p>
            <div className="grid gap-2 md:grid-cols-2">
              {(game.guessNearest.rows ?? []).map((row) => (
                <div
                  key={row.id}
                  className="rounded-2xl px-4 py-3"
                  style={{ background: row.winner ? '#ffc107' : '#efe6c8' }}
                >
                  <div className="text-heading">{row.rank != null ? `#${row.rank} ` : ''}{row.name}</div>
                  <div className="text-body mt-1">
                    {row.guess ?? '—'} {game.guessNearest!.unit}
                    {row.offBy != null ? ` · off by ${row.offBy}` : ''}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }
  if (game.hexTap) {
    return (
      <div className="grid gap-4 md:grid-cols-2">
        {game.playerIds.map((id) => {
          const player = players.find((p) => p.id === id);
          return (
            <div key={id} className="rounded-3xl border border-zinc-200 px-4 py-6 text-center">
              <div className="text-heading">{player?.name}</div>
              <div className="text-display mt-3">{game.hexTap!.scores[id] ?? 0}</div>
              <div className="text-meta mt-2">Hex Tap score</div>
            </div>
          );
        })}
      </div>
    );
  }
  if (game.splitOrSteal) {
    const [firstId, secondId] = game.playerIds;
    const first = players.find((p) => p.id === firstId);
    const second = players.find((p) => p.id === secondId);
    const revealed = game.splitOrSteal.revealed;
    return (
      <div className="space-y-4">
        <SplitOrStealGrid
          youChoice={revealed ? game.splitOrSteal.choices[firstId ?? ''] ?? null : null}
          themChoice={revealed ? game.splitOrSteal.choices[secondId ?? ''] ?? null : null}
          rowLabel={first?.name ?? 'You'}
          colLabel={second?.name ?? 'Them'}
        />
        <div className="grid gap-4 md:grid-cols-2">
          {game.playerIds.map((id) => {
            const player = players.find((p) => p.id === id);
            const choice = game.splitOrSteal!.revealed ? game.splitOrSteal!.choices[id] : game.splitOrSteal!.choices[id] ? 'Locked' : '…';
            return (
              <div
                key={id}
                className="rounded-3xl px-4 py-8 text-center"
                style={{
                  background: choice === 'steal' ? '#ff8a8a' : choice === 'split' ? '#3ddc64' : '#efe6c8',
                  color: choice === 'steal' ? '#6b0f0f' : choice === 'split' ? '#053d14' : '#111111',
                }}
              >
                <div className="text-heading">{player?.name}</div>
                <div className="text-display mt-3 capitalize">{choice ?? '…'}</div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }
  return (
    <div className="rounded-3xl border border-zinc-200 bg-white px-6 py-10 text-center">
      <p className="text-display">{game.prompt ?? GAME_LABEL[game.kind] ?? 'Mini-game'}</p>
      {game.progress && <p className="text-heading mt-4">{game.progress}</p>}
    </div>
  );
}

export default function ShowdownBoard({ pub }: { pub: PublicRoomState }) {
  const finalists = pub.players.filter((p) => p.isAlive);
  const games = pub.miniGames;
  return (
    <section className="flex min-h-[min(68vh,640px)] flex-col" data-showdown="true">
      <p className="text-display text-center tracking-[0.18em]" style={{ color: '#9f1239' }}>
        SHOWDOWN
      </p>
      <div className={`mt-4 grid gap-3 ${finalists.length === 2 ? 'grid-cols-[1fr_auto_1fr] items-center' : 'grid-cols-2 md:grid-cols-3'}`}>
        {finalists.length === 2 ? (
          <>
            {finalists[0] && <Finalist player={finalists[0]} maxLives={pub.maxLives} />}
            <div className="text-heading text-center">VS</div>
            {finalists[1] && <Finalist player={finalists[1]} maxLives={pub.maxLives} />}
          </>
        ) : (
          finalists.map((player) => <Finalist key={player.id} player={player} maxLives={pub.maxLives} />)
        )}
      </div>
      <div className="mt-5 flex min-h-0 flex-1 flex-col justify-center gap-4">
        {games.length === 0 && <p className="text-heading text-center">Get ready</p>}
        {games.map((game) => (
          <div key={game.id} data-live-game={game.kind}>
            <p className="text-heading mb-1 text-center" data-minigame-title-text="true">{GAME_LABEL[game.kind] ?? game.kind}</p>
            {game.progress && <p className="text-body mb-3 text-center" data-minigame-progress="true">{game.progress}</p>}
            <LiveGame game={game} players={pub.players} serverNow={pub.serverNow} />
          </div>
        ))}
      </div>
    </section>
  );
}
