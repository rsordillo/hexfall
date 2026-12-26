export interface HigherLowerQuestion {
  id: string;
  prompt: string;
  left: string;
  right: string;
  answer: 'left' | 'right';
  hint: string;
}

export const HIGHER_LOWER_BANK: HigherLowerQuestion[] = [
  { id: 'h01', prompt: 'Which has a larger population?', left: 'Australia', right: 'Canada', answer: 'right', hint: 'One country has more than 40 million people.' },
  { id: 'h02', prompt: 'Which is older?', left: 'Oxford University', right: 'the Aztec Empire', answer: 'left', hint: 'One began teaching in the Middle Ages.' },
  { id: 'h03', prompt: 'Which is taller?', left: 'The Shard', right: 'the Eiffel Tower', answer: 'right', hint: 'One landmark is over 320 metres with antennas.' },
  { id: 'h04', prompt: 'Which is longer?', left: 'the Nile', right: 'the Amazon', answer: 'left', hint: 'The longer river is usually listed above 6,500 km.' },
  { id: 'h05', prompt: 'Which ocean is larger?', left: 'Atlantic', right: 'Pacific', answer: 'right', hint: 'The larger ocean covers more than 30% of Earth.' },
  { id: 'h06', prompt: 'Which mountain is taller?', left: 'K2', right: 'Everest', answer: 'right', hint: 'The taller peak is just under 8,850 m.' },
  { id: 'h07', prompt: 'Which country is larger by area?', left: 'Canada', right: 'Russia', answer: 'right', hint: 'The larger country spans 11 time zones.' },
  { id: 'h08', prompt: 'Which city metro has more people?', left: 'Tokyo', right: 'Delhi', answer: 'left', hint: 'One metro area is often listed around 37 million.' },
  { id: 'h09', prompt: 'Which is faster?', left: 'sound in air', right: 'light in vacuum', answer: 'right', hint: 'One travels about 300,000 km each second.' },
  { id: 'h10', prompt: 'Which animal is heavier?', left: 'African elephant', right: 'blue whale', answer: 'right', hint: 'The heavier animal can weigh over 100 tonnes.' },
  { id: 'h11', prompt: 'Which desert is larger?', left: 'Sahara', right: 'Antarctic Desert', answer: 'right', hint: 'The largest desert is a cold polar desert.' },
  { id: 'h12', prompt: 'Which is larger in diameter?', left: 'the Moon', right: 'Mercury', answer: 'right', hint: 'The larger body is a planet, not a moon.' },
  { id: 'h13', prompt: 'Which has more bones?', left: 'adult human', right: 'newborn baby', answer: 'right', hint: 'Some bones fuse together later in life.' },
  { id: 'h14', prompt: 'Which came first?', left: 'modern Olympics', right: 'FIFA World Cup', answer: 'left', hint: 'One began in 1896, the other in 1930.' },
  { id: 'h15', prompt: 'Which launched first?', left: 'the iPhone', right: 'Bitcoin', answer: 'left', hint: 'One launched in 2007, the other in 2009.' },
  { id: 'h16', prompt: 'Which is taller?', left: 'Burj Khalifa', right: 'Shanghai Tower', answer: 'left', hint: 'The taller tower is over 800 m.' },
  { id: 'h17', prompt: 'Which country has more people?', left: 'India', right: 'China', answer: 'left', hint: 'UN estimates put one above 1.4 billion.' },
  { id: 'h18', prompt: 'Which planet is larger?', left: 'Earth', right: 'Venus', answer: 'left', hint: 'The two planets are close in size; one is slightly bigger.' },
  { id: 'h19', prompt: 'Which is deeper?', left: 'Lake Baikal', right: 'Lake Superior', answer: 'left', hint: 'The deeper lake is more than 1,600 m deep.' },
  { id: 'h20', prompt: 'Which waterfall is taller?', left: 'Niagara Falls', right: 'Angel Falls', answer: 'right', hint: 'The taller falls drop nearly a kilometre.' },
  { id: 'h21', prompt: 'Which is older?', left: 'the Great Pyramid of Giza', right: 'the Colosseum', answer: 'left', hint: 'One was built more than 4,000 years ago.' },
  { id: 'h22', prompt: 'Which country is further south?', left: 'New Zealand', right: 'Japan', answer: 'left', hint: 'One country sits mostly in the Southern Hemisphere.' },
  { id: 'h23', prompt: 'Which has a higher boiling point?', left: 'water', right: 'ethanol', answer: 'left', hint: 'Water boils at 100°C at sea level.' },
  { id: 'h24', prompt: 'Which planet has more moons?', left: 'Jupiter', right: 'Saturn', answer: 'right', hint: 'Recent counts put one planet well above 140 moons.' },
  { id: 'h25', prompt: 'Which is longer?', left: 'the Great Wall of China', right: 'Hadrian’s Wall', answer: 'left', hint: 'One wall system is measured in thousands of kilometres.' },
  { id: 'h26', prompt: 'Which city is higher above sea level?', left: 'Mexico City', right: 'London', answer: 'left', hint: 'One capital sits on a high plateau above 2,000 m.' },
  { id: 'h27', prompt: 'Which animal lives longer on average?', left: 'giant tortoise', right: 'dog', answer: 'left', hint: 'One of these can live well past 100 years.' },
  { id: 'h28', prompt: 'Which is larger by area?', left: 'Africa', right: 'North America', answer: 'left', hint: 'The larger continent is about 30 million km².' },
  { id: 'h29', prompt: 'Which came first?', left: 'the printing press in Europe', right: 'the first photograph', answer: 'left', hint: 'Gutenberg printed in the 1400s; photography is 1800s.' },
  { id: 'h30', prompt: 'Which is taller?', left: 'Statue of Liberty', right: 'Christ the Redeemer', answer: 'left', hint: 'One monument is about 93 m from base to torch.' },
  { id: 'h31', prompt: 'Which river is longer?', left: 'Mississippi', right: 'Danube', answer: 'left', hint: 'The longer river is over 3,700 km.' },
  { id: 'h32', prompt: 'Which country has more time zones?', left: 'China', right: 'Russia', answer: 'right', hint: 'One country officially uses a single time zone.' },
  { id: 'h33', prompt: 'Which is hotter on average?', left: 'Mercury’s surface', right: 'Venus’s surface', answer: 'right', hint: 'A thick atmosphere traps heat on one planet.' },
  { id: 'h34', prompt: 'Which building is taller?', left: 'Empire State Building', right: 'One World Trade Center', answer: 'right', hint: 'One tower is 1,776 feet to the tip.' },
  { id: 'h35', prompt: 'Which ocean is deeper on average?', left: 'Arctic', right: 'Pacific', answer: 'right', hint: 'The deeper ocean also holds the Mariana Trench.' },
  { id: 'h36', prompt: 'Which is older?', left: 'the Magna Carta', right: 'the US Declaration of Independence', answer: 'left', hint: 'One document is from 1215.' },
  { id: 'h37', prompt: 'Which planet is closer to the Sun?', left: 'Mars', right: 'Jupiter', answer: 'left', hint: 'The closer planet is the fourth from the Sun.' },
  { id: 'h38', prompt: 'Which has a larger population?', left: 'Brazil', right: 'Nigeria', answer: 'right', hint: 'Recent UN figures put one above 220 million.' },
  { id: 'h39', prompt: 'Which is longer?', left: 'a marathon', right: 'a half marathon', answer: 'left', hint: 'One race is 42.2 km.' },
  { id: 'h40', prompt: 'Which metal is denser?', left: 'aluminium', right: 'gold', answer: 'right', hint: 'The denser metal is used in jewellery and is much heavier.' },
  { id: 'h41', prompt: 'Which island is larger?', left: 'Greenland', right: 'Great Britain', answer: 'left', hint: 'The larger island is over 2 million km².' },
  { id: 'h42', prompt: 'Which came first?', left: 'the first email', right: 'the World Wide Web', answer: 'left', hint: 'Email existed in the 1970s; the Web is from 1989–91.' },
];

export function pickHigherLower(
  rng: { int(n: number): number },
  usedIds: Set<string>,
): HigherLowerQuestion {
  const unused = HIGHER_LOWER_BANK.filter((q) => !usedIds.has(q.id));
  const pool = unused.length > 0 ? unused : HIGHER_LOWER_BANK;
  return pool[rng.int(pool.length)]!;
}
