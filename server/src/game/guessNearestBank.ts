export interface GuessNearestQuestion {
  id: string;
  prompt: string;
  answer: number;
  unit: string;
  tolerance: number;
  integer: boolean;
}

function friendlyTolerance(answer: number, unit: string, integer: boolean): number {
  if (unit === 'year') return 12;
  if (integer && Math.abs(answer) <= 12) return Math.max(1, Math.round(Math.abs(answer) * 0.25) || 1);
  if (integer && Math.abs(answer) <= 40) return Math.max(2, Math.round(Math.abs(answer) * 0.2));
  const raw = Math.abs(answer) * 0.15;
  if (raw >= 100) return Math.round(raw / 10) * 10;
  if (raw >= 10) return Math.round(raw);
  if (raw >= 1) return Math.max(integer ? 1 : 0.1, Math.round(raw * 10) / 10);
  return Math.max(integer ? 1 : 0.1, Math.round(raw * 100) / 100);
}

function q(
  id: string,
  prompt: string,
  answer: number,
  unit: string,
  opts: { integer?: boolean; tolerance?: number } = {},
): GuessNearestQuestion {
  const integer = opts.integer ?? Number.isInteger(answer);
  return {
    id,
    prompt,
    answer,
    unit,
    integer,
    tolerance: opts.tolerance ?? friendlyTolerance(answer, unit, integer),
  };
}

/** Curated, fact-checked estimation questions. Keep prompts unambiguous and answers exact. */
export const GUESS_NEAREST_BANK: GuessNearestQuestion[] = [
  q('gn01', 'How many keys are on a standard piano?', 88, 'keys'),
  q('gn02', 'How many bones are in the adult human body?', 206, 'bones'),
  q('gn03', 'In what year was the first iPhone released?', 2007, 'year'),
  q('gn04', 'How tall is the Eiffel Tower, including its antennas?', 330, 'm'),
  q('gn05', 'How many teeth does a typical adult human have, including wisdom teeth?', 32, 'teeth'),
  q('gn06', 'How many chromosomes are in a typical human body cell?', 46, 'chromosomes'),
  q('gn07', 'How many chambers does the human heart have?', 4, 'chambers'),
  q('gn08', 'How many continents are there on Earth?', 7, 'continents'),
  q('gn09', 'How many states are in the United States?', 50, 'states'),
  q('gn10', 'How many squares are on a standard chessboard?', 64, 'squares'),
  q('gn11', 'How many cards are in a standard deck, not counting jokers?', 52, 'cards'),
  q('gn12', 'How many strings does a standard guitar have?', 6, 'strings'),
  q('gn13', 'How many strings does a violin have?', 4, 'strings'),
  q('gn14', 'How many holes are on a standard golf course?', 18, 'holes'),
  q('gn15', 'How many players does each football (soccer) team have on the pitch at kick-off?', 11, 'players'),
  q('gn16', 'How many players does each basketball team have on the court at tip-off?', 5, 'players'),
  q('gn17', 'How many rings are on the Olympic flag?', 5, 'rings'),
  q('gn18', 'How many sides does a standard US stop sign have?', 8, 'sides'),
  q('gn19', 'How many minutes are in a day?', 1440, 'minutes'),
  q('gn20', 'How many hours are in a week?', 168, 'hours'),
  q('gn21', 'How many seconds are in an hour?', 3600, 'seconds'),
  q('gn22', 'How many degrees are in a full circle?', 360, 'degrees'),
  q('gn23', 'How many millimetres are in a metre?', 1000, 'mm'),
  q('gn24', 'How many planets are in the Solar System?', 8, 'planets'),
  q('gn25', 'How many moons does Mars have?', 2, 'moons'),
  q('gn26', 'How many faces does a standard six-sided die have?', 6, 'faces'),
  q('gn27', 'How many legs does a spider have?', 8, 'legs'),
  q('gn28', 'How many legs does an insect have?', 6, 'legs'),
  q('gn29', 'How many colours are in a traditional rainbow?', 7, 'colours'),
  q('gn30', 'How many Wonders were in the ancient list of the Seven Wonders of the World?', 7, 'wonders'),
  q('gn31', 'How many novels are in the original Harry Potter series?', 7, 'books'),
  q('gn32', 'How many standard time zones is the world divided into?', 24, 'zones'),
  q('gn33', 'In what year did Apollo 11 land on the Moon?', 1969, 'year'),
  q('gn34', 'In what year did the Berlin Wall fall?', 1989, 'year'),
  q('gn35', 'In what year did the Titanic sink?', 1912, 'year'),
  q('gn36', 'In what year were the first modern Olympic Games held?', 1896, 'year'),
  q('gn37', 'In what year was the first FIFA World Cup held?', 1930, 'year'),
  q('gn38', 'In what year did the Second World War end?', 1945, 'year'),
  q('gn39', 'In what year was YouTube founded?', 2005, 'year'),
  q('gn40', 'What is the architectural height of the Burj Khalifa?', 828, 'm'),
  q('gn41', 'How tall is the Empire State Building to its roof?', 381, 'm'),
  q('gn42', 'How tall is the CN Tower in Toronto, from base to the top of the antenna?', 553.33, 'm', { integer: false }),
  q('gn43', 'How tall is the Statue of Liberty from the ground to the tip of the torch?', 93, 'm'),
  q('gn44', 'How tall is a Golden Gate Bridge tower above the water?', 227, 'm'),
  q('gn45', 'How long is the Channel Tunnel between its two terminals?', 50.5, 'km', { integer: false }),
  q('gn46', 'How long is a marathon?', 42.195, 'km', { integer: false }),
  q('gn47', 'How long is an Olympic swimming pool?', 50, 'm'),
  q('gn48', 'How high is a regulation basketball hoop?', 3.05, 'm', { integer: false }),
  q('gn49', 'What is the boiling point of water at sea level?', 100, '°C'),
  q('gn50', 'What is the freezing point of water at sea level?', 0, '°C', { tolerance: 8 }),
  q('gn51', 'What is the speed of sound in dry air at 20°C?', 343, 'm/s'),
  q('gn52', 'What is Mount Everest’s official height, rounded to the nearest metre?', 8849, 'm'),
];

