import type { PublicMiniGame } from '@shared/types';

export default function PublicAnswerReveal({ games }: { games: PublicMiniGame[] }) {
  const reveals = games.flatMap((game) => {
    if (game.wordle?.revealed && game.wordle.secret) {
      return [{ key: `${game.id}-wordle`, text: `Word: ${game.wordle.secret}` }];
    }
    if (game.guessNearest?.revealed && game.guessNearest.answer != null) {
      return [{ key: `${game.id}-guess`, text: `${game.guessNearest.prompt} Answer: ${game.guessNearest.answer} ${game.guessNearest.unit}` }];
    }
    if ((game.triviaAnswers?.length ?? 0) > 0) {
      return game.triviaAnswers!.map((item, index) => ({
        key: `${game.id}-trivia-${index}`,
        text: `${item.prompt} ${item.answer}`,
      }));
    }
    if (game.pointless?.revealed) {
      const rows = (game.pointless.rows ?? []).map((row) => `${row.name}: ${row.display} (${row.score})`);
      const examples = game.pointless.pointlessExamples?.length
        ? `Pointless (0) answers: ${game.pointless.pointlessExamples.join(', ')}`
        : null;
      return [{
        key: `${game.id}-pointless`,
        text: [game.pointless.prompt, ...rows, examples].filter(Boolean).join(' · '),
      }];
    }
    return [];
  });
  if (reveals.length === 0) return null;
  return (
    <section className="card mb-3 space-y-2 p-4" data-public-answer-reveal="true">
      <h2 className="text-heading">Answers</h2>
      {reveals.map((item) => (
        <p key={item.key} className="text-body" data-wordle-secret={item.key.endsWith('-wordle') ? 'true' : undefined}>
          {item.text}
        </p>
      ))}
    </section>
  );
}
