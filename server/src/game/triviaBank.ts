import type { AgeBracket, TriviaTag } from '../../../shared/types.ts';

export interface TriviaQuestion {
  id: string;
  prompt: string;
  options: [string, string, string, string];
  answer: number;
  tags: TriviaTag[];
}

export const TRIVIA_BANK: TriviaQuestion[] = [
  { id: 'q01', prompt: 'Which planet has the most moons in the Solar System?', options: ['Jupiter', 'Saturn', 'Uranus', 'Neptune'], answer: 1, tags: ['all'] },
  { id: 'q02', prompt: 'What is the capital of Canada?', options: ['Toronto', 'Vancouver', 'Ottawa', 'Montreal'], answer: 2, tags: ['all'] },
  { id: 'q03', prompt: 'Which ocean lies between Africa and Australia?', options: ['Atlantic', 'Indian', 'Pacific', 'Arctic'], answer: 1, tags: ['all'] },
  { id: 'q04', prompt: 'What is the chemical symbol for potassium?', options: ['P', 'Pt', 'K', 'Po'], answer: 2, tags: ['all'] },
  { id: 'q05', prompt: 'Which country has the most time zones?', options: ['Russia', 'USA', 'China', 'France'], answer: 3, tags: ['all'] },
  { id: 'q06', prompt: 'Who wrote Pride and Prejudice?', options: ['Charlotte Brontë', 'Jane Austen', 'Mary Shelley', 'George Eliot'], answer: 1, tags: ['all'] },
  { id: 'q07', prompt: 'What is the hardest natural substance?', options: ['Quartz', 'Diamond', 'Titanium', 'Granite'], answer: 1, tags: ['all'] },
  { id: 'q08', prompt: 'Which organ produces insulin?', options: ['Liver', 'Kidney', 'Pancreas', 'Spleen'], answer: 2, tags: ['all'] },
  { id: 'q09', prompt: 'In which city is the Colosseum?', options: ['Athens', 'Rome', 'Istanbul', 'Naples'], answer: 1, tags: ['all'] },
  { id: 'q10', prompt: 'What is the smallest prime number?', options: ['0', '1', '2', '3'], answer: 2, tags: ['all'] },
  { id: 'q11', prompt: 'Which metal is liquid at room temperature?', options: ['Lead', 'Mercury', 'Tin', 'Zinc'], answer: 1, tags: ['all'] },
  { id: 'q12', prompt: 'The Great Barrier Reef is off the coast of which country?', options: ['Indonesia', 'Australia', 'Fiji', 'Philippines'], answer: 1, tags: ['all'] },
  { id: 'q13', prompt: 'How many players are on a rugby union team?', options: ['11', '13', '15', '17'], answer: 2, tags: ['all'] },
  { id: 'q14', prompt: 'Which vitamin does the body make from sunlight?', options: ['Vitamin A', 'Vitamin C', 'Vitamin D', 'Vitamin K'], answer: 2, tags: ['all'] },
  { id: 'q15', prompt: 'What is the capital of Australia?', options: ['Sydney', 'Melbourne', 'Canberra', 'Perth'], answer: 2, tags: ['all'] },
  { id: 'q16', prompt: 'Which blood type is the universal donor?', options: ['A+', 'O-', 'AB+', 'B-'], answer: 1, tags: ['all'] },
  { id: 'q17', prompt: 'Who painted the ceiling of the Sistine Chapel?', options: ['Raphael', 'Michelangelo', 'Donatello', 'Botticelli'], answer: 1, tags: ['all'] },
  { id: 'q18', prompt: 'Which strait separates Europe and Africa at the Mediterranean?', options: ['Bosphorus', 'Gibraltar', 'Hormuz', 'Malacca'], answer: 1, tags: ['all'] },
  { id: 'q19', prompt: 'What does HTTP stand for?', options: ['HyperText Transfer Protocol', 'High Transfer Text Process', 'Home Tool Transfer Path', 'Host Terminal Tracking Protocol'], answer: 0, tags: ['all'] },
  { id: 'q20', prompt: 'Which country gifted the Statue of Liberty to the USA?', options: ['Spain', 'France', 'Italy', 'England'], answer: 1, tags: ['all'] },
  { id: 'q21', prompt: 'What is the largest desert in the world?', options: ['Sahara', 'Gobi', 'Antarctic', 'Arabian'], answer: 2, tags: ['all'] },
  { id: 'q22', prompt: 'Which instrument measures atmospheric pressure?', options: ['Thermometer', 'Barometer', 'Hygrometer', 'Anemometer'], answer: 1, tags: ['all'] },
  { id: 'q23', prompt: 'Sushi rice is traditionally seasoned with what?', options: ['Soy sauce', 'Rice vinegar', 'Mirin only', 'Sesame oil'], answer: 1, tags: ['all'] },
  { id: 'q24', prompt: 'Which planet rotates on its side?', options: ['Venus', 'Mars', 'Uranus', 'Neptune'], answer: 2, tags: ['all'] },
  { id: 'q25', prompt: 'What is the currency of Switzerland?', options: ['Euro', 'Franc', 'Krone', 'Mark'], answer: 1, tags: ['all'] },
  { id: 'q26', prompt: 'Who developed the theory of general relativity?', options: ['Newton', 'Einstein', 'Bohr', 'Hawking'], answer: 1, tags: ['all'] },
  { id: 'q27', prompt: 'Which city hosted the 2012 Summer Olympics?', options: ['Beijing', 'London', 'Rio', 'Athens'], answer: 1, tags: ['all'] },
  { id: 'q28', prompt: 'What is the longest bone in the human body?', options: ['Tibia', 'Femur', 'Humerus', 'Fibula'], answer: 1, tags: ['all'] },
  { id: 'q29', prompt: 'Which language has the most native speakers?', options: ['English', 'Hindi', 'Spanish', 'Mandarin Chinese'], answer: 3, tags: ['all'] },
  { id: 'q30', prompt: 'The Andes mountains run mainly through which continent?', options: ['Africa', 'Asia', 'South America', 'Europe'], answer: 2, tags: ['all'] },
  { id: 'q31', prompt: 'What is the main gas in Earth’s atmosphere?', options: ['Oxygen', 'Carbon dioxide', 'Nitrogen', 'Argon'], answer: 2, tags: ['all'] },
  { id: 'q32', prompt: 'Which chess piece can only move diagonally?', options: ['Rook', 'Bishop', 'Knight', 'Queen'], answer: 1, tags: ['all'] },
  { id: 'q33', prompt: 'Mount Kilimanjaro is in which country?', options: ['Kenya', 'Tanzania', 'Uganda', 'Ethiopia'], answer: 1, tags: ['all'] },
  { id: 'q34', prompt: 'What year did the Titanic sink?', options: ['1905', '1912', '1918', '1923'], answer: 1, tags: ['all'] },
  { id: 'q35', prompt: 'Which sauce is traditionally served with Peking duck?', options: ['Hoisin', 'Teriyaki', 'Sweet chilli', 'Oyster'], answer: 0, tags: ['all'] },
  { id: 'q36', prompt: 'Who painted The Starry Night?', options: ['Monet', 'Van Gogh', 'Cézanne', 'Gauguin'], answer: 1, tags: ['all'] },
  { id: 'q37', prompt: 'Which country has the city of Marrakech?', options: ['Egypt', 'Morocco', 'Tunisia', 'Algeria'], answer: 1, tags: ['all'] },
  { id: 'q38', prompt: 'What is the SI unit of electrical resistance?', options: ['Volt', 'Watt', 'Ohm', 'Ampere'], answer: 2, tags: ['all'] },
  { id: 'q39', prompt: 'Which sea is the saltiest large water body often named?', options: ['Red Sea', 'Dead Sea', 'Black Sea', 'Caspian Sea'], answer: 1, tags: ['all'] },
  { id: 'q40', prompt: 'How many hearts does an octopus have?', options: ['1', '2', '3', '4'], answer: 2, tags: ['all'] },

  { id: 'q41', prompt: 'Which planet is known for the Great Red Spot?', options: ['Mars', 'Jupiter', 'Saturn', 'Neptune'], answer: 1, tags: ['under18', 'all'] },
  { id: 'q42', prompt: 'What is the largest organ in the human body?', options: ['Liver', 'Brain', 'Skin', 'Heart'], answer: 2, tags: ['under18'] },
  { id: 'q43', prompt: 'Which country is home to the kangaroo and the koala?', options: ['Austria', 'Australia', 'Argentina', 'Algeria'], answer: 1, tags: ['under18'] },
  { id: 'q44', prompt: 'In football, how many players start on the pitch per team?', options: ['9', '10', '11', '12'], answer: 2, tags: ['under18', 'all'] },
  { id: 'q45', prompt: 'Which element do plants absorb that humans breathe out?', options: ['Oxygen', 'Nitrogen', 'Carbon dioxide', 'Helium'], answer: 2, tags: ['under18'] },
  { id: 'q46', prompt: 'What is the name of Mario’s brother?', options: ['Luigi', 'Wario', 'Toad', 'Yoshi'], answer: 0, tags: ['under18', '19-35'] },
  { id: 'q47', prompt: 'Which ocean is the largest?', options: ['Atlantic', 'Indian', 'Arctic', 'Pacific'], answer: 3, tags: ['under18', 'all'] },
  { id: 'q48', prompt: 'How many sides does a heptagon have?', options: ['6', '7', '8', '9'], answer: 1, tags: ['under18'] },
  { id: 'q49', prompt: 'Which app is best known for short vertical videos?', options: ['LinkedIn', 'TikTok', 'Excel', 'Zoom'], answer: 1, tags: ['under18', '19-35'] },
  { id: 'q50', prompt: 'What is the capital of Japan?', options: ['Osaka', 'Kyoto', 'Tokyo', 'Nagoya'], answer: 2, tags: ['under18', 'all'] },

  { id: 'q51', prompt: 'Which streaming service first released Stranger Things?', options: ['Netflix', 'Spotify', 'Dropbox', 'Slack'], answer: 0, tags: ['19-35'] },
  { id: 'q52', prompt: 'What year did the first iPhone launch?', options: ['2005', '2007', '2010', '2012'], answer: 1, tags: ['19-35', '36-60'] },
  { id: 'q53', prompt: 'Which country hosted the 2016 Summer Olympics?', options: ['China', 'UK', 'Brazil', 'Japan'], answer: 2, tags: ['19-35', '36-60'] },
  { id: 'q54', prompt: 'What does PDF stand for?', options: ['Portable Document Format', 'Public Data File', 'Printable Draft Form', 'Personal Data Folder'], answer: 0, tags: ['19-35'] },
  { id: 'q55', prompt: 'Which band released the album Abbey Road?', options: ['Queen', 'The Beatles', 'Nirvana', 'ABBA'], answer: 1, tags: ['19-35', '36-60', '61+'] },
  { id: 'q56', prompt: 'What is the name of the coffee chain with a green siren logo?', options: ['Costa', 'Starbucks', 'Dunkin', 'Pret'], answer: 1, tags: ['19-35', '36-60'] },
  { id: 'q57', prompt: 'Which social app popularised disappearing photos?', options: ['Snapchat', 'Wikipedia', 'Excel', 'Maps'], answer: 0, tags: ['19-35'] },
  { id: 'q58', prompt: 'What does GPU stand for in computing?', options: ['General Power Unit', 'Graphics Processing Unit', 'Global Protocol Utility', 'Graphical Pixel Upload'], answer: 1, tags: ['19-35', 'all'] },

  { id: 'q59', prompt: 'Which film features the line “I’ll be back”?', options: ['Rocky', 'The Terminator', 'Jaws', 'Alien'], answer: 1, tags: ['36-60', '61+'] },
  { id: 'q60', prompt: 'What was the first widely used home video format?', options: ['Blu-ray', 'VHS', 'DVD', 'LaserDisc'], answer: 1, tags: ['36-60', '61+'] },
  { id: 'q61', prompt: 'Which car company makes the Golf?', options: ['Ford', 'Volkswagen', 'Toyota', 'Honda'], answer: 1, tags: ['36-60'] },
  { id: 'q62', prompt: 'Who painted the Mona Lisa?', options: ['Van Gogh', 'Da Vinci', 'Picasso', 'Monet'], answer: 1, tags: ['36-60', '61+', 'all'] },
  { id: 'q63', prompt: 'Which sport is played at Wimbledon?', options: ['Golf', 'Tennis', 'Cricket', 'Rugby'], answer: 1, tags: ['36-60', '61+'] },
  { id: 'q64', prompt: 'The Channel Tunnel links the UK with which country?', options: ['Belgium', 'France', 'Netherlands', 'Ireland'], answer: 1, tags: ['36-60', 'all'] },
  { id: 'q65', prompt: 'Which war ended in 1945?', options: ['World War I', 'World War II', 'Korean War', 'Vietnam War'], answer: 1, tags: ['36-60', '61+'] },

  { id: 'q66', prompt: 'Which singer was known as the King of Rock and Roll?', options: ['Elvis Presley', 'Frank Sinatra', 'Johnny Cash', 'Chuck Berry'], answer: 0, tags: ['61+'] },
  { id: 'q67', prompt: 'Who was the British monarch crowned in 1953?', options: ['Mary', 'Elizabeth II', 'Victoria', 'Anne'], answer: 1, tags: ['61+', '36-60'] },
  { id: 'q68', prompt: 'Which river is often listed as the longest in the world?', options: ['Amazon', 'Nile', 'Yangtze', 'Mississippi'], answer: 1, tags: ['61+', 'all'] },
  { id: 'q69', prompt: 'How many players are on a cricket team?', options: ['9', '10', '11', '12'], answer: 2, tags: ['61+', '36-60'] },
  { id: 'q70', prompt: 'What is the capital of Italy?', options: ['Milan', 'Venice', 'Rome', 'Naples'], answer: 2, tags: ['61+', 'all'] },
  { id: 'q71', prompt: 'Which US president resigned after Watergate?', options: ['Ford', 'Nixon', 'Carter', 'Reagan'], answer: 1, tags: ['61+', '36-60'] },
  { id: 'q72', prompt: 'The Berlin Wall fell in which year?', options: ['1985', '1989', '1991', '1993'], answer: 1, tags: ['61+', 'all'] },

  { id: 'q73', prompt: 'Which country has the most UNESCO World Heritage Sites?', options: ['China', 'Italy', 'Spain', 'France'], answer: 1, tags: ['all'] },
  { id: 'q74', prompt: 'Who discovered penicillin?', options: ['Louis Pasteur', 'Alexander Fleming', 'Joseph Lister', 'Marie Curie'], answer: 1, tags: ['all'] },
  { id: 'q75', prompt: 'What is the smallest country in the world by area?', options: ['Monaco', 'San Marino', 'Vatican City', 'Liechtenstein'], answer: 2, tags: ['all'] },
  { id: 'q76', prompt: 'Which planet is the hottest in the Solar System?', options: ['Mercury', 'Venus', 'Mars', 'Jupiter'], answer: 1, tags: ['all'] },
  { id: 'q77', prompt: 'The ancient city of Petra is in which country?', options: ['Egypt', 'Jordan', 'Syria', 'Lebanon'], answer: 1, tags: ['all'] },
  { id: 'q78', prompt: 'Which blood cells help the body fight infection?', options: ['Red blood cells', 'White blood cells', 'Platelets', 'Plasma cells'], answer: 1, tags: ['all'] },
  { id: 'q79', prompt: 'Who wrote the novel 1984?', options: ['Aldous Huxley', 'George Orwell', 'Ray Bradbury', 'H. G. Wells'], answer: 1, tags: ['all'] },
  { id: 'q80', prompt: 'Which strait separates Asia from North America?', options: ['Bering Strait', 'Strait of Hormuz', 'Davis Strait', 'Cook Strait'], answer: 0, tags: ['all'] },
  { id: 'q81', prompt: 'What is the capital of New Zealand?', options: ['Auckland', 'Christchurch', 'Wellington', 'Hamilton'], answer: 2, tags: ['all'] },
  { id: 'q82', prompt: 'Which element has the atomic number 1?', options: ['Helium', 'Hydrogen', 'Oxygen', 'Carbon'], answer: 1, tags: ['all'] },
  { id: 'q83', prompt: 'The Amazon rainforest is mostly in which country?', options: ['Peru', 'Colombia', 'Brazil', 'Venezuela'], answer: 2, tags: ['all'] },
  { id: 'q84', prompt: 'Which composer wrote The Four Seasons?', options: ['Bach', 'Vivaldi', 'Mozart', 'Handel'], answer: 1, tags: ['all'] },
  { id: 'q85', prompt: 'What is the largest internal organ in the human body?', options: ['Brain', 'Liver', 'Lung', 'Kidney'], answer: 1, tags: ['all'] },
  { id: 'q86', prompt: 'Which ocean is the smallest?', options: ['Indian', 'Atlantic', 'Arctic', 'Southern'], answer: 2, tags: ['all'] },
  { id: 'q87', prompt: 'In which year did humans first land on the Moon?', options: ['1965', '1969', '1972', '1975'], answer: 1, tags: ['all'] },
  { id: 'q88', prompt: 'Which country is both in Europe and Asia?', options: ['Egypt', 'Turkey', 'Morocco', 'Kazakhstan only'], answer: 1, tags: ['all'] },

  { id: 'q89', prompt: 'Which planet has a day longer than its year?', options: ['Mars', 'Venus', 'Mercury', 'Neptune'], answer: 1, tags: ['under18', 'all'] },
  { id: 'q90', prompt: 'What is the fastest bird in a hunting dive?', options: ['Eagle', 'Peregrine falcon', 'Swift', 'Albatross'], answer: 1, tags: ['under18'] },
  { id: 'q91', prompt: 'How many players are on a volleyball team on court?', options: ['5', '6', '7', '8'], answer: 1, tags: ['under18'] },
  { id: 'q92', prompt: 'Which gas makes up most of the air we breathe?', options: ['Oxygen', 'Carbon dioxide', 'Nitrogen', 'Hydrogen'], answer: 2, tags: ['under18'] },

  { id: 'q93', prompt: 'Which company created the Android operating system before Google bought it?', options: ['Nokia', 'Android Inc.', 'Motorola', 'Palm'], answer: 1, tags: ['19-35'] },
  { id: 'q94', prompt: 'What does CPU stand for?', options: ['Central Processing Unit', 'Computer Power Utility', 'Core Program Upload', 'Central Pixel Unit'], answer: 0, tags: ['19-35', 'all'] },
  { id: 'q95', prompt: 'Which country hosted the 2020 Summer Olympics, held in 2021?', options: ['China', 'Brazil', 'Japan', 'UK'], answer: 2, tags: ['19-35', '36-60'] },
  { id: 'q96', prompt: 'Which social platform is known for 280-character posts after starting at 140?', options: ['Instagram', 'X / Twitter', 'Reddit', 'Tumblr'], answer: 1, tags: ['19-35'] },

  { id: 'q97', prompt: 'Which treaty ended World War I?', options: ['Treaty of Paris', 'Treaty of Versailles', 'Treaty of Ghent', 'Treaty of Utrecht'], answer: 1, tags: ['36-60', '61+', 'all'] },
  { id: 'q98', prompt: 'Who was the first woman to win a Nobel Prize?', options: ['Rosalind Franklin', 'Marie Curie', 'Dorothy Hodgkin', 'Ada Lovelace'], answer: 1, tags: ['36-60', 'all'] },
  { id: 'q99', prompt: 'Which mountain range forms much of the border between France and Spain?', options: ['Alps', 'Pyrenees', 'Apennines', 'Carpathians'], answer: 1, tags: ['36-60'] },
  { id: 'q100', prompt: 'The Suez Canal connects the Mediterranean to which sea?', options: ['Red Sea', 'Black Sea', 'Arabian Sea', 'Caspian Sea'], answer: 0, tags: ['36-60', 'all'] },

  { id: 'q101', prompt: 'Who was the first person to walk on the Moon?', options: ['Buzz Aldrin', 'Neil Armstrong', 'Yuri Gagarin', 'John Glenn'], answer: 1, tags: ['61+', 'all'] },
  { id: 'q102', prompt: 'Which British prime minister led the UK for most of World War II?', options: ['Neville Chamberlain', 'Winston Churchill', 'Clement Attlee', 'Anthony Eden'], answer: 1, tags: ['61+', '36-60'] },
  { id: 'q103', prompt: 'The ancient Olympic Games were held in which country?', options: ['Italy', 'Greece', 'Egypt', 'Turkey'], answer: 1, tags: ['61+', 'all'] },
  { id: 'q104', prompt: 'Which ocean liner sank on its maiden voyage in 1912?', options: ['Lusitania', 'Titanic', 'Britannic', 'Queen Mary'], answer: 1, tags: ['61+'] },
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