export function pickGuessNearest(
  rng: { int(n: number): number },
  usedIds: Set<string>,
): GuessNearestQuestion {
  const unused = GUESS_NEAREST_BANK.filter((question) => !usedIds.has(question.id));
  const pool = unused.length > 0 ? unused : GUESS_NEAREST_BANK;
  return pool[rng.int(pool.length)]!;
}

export function guessNearestError(guess: number, answer: number): number {
  return Math.abs(guess - answer);
}

export function guessNearestSoloTolerance(question: GuessNearestQuestion, edgeActive: boolean): number {
  return edgeActive ? question.tolerance * 1.5 : question.tolerance;
}

export function guessNearestEffectiveError(guess: number, answer: number, edgeActive: boolean): number {
  const error = guessNearestError(guess, answer);
  return edgeActive ? error * 0.8 : error;
}

export function guessNearestHint(question: GuessNearestQuestion): { low: number; high: number } {
  const width = Math.max(question.tolerance * 4, Math.abs(question.answer) * 0.2, 4);
  const bias = question.id.charCodeAt(question.id.length - 1) % 2 === 0 ? 0.32 : 0.68;
  const low = question.answer - width * bias;
  return { low, high: low + width };
}

export function guessNearestPassed(guess: number, question: GuessNearestQuestion, edgeActive: boolean): boolean {
  return guessNearestError(guess, question.answer) <= guessNearestSoloTolerance(question, edgeActive);
}

export function botGuessNearest(
  rng: { next(): number },
  question: GuessNearestQuestion,
): number {
  const spread = Math.max(question.tolerance * 1.8, Math.abs(question.answer) * 0.14, question.integer ? 2 : 0.4);
  const wobble = (rng.next() + rng.next() - 1) * spread;
  let guess = question.answer + wobble;
  if (question.unit === 'year' || question.integer) guess = Math.round(guess);
  else guess = Math.round(guess * 1000) / 1000;
  if (question.answer !== 0 && Math.sign(guess) !== Math.sign(question.answer) && question.answer > 0) {
    guess = Math.abs(guess);
  }
  return guess;
}

export function formatGuessNearestValue(value: number, unit: string): string {
  const amount = Number.isInteger(value) ? String(value) : String(Number(value.toFixed(3)));
  return unit === 'year' ? amount : `${amount} ${unit}`;
}
