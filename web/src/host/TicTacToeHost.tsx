import type { PublicMiniGame, PublicPlayer } from '@shared/types';
import AvatarView from '../components/AvatarView';

const MARK_STYLE = {
  X: { background: '#ff8a8a', color: '#6b0f0f', ring: '#9f1239' },
  O: { background: '#8aa4c8', color: '#12203a', ring: '#1d4ed8' },
} as const;

function seatName(playerId: string, players: PublicPlayer[]): string {
  if (playerId === 'computer') return 'Computer';
  return players.find((player) => player.id === playerId)?.name ?? 'Player';
}

export default function TicTacToeHost({
  game,
  players,
  large = true,
}: {
  game: PublicMiniGame;
  players: PublicPlayer[];
  large?: boolean;
}) {
  const ttt = game.ticTacToe;
  if (!ttt) return null;
  const seats = [...(ttt.seats ?? [])].sort((a, b) => a.mark.localeCompare(b.mark));
  const avatarSize = large ? 32 : 22;

  return (
    <div className="ttt-host mt-2 flex w-full min-w-0 flex-col items-center gap-2" data-ttt-host="true">
      <div className="ttt-host-seats" data-ttt-seats="true">
        {seats.map((seat) => {
          const player = players.find((entry) => entry.id === seat.playerId);
          const style = MARK_STYLE[seat.mark];
          const active = ttt.turnPlayerId === seat.playerId && !ttt.winner && !ttt.draw;
          return (
            <div
              key={seat.playerId}
              className={`ttt-host-seat ${active ? 'is-turn' : ''}`}
              data-ttt-mark={seat.mark}
              data-ttt-player={seatName(seat.playerId, players)}
              data-ttt-turn={active ? 'true' : 'false'}
              style={{
                background: style.background,
                color: style.color,
                boxShadow: active ? `0 0 0 3px ${style.ring}` : undefined,
              }}
            >
              {player ? <AvatarView avatar={player.avatar} size={avatarSize} /> : (
                <span className="ttt-host-computer" aria-hidden>🤖</span>
              )}
              <div className="min-w-0">
                <div className="ttt-host-name">{seatName(seat.playerId, players)}</div>
                <div className="ttt-host-mark">{seat.mark}{active ? ' · turn' : ''}</div>
              </div>
            </div>
          );
        })}
      </div>
      <div className={`ttt-host-board ${large ? 'is-large' : 'is-compact'}`}>
        {ttt.board.map((cell, index) => (
          <div
            key={index}
            className="ttt-host-cell"
            style={{
              background: cell === 'X' ? '#ff8a8a' : cell === 'O' ? '#8aa4c8' : '#efe6c8',
              color: cell === 'X' ? '#6b0f0f' : '#12203a',
            }}
          >
            {cell ?? ''}
          </div>
        ))}
      </div>
      {ttt.draw && <p className="text-body">Draw! Both survive</p>}
      {ttt.winner && (
        <p className="text-body">
          {seatName(seats.find((seat) => seat.mark === ttt.winner)?.playerId ?? '', players)} wins as {ttt.winner}
        </p>
      )}
    </div>
  );
}
