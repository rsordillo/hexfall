import { GAME_TITLES } from '@shared/gameRules';
import type { ContestResult, MiniGameKind, PublicPlayer, PublicRoomState, ResourceKind } from '@shared/types';
import FeedCard from '../components/FeedCard';
import { NamedPlayer } from '../components/FeedText';
import { FoodIcon, IronIcon, ShieldIcon, WoodIcon } from '../components/Icons';
import { LifePips } from '../components/StatusPips';

const RESOURCE_LABEL: Record<ResourceKind, string> = { wood: 'Wood', food: 'Food', iron: 'Iron' };

function ResourceGainChip({ kind }: { kind: ResourceKind }) {
  const Icon = kind === 'wood' ? WoodIcon : kind === 'food' ? FoodIcon : IronIcon;
  const style = kind === 'wood'
    ? { background: '#3ddc64', color: '#053d14' }
    : kind === 'food'
      ? { background: '#ffc107', color: '#5c2200' }
      : { background: '#8aa4c8', color: '#12203a' };
  return (
    <span className="chip" style={style}>
      <Icon size={14} />
      +1 {RESOURCE_LABEL[kind]}
    </span>
  );
}
import { OutcomeBadge, WashupHexMap } from '../components/GameVisuals';
import ConfettiBurst from '../components/ConfettiBurst';

const GAME_NAMES: Record<MiniGameKind, string> = {
  precision: 'Precision Stop',
  trivia: 'Quiz',
  blind: 'Blind Clock',
  reaction: 'Reaction Duel',
  estimate: 'Estimate',
  memory: 'Memory Flash',
  math: 'Math Sprint',
  higher_lower: 'Higher or Lower',
  tic_tac_toe: 'Tic-Tac-Toe',
  split_or_steal: GAME_TITLES.split_or_steal,
  connect_four: GAME_TITLES.connect_four,
  rps: 'Rock Paper Scissors',
  hex_tap: 'Hex Tap',
  quick_draw: 'Quick Draw',
  hot_potato: 'Hot Potato Bomb',
  speed_tap: 'Speed Tap Race',
  card_higher_lower: 'Higher or Lower',
  guess_nearest: 'Guess the Nearest',
  cut_the_wire: 'Cut the Wire',
  hex_snipe: 'Hex Snipe',
  wordle: GAME_TITLES.wordle,
  pointless: GAME_TITLES.pointless,
};

