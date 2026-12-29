import type { WaitContext } from '@shared/waitContext';
import AvatarView from '../components/AvatarView';
import EncounterBanner from '../components/EncounterBanner';
import ReadyCountdown from '../components/ReadyCountdown';

export default function WaitStatusCard({
  title = 'Wait',
  context,
  serverNow,
  paused = false,
}: {
  title?: string;
  context: WaitContext;
  serverNow?: number;
  paused?: boolean;
}) {
  return (
    <section className="card action-card-pop p-4" data-wait-card="true">
      <h2 className="text-heading mb-3">{title}</h2>
      {context.fights.map((fight) => (
        <div key={fight.id} className="mb-3 rounded-2xl border border-zinc-200 px-3 py-3" data-wait-fight={fight.kind}>
          {fight.kind !== 'mystery' && (
            <EncounterBanner kind={fight.kind === 'brawl' ? 'brawl' : 'duel'} count={1} />
          )}
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {fight.players.map((player, index) => (
              <span key={player.id} className="inline-flex items-center gap-2">
                {index > 0 && fight.players.length === 2 && (
                  <span className="text-meta" style={{ textTransform: 'none', letterSpacing: 0 }}>vs</span>
                )}
                <span className="inline-flex items-center gap-2 rounded-full border border-zinc-200 px-2 py-1">
                  <AvatarView avatar={player.avatar} size={28} />
                  <span className="text-body">{player.name}</span>
                </span>
              </span>
            ))}
          </div>
          {fight.players.length !== 2 && (
            <p className="text-body mt-2">{fight.versus}</p>
          )}
          <p className="text-meta mt-1" style={{ textTransform: 'none', letterSpacing: 0 }}>
            {fight.title} · {fight.status}
          </p>
        </div>
      ))}
      {context.waitingPlayers.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2" data-wait-movers="true">
          {context.waitingPlayers.map((player) => (
            <span key={player.id} className="inline-flex items-center gap-2 rounded-full border border-zinc-200 px-2 py-1">
              <AvatarView avatar={player.avatar} size={28} />
              <span className="text-body">{player.name}</span>
            </span>
          ))}
        </div>
      )}
      <p className="text-body" data-wait-status="true">{context.status}</p>
      {context.endsAt != null && serverNow != null && (
        <ReadyCountdown
          className="ready-countdown mt-2 rounded-xl px-3 py-2 text-center text-heading"
          endsAt={context.endsAt}
          serverNow={serverNow}
          paused={paused}
          prefix="Next game in"
        />
      )}
      {context.action && <p className="text-body mt-2 font-semibold" data-wait-action="true">{context.action}</p>}
    </section>
  );
}
