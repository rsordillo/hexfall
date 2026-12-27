import type { PublicMiniGame, PublicPlayer } from '@shared/types';
import { GAME_TITLES } from '@shared/gameRules';
import AvatarView from '../components/AvatarView';
import { contestWaiting } from './hostStage';

function contestLabel(game: PublicMiniGame): 'Duel' | 'Brawl' {
  return game.mode === '1v1' || game.playerIds.length === 2 ? 'Duel' : 'Brawl';
}

function fightersFor(game: PublicMiniGame, players: PublicPlayer[]): PublicPlayer[] {
  return game.playerIds
    .map((id) => players.find((player) => player.id === id))
    .filter((player): player is PublicPlayer => Boolean(player));
}

function brawlAvatarSize(count: number): number {
  if (count <= 4) return 88;
  if (count <= 8) return 72;
  if (count <= 12) return 56;
  return 44;
}

function FighterPortrait({
  player,
  size,
}: {
  player: PublicPlayer;
  size: number;
}) {
  return (
    <div className="fighter-portrait" data-fighter-id={player.id}>
      <div className="fighter-avatar-frame" style={{ width: size, height: size }}>
        <AvatarView avatar={player.avatar} size={size} />
      </div>
      <div className="fighter-name" data-fighter-name={player.name}>{player.name}</div>
    </div>
  );
}

function DuelStage({ game, players }: { game: PublicMiniGame; players: PublicPlayer[] }) {
  const fighters = fightersFor(game, players);
  const [left, right] = fighters;
  return (
    <article className="fighter-lineup is-duel" data-fighter-lineup="duel" data-game-id={game.id}>
      <p className="fighter-kicker">Duel</p>
      <h2 className="fighter-title">{GAME_TITLES[game.kind]}</h2>
      <div className="fighter-duel-row">
        {left && <FighterPortrait player={left} size={120} />}
        <div className="fighter-vs" aria-hidden="true">VS</div>
        {right && <FighterPortrait player={right} size={120} />}
      </div>
    </article>
  );
}

function BrawlStage({ game, players }: { game: PublicMiniGame; players: PublicPlayer[] }) {
  const fighters = fightersFor(game, players);
  const size = brawlAvatarSize(fighters.length);
  return (
    <article className="fighter-lineup is-brawl" data-fighter-lineup="brawl" data-game-id={game.id} data-fighter-count={fighters.length}>
      <p className="fighter-kicker">Brawl</p>
      <h2 className="fighter-title">{GAME_TITLES[game.kind]}</h2>
      <div
        className="fighter-brawl-grid"
        style={{ gridTemplateColumns: `repeat(${Math.min(fighters.length, fighters.length > 12 ? 7 : fighters.length > 8 ? 6 : fighters.length > 4 ? 4 : 3)}, minmax(0, 1fr))` }}
      >
        {fighters.map((player) => (
          <FighterPortrait key={player.id} player={player} size={size} />
        ))}
      </div>
    </article>
  );
}

export default function FighterLineup({
  games,
  players,
}: {
  games: PublicMiniGame[];
  players: PublicPlayer[];
}) {
  const contests = games.filter(contestWaiting);
  if (contests.length === 0) return null;
  return (
    <section className="fighter-lineup-stage" data-fighter-lineup-stage="true" aria-live="polite">
      {contests.map((game) => (
        contestLabel(game) === 'Duel'
          ? <DuelStage key={game.id} game={game} players={players} />
          : <BrawlStage key={game.id} game={game} players={players} />
      ))}
    </section>
  );
}
