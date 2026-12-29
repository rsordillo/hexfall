import { GAME_TITLES } from '@shared/gameRules';
import type { ContestResult, PublicPlayer } from '@shared/types';
import { NamedPlayer } from './FeedText';

const GAME_NAMES: Record<string, string> = {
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
  pointless: GAME_TITLES.pointless,
  wordle: GAME_TITLES.wordle,
};

export default function RoundResultCard({
  contest,
  players,
  youId,
}: {
  contest: ContestResult;
  players: PublicPlayer[];
  youId?: string;
}) {
  const modeLabel = contest.mode === 'brawl' || contest.mode === 'ffa' ? 'Brawl' : contest.mode === '1v1' ? 'Duel' : 'Solo';
  const title = `${GAME_NAMES[contest.kind] ?? contest.kind}${contest.hex ? ` · ${contest.hex}` : ''} · ${modeLabel}`;
  const you = youId ? contest.players.find((row) => row.id === youId) : null;
  return (
    <article className="min-w-0 max-w-full rounded-2xl border border-zinc-200 p-4" data-round-result={contest.id}>
      <h3 className="text-heading">{title}</h3>
      {(contest.kind === 'guess_nearest' || contest.kind === 'estimate') && contest.answers[0] && (
        <p className="mt-1 text-body">{contest.answers[0].prompt} <strong>Correct answer</strong>: {contest.answers[0].answer}</p>
      )}
      {contest.kind === 'wordle' && contest.answers[0] && (
        <p className="mt-1 text-body" data-wordle-secret="true">Word: <strong>{contest.answers[0].answer}</strong></p>
      )}
      {contest.kind === 'pointless' && contest.answers[0] && (
        <p className="mt-1 text-body">{contest.answers[0].prompt} <strong>{contest.answers[0].answer}</strong></p>
      )}
      {(contest.kind === 'trivia' || contest.kind === 'math' || contest.kind === 'higher_lower') && contest.answers.length > 0 && (
        <ol className="mt-2 list-decimal space-y-1 pl-5" data-answer-key="true">
          {contest.answers.map(({ prompt, answer }, index) => <li key={index}>{prompt} <strong>{answer}</strong></li>)}
        </ol>
      )}
      {you && (
        <p className="mt-2 rounded-xl px-3 py-2 text-body" style={{ background: '#efe6c8' }} data-your-result="true">
          <strong>{you.rankLabel ?? (you.rank != null ? `#${you.rank}` : 'Result')}</strong>
          {you.score ? ` · ${you.score}` : you.noShow ? ' · No-show' : ''}
          {you.margin ? ` · ${you.margin}` : ''}
        </p>
      )}
      <ul className="mt-2 grid gap-2">
        {contest.players.map((row) => {
          const player = players.find((entry) => entry.id === row.id);
          return (
            <li key={row.id} className="rounded-xl border border-zinc-100 px-3 py-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                {player ? <NamedPlayer player={player} size={28} /> : <strong>{row.id}</strong>}
                <span className="text-body font-bold">{row.rankLabel ?? (row.rank != null ? `#${row.rank}` : '—')}</span>
              </div>
              <p className="text-body mt-1">
                {row.score ?? (row.noShow ? 'No-show' : '—')}
                {row.edge && row.score ? ' · Edge' : ''}
                {row.margin ? ` · ${row.margin}` : ''}
              </p>
            </li>
          );
        })}
      </ul>
    </article>
  );
}
