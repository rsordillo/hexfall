import { useEffect, useRef, useState } from 'react';
import { GAME_TITLES, speedTieBreakNote } from '@shared/gameRules';
import type { PublicMiniGame, PublicPlayer } from '@shared/types';
import AvatarView from '../components/AvatarView';
import { SplitOrStealGrid } from '../components/GameVisuals';
import HotPotatoStage from '../components/HotPotatoStage';
import { isClientPaused } from '../lib/pauseClock';
import CutTheWireStage from '../components/CutTheWireStage';
import HexSnipeBoard from '../components/HexSnipeBoard';
import { WordleGrid } from '../components/WordleBoard';
import PointlessReveal from './PointlessReveal';

function QuickDrawHostProgress({
  game,
  players,
  serverNow,
  large,
}: {
  game: PublicMiniGame;
  players: PublicPlayer[];
  serverNow: number;
  large: boolean;
}) {
  const clock = useRef({ serverNow, at: performance.now() });
  if (clock.current.serverNow !== serverNow) clock.current = { serverNow, at: performance.now() };
  const [now, setNow] = useState(serverNow);
  useEffect(() => {
    const id = window.setInterval(() => {
      if (isClientPaused()) return;
      setNow(clock.current.serverNow + (performance.now() - clock.current.at));
    }, 80);
    return () => window.clearInterval(id);
  }, []);
  const state = game.quickDraw!;
  const waiting = now < state.goAt;
  const over = state.phase === 'done' || now >= state.endsAt;
  const remain = Math.max(0, state.endsAt - now);
  return (
    <div className="mt-2 space-y-2">
      <p
        className={`rounded-xl px-3 py-2 text-center ${large ? 'text-display' : 'text-heading'}`}
        style={{
          background: over ? '#d5d9e4' : waiting ? '#ff8a8a' : '#3ddc64',
          color: over ? '#16120c' : waiting ? '#6b0f0f' : '#053d14',
        }}
      >
        {over ? 'Quick Draw over' : waiting ? 'WAIT...' : `TAP! · ${(remain / 1000).toFixed(1)}s`}
      </p>
      {state.target != null && <p className="text-meta">Win target: {state.target} taps</p>}
      <p className={large ? 'text-heading' : 'text-body'}>
        {game.playerIds.map((id) => {
          const player = players.find((p) => p.id === id);
          return (
            <span key={id} className="mr-2 inline-flex items-center gap-1.5">
              {player && <AvatarView avatar={player.avatar} size={large ? 28 : 20} />}
              {player?.name} {state.scores[id] ?? 0}
              {(state.penalties?.[id] ?? 0) > 0 ? ' · false start' : ''}
            </span>
          );
        })}
      </p>
    </div>
  );
}

