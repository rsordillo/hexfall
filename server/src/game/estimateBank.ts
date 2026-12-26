export interface EstimateQuestion {
  id: string;
  prompt: string;
  answer: number;
  unit: string;
  tolerance: number;
}

function friendlyTolerance(answer: number): number {
  const raw = Math.abs(answer) * 0.15;
  if (raw >= 100) return Math.round(raw / 10) * 10;
  if (raw >= 10) return Math.round(raw);
  if (raw >= 1) return Math.round(raw * 10) / 10;
  return Math.max(1, Math.round(raw * 10) / 10);
}

function q(id: string, prompt: string, answer: number, unit: string, tolerance = friendlyTolerance(answer)): EstimateQuestion {
  return { id, prompt, answer, unit, tolerance };
}

export const ESTIMATE_BANK: EstimateQuestion[] = [
  q('e01', 'How fast does a commercial jet like a Boeing 737 cruise?', 840, 'km/h', 120),
  q('e02', 'How long is the Channel Tunnel?', 50.5, 'km'),
  q('e03', 'How tall is Mount Everest?', 8849, 'm'),
  q('e04', 'What is the UK population?', 68, 'million'),
  q('e05', 'How far is Earth from the Moon?', 384, 'thousand km'),
  q('e06', 'What is the boiling point of water?', 212, '°F'),
  q('e07', 'How long is a marathon?', 42.2, 'km'),
  q('e08', 'How tall is the Eiffel Tower including antennas?', 330, 'm'),
  q('e09', 'What is the speed of sound in air at room temperature?', 343, 'm/s'),
  q('e10', 'How deep is the Mariana Trench at its deepest point?', 10994, 'm'),
  q('e11', 'How long is the Great Wall of China including branches?', 21196, 'km'),
  q('e12', 'What is the diameter of Earth?', 12742, 'km'),
  q('e13', 'How many bones are in the adult human body?', 206, 'bones'),
  q('e14', 'How tall is the Statue of Liberty from base to torch?', 93, 'm'),
  q('e15', 'What is the average distance from Earth to the Sun?', 150, 'million km'),
  q('e16', 'How long is the Amazon River?', 6400, 'km'),
  q('e17', 'How many time zones does Russia span?', 11, 'zones', 2),
  q('e18', 'What is the typical cruising altitude of a passenger jet?', 11000, 'm'),
  q('e19', 'How heavy is an adult African elephant?', 6000, 'kg'),
  q('e20', 'How long is the London Underground network?', 402, 'km'),
  q('e21', 'What is the height of Burj Khalifa?', 828, 'm'),
  q('e22', 'How many keys are on a standard piano?', 88, 'keys'),
  q('e23', 'What is the freezing point of water?', 32, '°F', 5),
  q('e24', 'How long does light take to travel from the Sun to Earth?', 8.3, 'minutes'),
  q('e25', 'How tall is Niagara Falls on the Horseshoe side?', 57, 'm'),
  q('e26', 'What is the population of Tokyo’s metro area?', 37, 'million'),
  q('e27', 'How long is the Mississippi River?', 3730, 'km'),
  q('e28', 'What is the wingspan of a Boeing 747?', 68, 'm'),
  q('e29', 'How many countries are in Africa?', 54, 'countries'),
  q('e30', 'What is the orbital period of the International Space Station?', 93, 'minutes'),
  q('e31', 'How deep is Lake Baikal?', 1642, 'm'),
  q('e32', 'What is the length of a FIFA football pitch maximum?', 120, 'm', 15),
  q('e33', 'How fast can a cheetah sprint?', 110, 'km/h'),
  q('e34', 'What is the height of the Golden Gate Bridge towers?', 227, 'm'),
  q('e35', 'How many litres of blood does an adult human have?', 5, 'litres', 1),
  q('e36', 'What is the area of the Sahara Desert?', 9.2, 'million km²'),
  q('e37', 'How fast does a Boeing 747 typically cruise?', 900, 'km/h', 120),
  q('e38', 'How tall is the Shard in London?', 310, 'm'),
  q('e39', 'How tall is the Empire State Building to the roof?', 381, 'm'),
  q('e40', 'What is the population of the United States?', 335, 'million'),
  q('e41', 'What is the population of India?', 1430, 'million'),
  q('e42', 'How many chambers does the human heart have?', 4, 'chambers', 1),
  q('e43', 'What is a typical adult resting heart rate?', 70, 'bpm'),
  q('e44', 'How long does Earth take to orbit the Sun?', 365, 'days'),
  q('e45', 'What is the diameter of the Moon?', 3475, 'km'),
  q('e46', 'What is the speed of light in vacuum?', 300, 'thousand km/s'),
  q('e47', 'How tall is Mount Kilimanjaro?', 5895, 'm'),
  q('e48', 'How long is the River Nile?', 6650, 'km'),
  q('e49', 'What is the area of Australia?', 7.7, 'million km²'),
  q('e50', 'How many minutes are in a day?', 1440, 'minutes'),
  q('e51', 'What is the wingspan of a Boeing 737?', 35, 'm'),
  q('e52', 'How deep is the Grand Canyon at its deepest?', 1800, 'm'),
  q('e53', 'How tall is the CN Tower in Toronto?', 553, 'm'),
  q('e54', 'What is the population of Canada?', 41, 'million'),
  q('e55', 'How long is a FIFA World Cup match including stoppage, typically?', 95, 'minutes'),
  q('e56', 'How many teeth does a typical adult human have?', 32, 'teeth'),
];

export function pickEstimate(
  rng: { int(n: number): number },
  usedIds: Set<string>,
): EstimateQuestion {
  const unused = ESTIMATE_BANK.filter((q) => !usedIds.has(q.id));
  const pool = unused.length > 0 ? unused : ESTIMATE_BANK;
  return pool[rng.int(pool.length)]!;
}

export function estimateError(guess: number, answer: number): number {
  return Math.abs(guess - answer);
}

export function estimateSoloTolerance(question: EstimateQuestion, edgeActive: boolean): number {
  return edgeActive ? question.tolerance * 1.5 : question.tolerance;
}

export function estimateEffectiveError(guess: number, answer: number, edgeActive: boolean): number {
  const error = estimateError(guess, answer);
  return edgeActive ? error * 0.8 : error;
}

export function estimateHint(question: EstimateQuestion): { low: number; high: number } {
  const span = Math.max(question.tolerance * 2, Math.abs(question.answer) * 0.08, 1);
  return { low: question.answer - span, high: question.answer + span };
}

export function estimateToleranceRatio(question: EstimateQuestion): number {
  return question.tolerance / Math.max(Math.abs(question.answer), 1);
}
