import type { AgeBracket, TriviaTag } from '../../../shared/types.ts';

export interface TriviaQuestion {
  id: string;
  prompt: string;
  options: [string, string, string, string];
  answer: number;
  tags: TriviaTag[];
}

export const TRIVIA_BANK: TriviaQuestion[] = [
  { id: 'q01', prompt: 'What is the capital of France?', options: ['Paris', 'Lyon', 'Marseille', 'Nice'], answer: 0, tags: ['all'] },
  { id: 'q02', prompt: 'How many continents are there?', options: ['5', '6', '7', '8'], answer: 2, tags: ['all'] },
  { id: 'q03', prompt: 'Which planet is known as the Red Planet?', options: ['Venus', 'Mars', 'Jupiter', 'Mercury'], answer: 1, tags: ['all'] },
  { id: 'q04', prompt: 'What is H2O more commonly known as?', options: ['Salt', 'Oxygen', 'Water', 'Hydrogen'], answer: 2, tags: ['all'] },
  { id: 'q05', prompt: 'How many sides does a hexagon have?', options: ['5', '6', '7', '8'], answer: 1, tags: ['all'] },
  { id: 'q06', prompt: 'Which ocean is the largest?', options: ['Atlantic', 'Indian', 'Arctic', 'Pacific'], answer: 3, tags: ['all'] },
  { id: 'q07', prompt: 'What is the largest mammal?', options: ['Elephant', 'Blue whale', 'Giraffe', 'Hippo'], answer: 1, tags: ['all'] },
  { id: 'q08', prompt: 'Which gas do plants absorb from the air?', options: ['Oxygen', 'Nitrogen', 'Carbon dioxide', 'Helium'], answer: 2, tags: ['all'] },
  { id: 'q09', prompt: 'How many players start on a soccer pitch per team?', options: ['9', '10', '11', '12'], answer: 2, tags: ['all'] },
  { id: 'q10', prompt: 'Which country is home to the kangaroo?', options: ['Austria', 'Australia', 'Argentina', 'Algeria'], answer: 1, tags: ['all'] },
  { id: 'q11', prompt: 'What is the boiling point of water in Celsius?', options: ['90', '100', '110', '120'], answer: 1, tags: ['all'] },
  { id: 'q12', prompt: 'Which instrument has 88 keys?', options: ['Guitar', 'Violin', 'Piano', 'Harp'], answer: 2, tags: ['all'] },
  { id: 'q13', prompt: 'What is the tallest mountain on Earth?', options: ['K2', 'Everest', 'Kilimanjaro', 'Denali'], answer: 1, tags: ['all'] },
  { id: 'q14', prompt: 'How many legs does a spider have?', options: ['6', '8', '10', '12'], answer: 1, tags: ['all'] },
  { id: 'q15', prompt: 'What is the chemical symbol for gold?', options: ['Ag', 'Au', 'Gd', 'Go'], answer: 1, tags: ['all'] },
  { id: 'q16', prompt: 'Which planet is closest to the Sun?', options: ['Venus', 'Earth', 'Mercury', 'Mars'], answer: 2, tags: ['all'] },
  { id: 'q17', prompt: 'What is the largest organ in the human body?', options: ['Liver', 'Brain', 'Skin', 'Heart'], answer: 2, tags: ['all'] },
  { id: 'q18', prompt: 'What is the fastest land animal?', options: ['Lion', 'Cheetah', 'Horse', 'Antelope'], answer: 1, tags: ['all'] },
  { id: 'q19', prompt: 'What is the currency of Japan?', options: ['Won', 'Yuan', 'Yen', 'Ringgit'], answer: 2, tags: ['all'] },
  { id: 'q20', prompt: 'Which shape has three sides?', options: ['Square', 'Triangle', 'Pentagon', 'Circle'], answer: 1, tags: ['all'] },
  { id: 'q21', prompt: 'How many colors are in a rainbow?', options: ['5', '6', '7', '8'], answer: 2, tags: ['all'] },
  { id: 'q22', prompt: 'What is the square root of 81?', options: ['7', '8', '9', '10'], answer: 2, tags: ['all'] },
  { id: 'q23', prompt: 'How many chambers does the human heart have?', options: ['2', '3', '4', '5'], answer: 2, tags: ['all'] },
  { id: 'q24', prompt: 'Which country is shaped like a boot?', options: ['Spain', 'Italy', 'Greece', 'Portugal'], answer: 1, tags: ['all'] },
  { id: 'q25', prompt: 'What is the main ingredient in guacamole?', options: ['Tomato', 'Avocado', 'Pepper', 'Onion'], answer: 1, tags: ['all'] },
  { id: 'q26', prompt: 'What is the capital of Japan?', options: ['Osaka', 'Kyoto', 'Tokyo', 'Nagoya'], answer: 2, tags: ['all'] },
  { id: 'q27', prompt: 'Which sport uses a shuttlecock?', options: ['Tennis', 'Badminton', 'Squash', 'Cricket'], answer: 1, tags: ['all'] },
  { id: 'q28', prompt: 'What is the closest star to Earth?', options: ['Polaris', 'Sirius', 'The Sun', 'Alpha Centauri'], answer: 2, tags: ['all'] },
  { id: 'q29', prompt: 'Which organ pumps blood through the body?', options: ['Lungs', 'Liver', 'Heart', 'Kidney'], answer: 2, tags: ['all'] },
  { id: 'q30', prompt: 'What is 12 multiplied by 12?', options: ['124', '132', '144', '156'], answer: 2, tags: ['all'] },
  { id: 'q31', prompt: 'Which gas do humans need to breathe?', options: ['Carbon dioxide', 'Oxygen', 'Nitrogen', 'Hydrogen'], answer: 1, tags: ['all'] },
  { id: 'q32', prompt: 'What is the capital of Canada?', options: ['Toronto', 'Vancouver', 'Ottawa', 'Montreal'], answer: 2, tags: ['all'] },
  { id: 'q33', prompt: 'What is the largest country by area?', options: ['Canada', 'China', 'USA', 'Russia'], answer: 3, tags: ['all'] },
  { id: 'q34', prompt: 'Which fruit is often linked with keeping the doctor away?', options: ['Banana', 'Apple', 'Orange', 'Grape'], answer: 1, tags: ['all'] },
  { id: 'q35', prompt: 'How many players are on a basketball court per team?', options: ['4', '5', '6', '7'], answer: 1, tags: ['all'] },
  { id: 'q36', prompt: 'What does USB stand for?', options: ['Universal Serial Bus', 'United System Board', 'Ultra Speed Bit', 'User Signal Base'], answer: 0, tags: ['all'] },
  { id: 'q37', prompt: 'Which company makes the iPhone?', options: ['Samsung', 'Google', 'Apple', 'Sony'], answer: 2, tags: ['all'] },
  { id: 'q38', prompt: 'What do you call frozen water?', options: ['Steam', 'Ice', 'Fog', 'Hail only'], answer: 1, tags: ['all'] },
  { id: 'q39', prompt: 'Which planet is famous for its rings?', options: ['Mars', 'Saturn', 'Venus', 'Mercury'], answer: 1, tags: ['all'] },
  { id: 'q40', prompt: 'How many hours are in a day?', options: ['12', '24', '36', '48'], answer: 1, tags: ['all'] },

  { id: 'q41', prompt: 'Which app is best known for short vertical videos?', options: ['LinkedIn', 'TikTok', 'Excel', 'Zoom'], answer: 1, tags: ['under18', '19-35'] },
  { id: 'q42', prompt: 'What does Wi-Fi let your phone do?', options: ['Print photos', 'Connect wirelessly', 'Charge faster', 'Take pictures'], answer: 1, tags: ['under18'] },
  { id: 'q43', prompt: 'Which movie features a young lion named Simba?', options: ['Frozen', 'The Lion King', 'Cars', 'Shrek'], answer: 1, tags: ['under18', 'all'] },
  { id: 'q44', prompt: 'What is the name of Mario’s brother?', options: ['Luigi', 'Wario', 'Toad', 'Yoshi'], answer: 0, tags: ['under18', '19-35'] },
  { id: 'q45', prompt: 'Which planet do we live on?', options: ['Mars', 'Earth', 'Venus', 'Jupiter'], answer: 1, tags: ['under18'] },
  { id: 'q46', prompt: 'What is the largest animal on Earth?', options: ['Elephant', 'Blue whale', 'Giraffe', 'Shark'], answer: 1, tags: ['under18'] },
  { id: 'q47', prompt: 'Which sport uses a hoop and a ball?', options: ['Tennis', 'Basketball', 'Golf', 'Hockey'], answer: 1, tags: ['under18'] },
  { id: 'q48', prompt: 'What do bees make?', options: ['Milk', 'Honey', 'Silk', 'Butter'], answer: 1, tags: ['under18'] },

  { id: 'q49', prompt: 'Which streaming service is known for the show Stranger Things?', options: ['Netflix', 'Spotify', 'Dropbox', 'Slack'], answer: 0, tags: ['19-35'] },
  { id: 'q50', prompt: 'What does GPS help you do?', options: ['Cook faster', 'Find locations', 'Charge a phone', 'Edit photos'], answer: 1, tags: ['19-35', 'all'] },
  { id: 'q51', prompt: 'Which social app is known for disappearing photos?', options: ['Snapchat', 'Wikipedia', 'Excel', 'Maps'], answer: 0, tags: ['19-35'] },
  { id: 'q52', prompt: 'What is the name of the coffee shop chain with a green siren logo?', options: ['Costa', 'Starbucks', 'Dunkin', 'Pret'], answer: 1, tags: ['19-35', '36-60'] },
  { id: 'q53', prompt: 'Which band released the album Abbey Road?', options: ['Queen', 'The Beatles', 'Nirvana', 'ABBA'], answer: 1, tags: ['19-35', '36-60', '61+'] },
  { id: 'q54', prompt: 'What year did the first iPhone launch?', options: ['2005', '2007', '2010', '2012'], answer: 1, tags: ['19-35', '36-60'] },
  { id: 'q55', prompt: 'Which country hosted the 2016 Summer Olympics?', options: ['China', 'UK', 'Brazil', 'Japan'], answer: 2, tags: ['19-35', '36-60'] },
  { id: 'q56', prompt: 'What does PDF stand for?', options: ['Portable Document Format', 'Public Data File', 'Printable Draft Form', 'Personal Data Folder'], answer: 0, tags: ['19-35'] },

  { id: 'q57', prompt: 'Which film features the line “I’ll be back”?', options: ['Rocky', 'The Terminator', 'Jaws', 'Alien'], answer: 1, tags: ['36-60', '61+'] },
  { id: 'q58', prompt: 'What was the first widely used home video format?', options: ['Blu-ray', 'VHS', 'DVD', 'LaserDisc'], answer: 1, tags: ['36-60', '61+'] },
  { id: 'q59', prompt: 'Which car company makes the Golf?', options: ['Ford', 'Volkswagen', 'Toyota', 'Honda'], answer: 1, tags: ['36-60'] },
  { id: 'q60', prompt: 'What is the capital of Australia?', options: ['Sydney', 'Melbourne', 'Canberra', 'Perth'], answer: 2, tags: ['36-60', 'all'] },
  { id: 'q61', prompt: 'Which ocean lies between Africa and Australia?', options: ['Atlantic', 'Indian', 'Pacific', 'Arctic'], answer: 1, tags: ['36-60'] },
  { id: 'q62', prompt: 'Who painted the Mona Lisa?', options: ['Van Gogh', 'Da Vinci', 'Picasso', 'Monet'], answer: 1, tags: ['36-60', '61+', 'all'] },
  { id: 'q63', prompt: 'Which sport is played at Wimbledon?', options: ['Golf', 'Tennis', 'Cricket', 'Rugby'], answer: 1, tags: ['36-60', '61+'] },
  { id: 'q64', prompt: 'What does a thermometer measure?', options: ['Weight', 'Temperature', 'Speed', 'Sound'], answer: 1, tags: ['36-60'] },

  { id: 'q65', prompt: 'Which singer was known as the King of Rock and Roll?', options: ['Elvis Presley', 'Frank Sinatra', 'Johnny Cash', 'Chuck Berry'], answer: 0, tags: ['61+'] },
  { id: 'q66', prompt: 'What was the first name of the British queen who reigned from 1952?', options: ['Mary', 'Elizabeth', 'Victoria', 'Anne'], answer: 1, tags: ['61+', '36-60'] },
  { id: 'q67', prompt: 'Which country gifted the Statue of Liberty to the USA?', options: ['Spain', 'France', 'Italy', 'England'], answer: 1, tags: ['61+', 'all'] },
  { id: 'q68', prompt: 'What is the longest river in the world often listed as?', options: ['Amazon', 'Nile', 'Yangtze', 'Mississippi'], answer: 1, tags: ['61+', 'all'] },
  { id: 'q69', prompt: 'Which instrument is used to look at stars?', options: ['Microscope', 'Telescope', 'Periscope', 'Kaleidoscope'], answer: 1, tags: ['61+'] },
  { id: 'q70', prompt: 'How many players are on a cricket team?', options: ['9', '10', '11', '12'], answer: 2, tags: ['61+', '36-60'] },
  { id: 'q71', prompt: 'What is the capital of Italy?', options: ['Milan', 'Venice', 'Rome', 'Naples'], answer: 2, tags: ['61+', 'all'] },
  { id: 'q72', prompt: 'Which month has 28 days in a common year?', options: ['January', 'February', 'March', 'April'], answer: 1, tags: ['61+'] },
];