export default function HostMinigameCard({
  game,
  players,
  serverNow,
  size = 'compact',
}: {
  game: PublicMiniGame;
  players: PublicPlayer[];
  serverNow: number;
  size?: 'compact' | 'stage' | 'duo';
}) {
  const large = size !== 'compact';
  const avatarSize = size === 'stage' ? 56 : size === 'duo' ? 40 : 22;
  const title = GAME_TITLES[game.kind] ?? 'Mini-game';
  const contest = game.mode === '1v1' || game.playerIds.length === 2 ? 'Duel' : game.mode === 'solo' ? 'Solo' : 'Brawl';
  const speedNote = game.speedNote ?? speedTieBreakNote(game.kind, game.mode);

  return (
    <article
      className={`host-fight-card is-${size}`}
      data-host-fight-card={game.id}
      data-minigame-kind={game.kind}
      data-minigame-title={title}
    >
      <p className="host-fight-kicker">{contest}</p>
      <h2 className="host-fight-title" data-minigame-title-text="true">{title}</h2>
      {speedNote && (
        <p className="text-meta mt-1" data-speed-tiebreak="true" style={{ textTransform: 'none', letterSpacing: 0 }}>{speedNote}</p>
      )}
      <div className="host-fight-fighters">
        {game.playerIds.map((id) => {
          const player = players.find((p) => p.id === id);
          if (!player) return null;
          return (
            <span key={id} className="inline-flex items-center gap-2">
              <AvatarView avatar={player.avatar} size={avatarSize} />
              <span className={large ? 'text-heading' : 'text-body'}>{player.name}</span>
            </span>
          );
        })}
      </div>
      {game.progress && (
        <p className="host-fight-progress" data-minigame-progress="true">{game.progress}</p>
      )}
      {game.ticTacToe && (
        <div className={`mt-3 grid gap-1 ${large ? 'w-[min(100%,280px)] grid-cols-3' : 'w-28 grid-cols-3'}`}>
          {game.ticTacToe.board.map((cell, index) => (
            <div
              key={index}
              className={`flex aspect-square items-center justify-center rounded-md ${large ? 'text-heading' : 'text-meta'}`}
              style={{
                background: cell === 'X' ? '#ff8a8a' : cell === 'O' ? '#8aa4c8' : '#efe6c8',
                color: cell === 'X' ? '#6b0f0f' : '#12203a',
                textTransform: 'none',
              }}
            >
              {cell ?? ''}
            </div>
          ))}
        </div>
      )}
      {game.ticTacToe?.draw && <p className="mt-2 text-body">Draw! Both survive</p>}
      {game.connectFour && (
        <div className={`mt-3 grid gap-1 ${large ? 'w-[min(100%,320px)] grid-cols-5' : 'w-36 grid-cols-5'}`}>
          {[3, 2, 1, 0].flatMap((row) =>
            Array.from({ length: 5 }, (_, col) => {
              const cell = game.connectFour!.board[row * 5 + col];
              return (
                <div
                  key={`${row}-${col}`}
                  className="aspect-square rounded-full"
                  style={{ background: cell === 'R' ? '#fb7185' : cell === 'Y' ? '#facc15' : '#efe6c8' }}
                />
              );
            }),
          )}
        </div>
      )}
      {game.splitOrSteal && (
        <div className="mt-2">
          <SplitOrStealGrid
            youChoice={game.splitOrSteal.revealed ? game.splitOrSteal.choices[game.playerIds[0] ?? ''] ?? null : null}
            themChoice={game.splitOrSteal.revealed ? game.splitOrSteal.choices[game.playerIds[1] ?? ''] ?? null : null}
            rowLabel={players.find((p) => p.id === game.playerIds[0])?.name ?? 'You'}
            colLabel={players.find((p) => p.id === game.playerIds[1])?.name ?? 'Them'}
          />
          {game.splitOrSteal.revealed && (
            <p className="mt-2 text-body">
              {game.playerIds.map((id) => {
                const player = players.find((p) => p.id === id);
                return (
                  <span key={id} className="mr-2 inline-flex items-center gap-1.5">
                    {player && <AvatarView avatar={player.avatar} size={20} />}
                    {player?.name}: {game.splitOrSteal!.choices[id]}
                  </span>
                );
              })}
            </p>
          )}
        </div>
      )}
      {game.rps && (
        <p className={`mt-2 ${large ? 'text-heading' : 'text-body'}`}>
          R{game.rps.round} · {game.playerIds.map((id) => {
            const player = players.find((p) => p.id === id);
            return (
              <span key={id} className="mr-2 inline-flex items-center gap-1.5">
                {player && <AvatarView avatar={player.avatar} size={large ? 28 : 20} />}
                {player?.name} {game.rps!.scores[id] ?? 0}
              </span>
            );
          })}
        </p>
      )}
      {game.hexTap && (
        <p className={`mt-2 ${large ? 'text-heading' : 'text-body'}`}>
          {game.playerIds.map((id) => {
            const player = players.find((p) => p.id === id);
            return (
              <span key={id} className="mr-2 inline-flex items-center gap-1.5">
                {player && <AvatarView avatar={player.avatar} size={large ? 28 : 20} />}
                {player?.name} {game.hexTap!.scores[id] ?? 0}
              </span>
            );
          })}
          {game.hexTap.draw && <span className="ml-2">Draw</span>}
        </p>
      )}
      {game.quickDraw && (
        <QuickDrawHostProgress game={game} players={players} serverNow={serverNow} large={large} />
      )}
      {game.hotPotato && (
        <div className="mt-2">
          <HotPotatoStage
            compact={!large}
            players={game.playerIds.map((id) => players.find((player) => player.id === id)).filter((player): player is PublicPlayer => Boolean(player))}
            holderId={game.hotPotato.holderId}
            holderName={game.hotPotato.holderName}
            lastPasserName={game.hotPotato.lastPasserName}
            passCount={game.hotPotato.passCount}
            exploding={game.hotPotato.exploding}
          />
        </div>
      )}
      {game.speedTap && (
        <p className={`mt-2 ${large ? 'text-heading' : 'text-body'}`}>
          {game.playerIds.map((id) => {
            const player = players.find((p) => p.id === id);
            return (
              <span key={id} className="mr-2 inline-flex items-center gap-1.5">
                {player && <AvatarView avatar={player.avatar} size={large ? 28 : 20} />}
                {player?.name} {game.speedTap!.scores[id] ?? 0}
              </span>
            );
          })}
        </p>
      )}
      {game.cardHigherLower && (
        <div className="mt-2 space-y-1">
          <p className="text-meta">Card {game.cardHigherLower.flipNumber} / {game.cardHigherLower.flipCount}</p>
          <p className="text-body">2 low · Ace high</p>
          <div className={`playing-card mt-2 ${game.cardHigherLower.phase === 'reveal' ? 'is-flipped' : ''}`}>
            {(game.cardHigherLower.phase === 'reveal' && game.cardHigherLower.next ? game.cardHigherLower.next : game.cardHigherLower.face).label}
          </div>
          <p className="text-meta">{game.cardHigherLower.lockedCount}/{game.cardHigherLower.playerCount} locked in</p>
          <p className="text-body">
            {game.playerIds.map((id) => {
              const player = players.find((entry) => entry.id === id);
              return (
                <span key={id} className="mr-2 inline-flex items-center gap-1.5">
                  {player && <AvatarView avatar={player.avatar} size={20} />}
                  {player?.name} {game.cardHigherLower!.scores[id] ?? 0}
                </span>
              );
            })}
          </p>
        </div>
      )}
      {game.kind === 'trivia' && game.prompt && (
        <p className={`mt-2 ${large ? 'text-heading' : 'text-body'}`}>{game.prompt}</p>
      )}
      {(game.kind === 'estimate' || game.kind === 'memory' || game.kind === 'math' || game.kind === 'precision' || game.kind === 'reaction' || game.kind === 'higher_lower') && game.prompt && game.prompt !== title && (
        <p className={`mt-2 ${large ? 'text-heading' : 'text-body'}`}>{game.prompt}</p>
      )}
      {game.cutTheWire && (
        <div className="mt-2 w-full">
          <CutTheWireStage state={game.cutTheWire} serverNow={serverNow} compact={!large} />
        </div>
      )}
      {game.hexSnipe && (
        <div className="mt-2 w-full space-y-2">
          <p className={large ? 'text-heading' : 'text-body'}>
            {game.hexSnipe.phase === 'reveal' ? 'Reveal' : game.hexSnipe.phase === 'fire' ? 'Fire' : 'Hide'}
            {!game.hexSnipe.revealed && ` · ${Object.values(game.hexSnipe.locked).filter(Boolean).length}/${game.playerIds.length} locked`}
          </p>
          {game.hexSnipe.revealed && game.hexSnipe.boards && (
            <div className="grid grid-cols-2 gap-2">
              {game.playerIds.map((id) => {
                const player = players.find((entry) => entry.id === id);
                const board = game.hexSnipe!.boards![id];
                return (
                  <div key={id}>
                    <p className="text-meta">{player?.name} · {board?.hits ?? 0} hits taken · {game.hexSnipe!.hits?.[id] ?? 0} scored</p>
                    <HexSnipeBoard
                      label={`${player?.name ?? 'Player'} grid`}
                      tokens={board?.tokens ?? []}
                      shots={board?.shots ?? []}
                      revealed
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
      {game.wordle && (
        <div className="mt-2 w-full space-y-2">
          {game.wordle.revealed && game.wordle.secret && (
            <p className="text-heading">Word: {game.wordle.secret}</p>
          )}
          <div className="wordle-host-boards">
            {game.playerIds.map((id) => {
              const player = players.find((entry) => entry.id === id);
              const board = game.wordle!.boards[id];
              return (
                <div key={id} className="space-y-1">
                  <p className="text-meta">{player?.name}{board?.solved ? ' · SOLVED!' : ''}</p>
                  <WordleGrid rows={board?.tiles ?? []} hideLetters />
                </div>
              );
            })}
          </div>
        </div>
      )}
      {game.kind === 'pointless' && game.pointless && (
        <PointlessReveal state={game.pointless} players={players} serverNow={serverNow} large={large} />
      )}
      {game.kind === 'guess_nearest' && game.guessNearest && (
        <div className="mt-2 space-y-1">
          <p className={large ? 'text-heading' : 'text-body'}>{game.guessNearest.prompt}</p>
          {!game.guessNearest.revealed && (
            <p className="text-meta">{game.guessNearest.submittedCount}/{game.guessNearest.playerCount} locked in</p>
          )}
          {game.guessNearest.revealed && (
            <>
              <p className="text-body"><strong>Correct answer</strong>: {game.guessNearest.answer} {game.guessNearest.unit}</p>
              <ul className="grid gap-1">
                {(game.guessNearest.rows ?? []).map((row) => (
                  <li
                    key={row.id}
                    className="rounded-lg px-2 py-1"
                    style={{ background: row.winner ? '#ffc107' : '#efe6c8' }}
                  >
                    {row.rank != null ? `#${row.rank} ` : ''}{row.name}: {row.guess ?? '—'} {game.guessNearest!.unit}
                    {row.offBy != null ? ` · off by ${row.offBy}` : ' · no guess'}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </article>
  );
}
