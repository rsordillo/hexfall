export interface EstimateQuestion {
  id: string;
  prompt: string;
  answer: number;
  unit: string;
  tolerance: number;
}

export const ESTIMATE_BANK: EstimateQuestion[] = [
  { id: 'e01', prompt: 'How fast does a commercial jet like a Boeing 737 cruise?', answer: 840, unit: 'km/h', tolerance: 50 },
  { id: 'e02', prompt: 'How long is the Channel Tunnel?', answer: 50.5, unit: 'km', tolerance: 4 },
  { id: 'e03', prompt: 'How tall is Mount Everest?', answer: 8849, unit: 'm', tolerance: 30 },
  { id: 'e04', prompt: 'What is the UK population?', answer: 68, unit: 'million', tolerance: 3 },
  { id: 'e05', prompt: 'How far is Earth from the Moon?', answer: 384, unit: 'thousand km', tolerance: 12 },
  { id: 'e06', prompt: 'What is the boiling point of water?', answer: 212, unit: '°F', tolerance: 3 },
  { id: 'e07', prompt: 'How long is a marathon?', answer: 42.2, unit: 'km', tolerance: 0.8 },
  { id: 'e08', prompt: 'How tall is the Eiffel Tower including antennas?', answer: 330, unit: 'm', tolerance: 15 },
  { id: 'e09', prompt: 'What is the speed of sound in air at room temperature?', answer: 343, unit: 'm/s', tolerance: 20 },
  { id: 'e10', prompt: 'How deep is the Mariana Trench at its deepest point?', answer: 10994, unit: 'm', tolerance: 200 },
  { id: 'e11', prompt: 'How long is the Great Wall of China including branches?', answer: 21196, unit: 'km', tolerance: 1500 },
  { id: 'e12', prompt: 'What is the diameter of Earth?', answer: 12742, unit: 'km', tolerance: 200 },
  { id: 'e13', prompt: 'How many bones are in the adult human body?', answer: 206, unit: 'bones', tolerance: 4 },
  { id: 'e14', prompt: 'How tall is the Statue of Liberty from base to torch?', answer: 93, unit: 'm', tolerance: 6 },
  { id: 'e15', prompt: 'What is the average distance from Earth to the Sun?', answer: 150, unit: 'million km', tolerance: 8 },
  { id: 'e16', prompt: 'How long is the Amazon River?', answer: 6400, unit: 'km', tolerance: 400 },
  { id: 'e17', prompt: 'How many time zones does Russia span?', answer: 11, unit: 'zones', tolerance: 1 },
  { id: 'e18', prompt: 'What is the typical cruising altitude of a passenger jet?', answer: 11000, unit: 'm', tolerance: 800 },
  { id: 'e19', prompt: 'How heavy is an adult African elephant?', answer: 6000, unit: 'kg', tolerance: 800 },
  { id: 'e20', prompt: 'How long is the London Underground network?', answer: 402, unit: 'km', tolerance: 25 },
  { id: 'e21', prompt: 'What is the height of Burj Khalifa?', answer: 828, unit: 'm', tolerance: 20 },
  { id: 'e22', prompt: 'How many keys are on a standard piano?', answer: 88, unit: 'keys', tolerance: 0 },
  { id: 'e23', prompt: 'What is the freezing point of water?', answer: 32, unit: '°F', tolerance: 1 },
  { id: 'e24', prompt: 'How long does light take to travel from the Sun to Earth?', answer: 8.3, unit: 'minutes', tolerance: 0.6 },
  { id: 'e25', prompt: 'How tall is Niagara Falls on the Horseshoe side?', answer: 57, unit: 'm', tolerance: 6 },
  { id: 'e26', prompt: 'What is the population of Tokyo’s metro area?', answer: 37, unit: 'million', tolerance: 3 },
  { id: 'e27', prompt: 'How long is the Mississippi River?', answer: 3730, unit: 'km', tolerance: 200 },
  { id: 'e28', prompt: 'What is the wingspan of a Boeing 747?', answer: 68, unit: 'm', tolerance: 4 },
  { id: 'e29', prompt: 'How many countries are in Africa?', answer: 54, unit: 'countries', tolerance: 1 },
  { id: 'e30', prompt: 'What is the orbital period of the International Space Station?', answer: 93, unit: 'minutes', tolerance: 4 },
  { id: 'e31', prompt: 'How deep is Lake Baikal?', answer: 1642, unit: 'm', tolerance: 80 },
  { id: 'e32', prompt: 'What is the length of a FIFA football pitch maximum?', answer: 120, unit: 'm', tolerance: 5 },
  { id: 'e33', prompt: 'How fast can a cheetah sprint?', answer: 110, unit: 'km/h', tolerance: 12 },
  { id: 'e34', prompt: 'What is the height of the Golden Gate Bridge towers?', answer: 227, unit: 'm', tolerance: 12 },
  { id: 'e35', prompt: 'How many litres of blood does an adult human have?', answer: 5, unit: 'litres', tolerance: 0.8 },
  { id: 'e36', prompt: 'What is the area of the Sahara Desert?', answer: 9.2, unit: 'million km²', tolerance: 0.8 },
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
