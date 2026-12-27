import { useEffect, useMemo, useState } from 'react';
import { GAME_TITLES } from '@shared/gameRules';
import type { PublicMiniGame, PublicPlayer } from '@shared/types';
import HostMinigameCard from './HostMinigameCard';

const SPOTLIGHT_MS = 4_000;

export default function HostFightStage({
  games,
  players,
  serverNow,
}: {
  games: PublicMiniGame[];
  players: PublicPlayer[];
  serverNow: number;
}) {
  const ids = useMemo(() => games.map((game) => game.id).join('|'), [games]);
  const [spotlight, setSpotlight] = useState(0);

  useEffect(() => {
    setSpotlight(0);
  }, [ids]);

  useEffect(() => {
    if (games.length < 3) return;
    const timer = window.setInterval(() => {
      setSpotlight((current) => (current + 1) % games.length);
    }, SPOTLIGHT_MS);
    return () => window.clearInterval(timer);
  }, [games.length, ids]);

  if (games.length === 0) return null;

  if (games.length === 1) {
    return (
      <section className="host-fight-stage is-single" data-host-fight-stage="single" aria-live="polite">
        <HostMinigameCard game={games[0]!} players={players} serverNow={serverNow} size="stage" />
      </section>
    );
  }

  if (games.length === 2) {
    return (
      <section className="host-fight-stage is-duo" data-host-fight-stage="duo" aria-live="polite">
        {games.map((game) => (
          <HostMinigameCard key={game.id} game={game} players={players} serverNow={serverNow} size="duo" />
        ))}
      </section>
    );
  }

  const featured = games[spotlight % games.length]!;
  return (
    <section className="host-fight-stage is-spotlight" data-host-fight-stage="spotlight" aria-live="polite">
      <HostMinigameCard game={featured} players={players} serverNow={serverNow} size="stage" />
      <div className="host-fight-pills" data-host-fight-pills="true">
        {games.map((game, index) => {
          const names = game.playerIds
            .map((id) => players.find((player) => player.id === id)?.name)
            .filter(Boolean)
            .join(' vs ');
          return (
            <button
              key={game.id}
              type="button"
              className={`host-fight-pill ${index === spotlight % games.length ? 'is-active' : ''}`}
              onClick={() => setSpotlight(index)}
            >
              <span className="host-fight-pill-title">{GAME_TITLES[game.kind]}</span>
              <span className="host-fight-pill-names">{names}</span>
              {game.progress && <span className="host-fight-pill-progress">{game.progress}</span>}
            </button>
          );
        })}
      </div>
    </section>
  );
}