export default function RoundWashup({ state }: { state: PublicRoomState }) {
  const { round, players, roundWashup, lastSummary, map, maxLives } = state;
  const contests = roundWashup?.contests ?? [];
  const changes = roundWashup?.changes ?? [];
  const resourceGains = roundWashup?.resourceGains ?? [];
  const collapsed = roundWashup?.collapsed ?? [];
  const name = (id: string) => players.find((player) => player.id === id)?.name ?? 'Unknown player';

  if (!roundWashup) {
    return (
      <section aria-labelledby="washup-heading" className="card space-y-3 p-5">
        <h2 id="washup-heading" className="text-heading">Round {round} wash-up</h2>
        <p>Detailed results are unavailable for this round.</p>
        {lastSummary.map((event) => <FeedCard key={event.id} event={event} players={players} />)}
      </section>
    );
  }

  return (
    <section aria-labelledby="washup-heading" className="card relative min-w-0 max-w-full space-y-4 overflow-x-hidden p-5">
      <ConfettiBurst active={contests.some((contest) => contest.players.some((row) => row.outcome === 'winner'))} />
      <header>
        <h2 id="washup-heading" className="text-heading">Round {round} wash-up</h2>
        {roundWashup.clash && <p className="text-body">
          Centre clash {roundWashup.clash} · {roundWashup.clash} damage to the bottom half. The game breaks ties at the damage cutoff.
        </p>}
      </header>
      <section aria-labelledby="changes-heading">
        <h3 id="changes-heading" className="text-heading">What changed</h3>
        {collapsed.length > 0 && (
          <div className="mt-2 rounded-2xl border border-zinc-200 p-3">
            <p className="text-body">{collapsed.length === 1 ? `Tile ${collapsed[0]} fell` : `Tiles ${collapsed.join(', ')} fell`}</p>
            <WashupHexMap map={map} collapsed={collapsed} />
          </div>
        )}
        {changes.length === 0 && <p className="mt-1">No lives or shields changed.</p>}
        {resourceGains.length > 0 && (
          <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3" aria-label="Round-end resources">
            {resourceGains.map(({ id, kind }) => {
              const player = players.find((entry) => entry.id === id);
              return (
                <li key={`${id}-${kind}`} className="washup-change-card">
                  <div className="min-w-0 flex-1">
                    {player ? <NamedPlayer player={player} size={40} /> : <strong className="break-words">{name(id)}</strong>}
                    <div className="mt-1">
                      <ResourceGainChip kind={kind} />
                    </div>
                    <p className="text-body mt-1">Finished the round on {RESOURCE_LABEL[kind]}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {changes.length > 0 && (
          <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {changes.map(({ id, livesLost, livesGained, shieldsUsed }) => {
              const player = players.find((entry) => entry.id === id);
              const dead = player?.isAlive === false;
              const livesAfter = player?.lives ?? 0;
              const livesBefore = Math.max(0, livesAfter + livesLost - livesGained);
              const details = [
                livesLost > 0 ? `Lost ${livesLost} ${livesLost === 1 ? 'life' : 'lives'}` : null,
                livesGained > 0 ? `Gained ${livesGained} ${livesGained === 1 ? 'life' : 'lives'}` : null,
                shieldsUsed > 0 ? `Used ${shieldsUsed} ${shieldsUsed === 1 ? 'shield' : 'shields'}` : null,
                dead ? 'Died' : null,
              ].filter(Boolean);
              const causes = changes.find((change) => change.id === id)?.causes ?? [];
              return (
                <li key={id} className={`washup-change-card ${dead ? 'is-out' : ''}`}>
                  <div className="min-w-0 flex-1">
                    {player ? <NamedPlayer player={player} size={40} /> : <strong className="break-words">{name(id)}</strong>}
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <LifePips lives={livesBefore} max={maxLives} />
                      <span className="text-heading" aria-hidden>→</span>
                      <LifePips lives={livesAfter} max={maxLives} />
                      {shieldsUsed > 0 && (
                        <span className="inline-flex items-center gap-1 text-body" style={{ color: '#12203a' }}>
                          <ShieldIcon size={18} />
                          Shield
                        </span>
                      )}
                    </div>
                    <p className="text-body mt-1">{details.join(' · ')}</p>
                    {causes.length > 0 && (
                      <p className="mt-1 flex flex-wrap gap-1">
                        {causes.map((cause) => (
                          <span key={cause} className="chip" style={{ background: '#ff8a8a', color: '#6b0f0f' }}>{cause}</span>
                        ))}
                      </p>
                    )}
                    {dead && <p className="text-body font-bold" style={{ color: '#6b0f0f' }}>Out</p>}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {lastSummary.length > 0 && (
          <div className="mt-3 space-y-2">
            {lastSummary.filter((event) => event.kind === 'murder').map((event) => <FeedCard key={event.id} event={event} players={players} />)}
            {lastSummary.some((event) => event.kind !== 'murder') && (
              <details>
                <summary className="cursor-pointer">Round feed</summary>
                <div className="mt-2 space-y-2">
                  {lastSummary.filter((event) => event.kind !== 'murder').map((event) => <FeedCard key={event.id} event={event} players={players} />)}
                </div>
              </details>
            )}
          </div>
        )}
      </section>
      {contests.length === 0 && <p>No contests this round.</p>}
      <div className={`grid min-w-0 items-start gap-3 ${contests.length > 1 ? 'xl:grid-cols-2' : ''}`}>
        {contests.map((contest) => <ContestCard key={contest.id} contest={contest} name={name} players={players} />)}
      </div>
    </section>
  );
}

function ContestCard({ contest, name, players }: { contest: ContestResult; name: (id: string) => string; players: PublicPlayer[] }) {
  const modeLabel = contest.mode === 'brawl' || contest.mode === 'ffa' ? 'Brawl' : contest.mode === '1v1' ? 'Duel' : 'Solo';
  const title = `${GAME_NAMES[contest.kind]}${contest.hex ? ` · ${contest.hex}` : ''} · ${modeLabel}`;
  return (
    <article className="min-w-0 max-w-full rounded-2xl border border-zinc-200 p-4">
      <h3 className="text-heading">{title}</h3>
      {(contest.kind === 'estimate' || contest.kind === 'guess_nearest') && contest.answers[0] && (
        <p className="mt-1">{contest.answers[0].prompt} <strong>Correct answer</strong>: {contest.answers[0].answer}</p>
      )}
      {contest.kind === 'wordle' && contest.answers[0] && (
        <p className="mt-1" data-wordle-secret="true">Word: <strong>{contest.answers[0].answer}</strong></p>
      )}
      {contest.kind === 'pointless' && contest.answers[0] && (
        <p className="mt-1">{contest.answers[0].prompt} <strong>{contest.answers[0].answer}</strong></p>
      )}
      <div className="mt-2 w-full min-w-0">
        <table aria-label={`${title} results`} className="w-full table-fixed text-left text-body">
          <colgroup>
            <col className="w-[7.5rem]" />
            <col />
            <col className="w-[22%]" />
            <col className="w-[28%]" />
            <col className="w-[7.5rem]" />
          </colgroup>
          <thead>
            <tr className="border-b border-zinc-200">
              <th scope="col" className="py-1 pr-2">Rank</th>
              <th scope="col" className="py-1 pr-2">Player</th>
              <th scope="col" className="py-1 pr-2">Score</th>
              <th scope="col" className="py-1 pr-2">Margin</th>
              <th scope="col" className="py-1 whitespace-nowrap">Result</th>
            </tr>
          </thead>
          <tbody>
            {contest.players.map((row) => (
              <tr key={row.id} className="washup-contest-row border-b border-zinc-100 last:border-0">
                <td className="py-1 pr-2 align-middle">{row.rankLabel ?? row.rank ?? '-'}</td>
                <th scope="row" className="min-w-0 py-1 pr-2 align-middle font-medium">
                  {(() => {
                    const player = players.find((entry) => entry.id === row.id);
                    return player ? <NamedPlayer player={player} size={32} /> : name(row.id);
                  })()}
                </th>
                <td className="py-1 pr-2 align-middle break-words">{row.score ?? (row.noShow ? 'No-show' : '-')}{row.edge && row.score && ' · Edge'}</td>
                <td className="py-1 pr-2 align-middle break-words">{row.margin ?? '-'}</td>
                <td className="py-1 align-middle">
                  <OutcomeBadge outcome={row.outcome} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {(contest.kind === 'trivia' || contest.kind === 'math' || contest.kind === 'higher_lower') && contest.answers.length > 0 && (
        <div className="mt-3">
          <h4 className="font-semibold">Answer key</h4>
          <ol className="list-decimal space-y-1 pl-5">
            {contest.answers.map(({ prompt, answer }, index) => <li key={index}>{prompt} <strong>{answer}</strong></li>)}
          </ol>
        </div>
      )}
    </article>
  );
}