export function questionsForMatch(brackets: AgeBracket[], solo: boolean): TriviaQuestion[] {
  if (solo) {
    const bracket = brackets[0];
    return TRIVIA_BANK.filter((q) => q.tags.includes('all') || (bracket && q.tags.includes(bracket)));
  }
  const unique = [...new Set(brackets)];
  if (unique.length === 1) {
    const bracket = unique[0]!;
    return TRIVIA_BANK.filter((q) => q.tags.includes('all') || q.tags.includes(bracket));
  }
  return TRIVIA_BANK.filter((q) => q.tags.includes('all'));
}

export function pickTrivia(
  rng: { int(n: number): number },
  usedIds: Set<string>,
  brackets: AgeBracket[] = [],
  solo = false,
): TriviaQuestion {
  const eligible = questionsForMatch(brackets, solo);
  const unused = eligible.filter((q) => !usedIds.has(q.id));
  const pool = unused.length > 0 ? unused : eligible.length > 0 ? eligible : TRIVIA_BANK;
  return pool[rng.int(pool.length)]!;
}

export function applyEdgeToTrivia(question: TriviaQuestion, rng: { shuffle<T>(items: T[]): T[] }): {
  prompt: string;
  options: string[];
  answer: number;
} {
  const wrong = question.options
    .map((text, index) => ({ text, index }))
    .filter((o) => o.index !== question.answer);
  const removed = rng.shuffle(wrong).slice(0, 2);
  const removedIdx = new Set(removed.map((o) => o.index));
  const kept = question.options
    .map((text, index) => ({ text, index }))
    .filter((o) => !removedIdx.has(o.index));
  return {
    prompt: question.prompt,
    options: kept.map((o) => o.text),
    answer: kept.findIndex((o) => o.index === question.answer),
  };
}

export const AGE_BRACKET_IDS: AgeBracket[] = ['under18', '19-35', '36-60', '61+'];

export function isAgeBracket(value: unknown): value is AgeBracket {
  return AGE_BRACKET_IDS.includes(value as AgeBracket);
}
