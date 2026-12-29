import { GAME_TITLES } from '@shared/gameRules';
import type { DamageEvent, MiniGameKind, PublicPlayer } from '@shared/types';
import AvatarView from './AvatarView';
import FeedText from './FeedText';

const GAME_LABEL: Partial<Record<MiniGameKind, string>> = {
  precision: 'Stop',
  trivia: 'Trivia',
  blind: 'Clock',
  reaction: 'Draw',
  estimate: 'Estimate',
  memory: 'Memory',
  math: 'Math',
  higher_lower: 'Higher/Lower',
  tic_tac_toe: 'Tic-Tac-Toe',
  split_or_steal: GAME_TITLES.split_or_steal,
  connect_four: GAME_TITLES.connect_four,
  rps: 'RPS',
  hex_tap: 'Hex Tap',
  quick_draw: 'Quick Draw',
  hot_potato: 'Hot Potato',
  speed_tap: 'Speed Tap',
  card_higher_lower: 'Higher or Lower',
  guess_nearest: 'Nearest',
  cut_the_wire: 'Cut the Wire',
  hex_snipe: 'Hex Snipe',
  wordle: GAME_TITLES.wordle,
  pointless: GAME_TITLES.pointless,
};

export default function FeedCard({
  event,
  delayMs = 0,
  players = [],
}: {
  event: DamageEvent;
  delayMs?: number;
  players?: PublicPlayer[];
}) {
  const murder = event.kind === 'murder' || event.severity === 'danger';
  const roundUp = event.kind === 'mystery' || event.text.startsWith('Mass Brawl') || event.text.startsWith('Round-up');
  const trade = event.kind === 'trade';
  if (event.duel) {
    const duel = event.duel;
    return (
      <div
        className="event-card rounded-xl border border-zinc-200 px-3 py-2"
        data-feed-kind="duel"
        data-duel-card="true"
        style={{ animationDelay: `${delayMs}ms` }}
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="chip" style={{ background: '#e9d5ff', color: '#5b21b6' }}>
            {GAME_LABEL[duel.gameKind] ?? 'Duel'}
          </span>
          {duel.draw && <span className="chip" style={{ background: '#efe6c8', color: '#3f3f46' }}>Draw</span>}
        </div>
        <div className="grid min-w-0 gap-2">
          {duel.sides.map((side, index) => (
            <div key={side.playerId} className="min-w-0">
              {index === 1 && <div className="text-meta mb-1">vs</div>}
              <div
                className={`flex min-w-0 items-center gap-1.5 rounded-xl px-2 py-1 ${side.outcome === 'win' ? '' : 'opacity-55'}`}
                style={{
                  background: side.outcome === 'win' ? '#3ddc64' : '#efe6c8',
                  boxShadow: side.outcome === 'win' ? 'inset 0 0 0 2px #16a34a' : undefined,
                }}
              >
                <AvatarView avatar={side.avatar} size={26} />
                <div className="min-w-0">
                  <div className="truncate text-body">{side.name}</div>
                  <div className="text-meta" style={{ textTransform: 'none', letterSpacing: 0 }}>
                    {side.outcome === 'win' ? 'Winner' : side.outcome === 'shielded' ? 'Shielded' : side.outcome === 'draw' ? 'Draw' : '-1 ❤'}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div
      className="event-card rounded-xl px-3 py-2 text-body"
      data-feed-kind={event.kind}
      style={{
        animationDelay: `${delayMs}ms`,
        background: murder ? '#ff8a8a' : roundUp ? '#EDE9FE' : trade ? '#FFE08A' : undefined,
        border: murder ? '1.5px solid #DC2626' : roundUp ? '1.5px solid #7C3AED' : trade ? '1.5px solid #111111' : '1px solid #111111',
        color: murder ? '#6b0f0f' : roundUp ? '#5B21B6' : trade ? '#3F2A00' : undefined,
        fontWeight: murder || roundUp || trade ? 650 : undefined,
      }}
    >
      <FeedText text={event.text} players={players} size={24} />
    </div>
  );
}
