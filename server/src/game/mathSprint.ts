export interface MathQuestion {
  id: string;
  prompt: string;
  options: [string, string, string, string];
  answer: number;
}

function uniqueOptions(answer: number, rng: { int(n: number): number; shuffle<T>(items: T[]): T[] }): [string, string, string, string] {
  const values = new Set<number>([answer]);
  const deltas = [1, 2, 3, 4, 5, 6, 8, 10, 12, -1, -2, -3, -4, -5, -6, -8, -10];
  for (const delta of rng.shuffle(deltas)) {
    const next = answer + delta;
    if (next >= 0) values.add(next);
    if (values.size >= 4) break;
  }
  while (values.size < 4) values.add(answer + values.size + 7);
  const shuffled = rng.shuffle([...values]).slice(0, 4);
  if (!shuffled.includes(answer)) shuffled[0] = answer;
  return rng.shuffle(shuffled).map(String) as [string, string, string, string];
}

export function generateMathQuestion(
  rng: { int(n: number): number; shuffle<T>(items: T[]): T[] },
  index: number,
): MathQuestion {
  const kind = rng.int(4);
  let prompt = '';
  let answer = 0;
  if (kind === 0) {
    const a = 11 + rng.int(9);
    const b = 3 + rng.int(7);
    answer = a * b;
    prompt = `${a} × ${b}`;
  } else if (kind === 1) {
    const a = 80 + rng.int(120);
    const b = 15 + rng.int(Math.min(60, a - 10));
    answer = a - b;
    prompt = `${a} − ${b}`;
  } else if (kind === 2) {
    const b = 3 + rng.int(9);
    answer = 4 + rng.int(12);
    prompt = `${b * answer} ÷ ${b}`;
  } else {
    const a = 24 + rng.int(70);
    const b = 17 + rng.int(70);
    answer = a + b;
    prompt = `${a} + ${b}`;
  }
  const options = uniqueOptions(answer, rng);
  return {
    id: `m${index}-${prompt}`,
    prompt,
    options,
    answer: options.indexOf(String(answer)),
  };
}

export function generateMathSprint(
  rng: { int(n: number): number; shuffle<T>(items: T[]): T[] },
  count = 3,
): MathQuestion[] {
  const questions: MathQuestion[] = [];
  const seen = new Set<string>();
  let guard = 0;
  while (questions.length < count && guard < 40) {
    guard += 1;
    const question = generateMathQuestion(rng, questions.length + 1);
    if (seen.has(question.prompt)) continue;
    seen.add(question.prompt);
    questions.push(question);
  }
  return questions;
}

export function applyEdgeToMath(
  question: MathQuestion,
  rng: { shuffle<T>(items: T[]): T[] },
): { prompt: string; options: string[]; answer: number } {
  const wrong = question.options
    .map((text, index) => ({ text, index }))
    .filter((o) => o.index !== question.answer);
  const removed = rng.shuffle(wrong)[0];
  const kept = question.options
    .map((text, index) => ({ text, index }))
    .filter((o) => o.index !== removed?.index);
  return {
    prompt: question.prompt,
    options: kept.map((o) => o.text),
    answer: kept.findIndex((o) => o.index === question.answer),
  };
}
