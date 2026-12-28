import { normalizePointlessInput, type PointlessCategory } from './pointless.ts';

const GENERIC_TOKENS = new Set([
  'road', 'street', 'park', 'central', 'circus', 'gate', 'town', 'city', 'north', 'south',
  'east', 'west', 'the', 'and', 'of', 'saint', 'st', 'new', 'lake', 'ocean', 'mount',
  'united', 'great', 'station', 'tube', 'line', 'part', 'king', 'queen', 'lord', 'sir',
  'heathrow', 'terminal', 'cross',
]);

const US_STATE_ABBR: Record<string, string> = {
  Alabama: 'AL', Alaska: 'AK', Arizona: 'AZ', Arkansas: 'AR', California: 'CA', Colorado: 'CO',
  Connecticut: 'CT', Delaware: 'DE', Florida: 'FL', Georgia: 'GA', Hawaii: 'HI', Idaho: 'ID',
  Illinois: 'IL', Indiana: 'IN', Iowa: 'IA', Kansas: 'KS', Kentucky: 'KY', Louisiana: 'LA',
  Maine: 'ME', Maryland: 'MD', Massachusetts: 'MA', Michigan: 'MI', Minnesota: 'MN',
  Mississippi: 'MS', Missouri: 'MO', Montana: 'MT', Nebraska: 'NE', Nevada: 'NV',
  'New Hampshire': 'NH', 'New Jersey': 'NJ', 'New Mexico': 'NM', 'New York': 'NY',
  'North Carolina': 'NC', 'North Dakota': 'ND', Ohio: 'OH', Oklahoma: 'OK', Oregon: 'OR',
  Pennsylvania: 'PA', 'Rhode Island': 'RI', 'South Carolina': 'SC', 'South Dakota': 'SD',
  Tennessee: 'TN', Texas: 'TX', Utah: 'UT', Vermont: 'VT', Virginia: 'VA', Washington: 'WA',
  'West Virginia': 'WV', Wisconsin: 'WI', Wyoming: 'WY',
};

const ELEMENT_SYMBOLS: Record<string, string> = {
  Hydrogen: 'H', Helium: 'He', Lithium: 'Li', Beryllium: 'Be', Boron: 'B', Carbon: 'C',
  Nitrogen: 'N', Oxygen: 'O', Fluorine: 'F', Neon: 'Ne', Sodium: 'Na', Magnesium: 'Mg',
  Aluminium: 'Al', Silicon: 'Si', Phosphorus: 'P', Sulfur: 'S', Chlorine: 'Cl', Argon: 'Ar',
  Potassium: 'K', Calcium: 'Ca', Scandium: 'Sc', Titanium: 'Ti', Vanadium: 'V', Chromium: 'Cr',
  Manganese: 'Mn', Iron: 'Fe', Cobalt: 'Co', Nickel: 'Ni', Copper: 'Cu', Zinc: 'Zn',
  Gallium: 'Ga', Germanium: 'Ge', Arsenic: 'As', Selenium: 'Se', Bromine: 'Br', Krypton: 'Kr',
  Rubidium: 'Rb', Strontium: 'Sr', Yttrium: 'Y', Zirconium: 'Zr', Niobium: 'Nb', Molybdenum: 'Mo',
  Technetium: 'Tc', Ruthenium: 'Ru', Rhodium: 'Rh', Palladium: 'Pd', Silver: 'Ag', Cadmium: 'Cd',
  Indium: 'In', Tin: 'Sn', Antimony: 'Sb', Tellurium: 'Te', Iodine: 'I', Xenon: 'Xe',
  Caesium: 'Cs', Barium: 'Ba', Lanthanum: 'La', Cerium: 'Ce', Praseodymium: 'Pr', Neodymium: 'Nd',
  Promethium: 'Pm', Samarium: 'Sm', Europium: 'Eu', Gadolinium: 'Gd', Terbium: 'Tb', Dysprosium: 'Dy',
  Holmium: 'Ho', Erbium: 'Er', Thulium: 'Tm', Ytterbium: 'Yb', Lutetium: 'Lu', Hafnium: 'Hf',
  Tantalum: 'Ta', Tungsten: 'W', Rhenium: 'Re', Osmium: 'Os', Iridium: 'Ir', Platinum: 'Pt',
  Gold: 'Au', Mercury: 'Hg', Thallium: 'Tl', Lead: 'Pb', Bismuth: 'Bi', Polonium: 'Po',
  Astatine: 'At', Radon: 'Rn', Francium: 'Fr', Radium: 'Ra', Actinium: 'Ac', Thorium: 'Th',
  Protactinium: 'Pa', Uranium: 'U', Neptunium: 'Np', Plutonium: 'Pu', Americium: 'Am',
  Curium: 'Cm', Berkelium: 'Bk', Californium: 'Cf', Einsteinium: 'Es', Fermium: 'Fm',
  Mendelevium: 'Md', Nobelium: 'No', Lawrencium: 'Lr', Rutherfordium: 'Rf', Dubnium: 'Db',
  Seaborgium: 'Sg', Bohrium: 'Bh', Hassium: 'Hs', Meitnerium: 'Mt', Darmstadtium: 'Ds',
  Roentgenium: 'Rg', Copernicium: 'Cn', Nihonium: 'Nh', Flerovium: 'Fl', Moscovium: 'Mc',
  Livermorium: 'Lv', Tennessine: 'Ts', Oganesson: 'Og',
};

const EXTRA_ALIASES: Record<string, Record<string, string[]>> = {
  'europe-countries': {
    'United Kingdom': ['UK', 'Britain', 'Great Britain'],
    Netherlands: ['Holland'],
    'Czech Republic': ['Czechia', 'Czech'],
  },
  'africa-countries': {
    'Ivory Coast': ["Cote d'Ivoire", 'Cote dIvoire'],
    'DR Congo': ['Congo Kinshasa', 'Democratic Republic of the Congo', 'DRC'],
    Congo: ['Congo Brazzaville', 'Republic of the Congo'],
    'Cabo Verde': ['Cape Verde'],
    Eswatini: ['Swaziland'],
  },
  'south-america-countries': {
    Brazil: ['Brasil'],
  },
  'asia-countries': {
    Myanmar: ['Burma'],
    'South Korea': ['Korea'],
    'United Arab Emirates': ['UAE', 'Emirates'],
    'Timor-Leste': ['East Timor'],
  },
  'north-america-countries': {
    'United States': ['USA', 'US', 'America', 'United States of America'],
  },
  'victoria-line': {
    'Walthamstow Central': ['Walthamstow'],
    'Blackhorse Road': ['Blackhorse'],
    'Tottenham Hale': ['Tottenham'],
    'Highbury & Islington': ['Highbury', 'Islington', 'Highbury and Islington'],
    "King's Cross St Pancras": ["King's Cross", 'Kings Cross', 'St Pancras', 'Saint Pancras', 'Kings Cross St Pancras'],
    'Seven Sisters': ['Seven Sisters Road'],
    'Warren Street': ['Warren St'],
    'Oxford Circus': ['Oxford'],
  },
  'central-line': {
    'Tottenham Court Road': ['Tottenham Court', 'TCR'],
    "Shepherd's Bush": ['Shepherds Bush'],
    "St Paul's": ['St Pauls', 'Saint Pauls'],
    'Notting Hill Gate': ['Notting Hill'],
    'Ealing Broadway': ['Ealing'],
    'West Ruislip': ['Ruislip West'],
  },
  'piccadilly-line': {
    "King's Cross St Pancras": ["King's Cross", 'Kings Cross', 'St Pancras', 'Saint Pancras'],
    'Heathrow Terminal 5': ['Heathrow T5', 'T5'],
    'Heathrow Terminal 4': ['Heathrow T4', 'T4'],
    'Heathrow Terminals 2 and 3': ['Heathrow T2', 'Heathrow T3', 'Heathrow 2 and 3'],
    "Earl's Court": ['Earls Court'],
    'Barons Court': ["Baron's Court"],
    'Leicester Square': ['Leicester'],
    'Piccadilly Circus': ['Piccadilly'],
    'Covent Garden': ['Covent'],
    'Russell Square': ['Russell'],
    'Turnpike Lane': ['Turnpike'],
    'Manor House': ['Manor'],
    'Bounds Green': ['Bounds'],
    'Arnos Grove': ['Arnos'],
  },
  'premier-league': {
    'AFC Bournemouth': ['Bournemouth'],
    'Brighton & Hove Albion': ['Brighton', 'Brighton and Hove'],
    'Coventry City': ['Coventry'],
    'Crystal Palace': ['Palace'],
    'Hull City': ['Hull'],
    'Ipswich Town': ['Ipswich'],
    'Leeds United': ['Leeds'],
    'Manchester City': ['Man City', 'City'],
    'Manchester United': ['Man Utd', 'Man United', 'United'],
    'Newcastle United': ['Newcastle'],
    'Nottingham Forest': ['Forest', 'Notts Forest'],
    'Tottenham Hotspur': ['Tottenham', 'Spurs'],
    'Aston Villa': ['Villa'],
  },
  'harry-potter-characters': {
    'Harry Potter': ['Harry'],
    'Hermione Granger': ['Hermione'],
    'Ron Weasley': ['Ron'],
    'Albus Dumbledore': ['Dumbledore'],
    'Lord Voldemort': ['Voldemort', 'You Know Who'],
    'Severus Snape': ['Snape'],
    'Rubeus Hagrid': ['Hagrid'],
    'Draco Malfoy': ['Draco', 'Malfoy'],
    'Minerva McGonagall': ['McGonagall'],
    'Sirius Black': ['Sirius'],
    'Remus Lupin': ['Lupin'],
    'Neville Longbottom': ['Neville'],
    'Luna Lovegood': ['Luna'],
    'Bellatrix Lestrange': ['Bellatrix'],
  },
  'uk-prime-ministers': {
    'Winston Churchill': ['Churchill'],
    'Margaret Thatcher': ['Thatcher'],
    'Tony Blair': ['Blair'],
    'Gordon Brown': ['Brown'],
    'David Cameron': ['Cameron'],
    'Theresa May': ['May'],
    'Boris Johnson': ['Boris', 'Johnson'],
    'Liz Truss': ['Truss'],
    'Rishi Sunak': ['Sunak', 'Rishi'],
    'Keir Starmer': ['Starmer', 'Keir'],
    'Andy Burnham': ['Burnham'],
    'Clement Attlee': ['Attlee'],
    'Harold Wilson': ['Wilson'],
    'John Major': ['Major'],
    'David Lloyd George': ['Lloyd George'],
    'H. H. Asquith': ['Asquith'],
    'Benjamin Disraeli': ['Disraeli'],
    'William Ewart Gladstone': ['Gladstone'],
    'Robert Walpole': ['Walpole'],
  },
  'world-capitals': {
    'Washington, D.C.': ['Washington', 'Washington DC', 'DC'],
    'New Delhi': ['Delhi'],
    'Mexico City': ['Mexico'],
    'Sri Jayawardenepura Kotte': ['Kotte', 'Sri Jayawardenepura'],
  },
  'chemical-elements': {
    Aluminium: ['Aluminum'],
    Sulfur: ['Sulphur'],
    Caesium: ['Cesium'],
  },
  'oscar-best-picture': {
    'The Lord of the Rings: The Return of the King': ['Return of the King', 'Lord of the Rings'],
    'Birdman or (The Unexpected Virtue of Ignorance)': ['Birdman'],
    'Everything Everywhere All at Once': ['EEAAO'],
  },
};

function addAlias(answer: { canonical: string; aliases: string[] }, alias: string, taken: Set<string>): void {
  const key = normalizePointlessInput(alias);
  if (!key || key === normalizePointlessInput(answer.canonical) || taken.has(key)) return;
  if (answer.aliases.some((item) => normalizePointlessInput(item) === key)) return;
  answer.aliases.push(alias);
  taken.add(key);
}

export function enrichPointlessCategory(category: PointlessCategory): PointlessCategory {
  const next: PointlessCategory = {
    ...category,
    answers: category.answers.map((answer) => ({ ...answer, aliases: [...answer.aliases] })),
    domain: [...category.domain],
  };
  const taken = new Set<string>();
  for (const answer of next.answers) {
    taken.add(normalizePointlessInput(answer.canonical));
    for (const alias of answer.aliases) taken.add(normalizePointlessInput(alias));
  }

  const extras = EXTRA_ALIASES[next.id] ?? {};
  for (const answer of next.answers) {
    for (const alias of extras[answer.canonical] ?? []) addAlias(answer, alias, taken);
    if (next.id === 'us-states' || next.id === 'us-states-m') {
      const abbr = US_STATE_ABBR[answer.canonical];
      if (abbr) addAlias(answer, abbr, taken);
    }
    if (next.id === 'chemical-elements' || next.id === 'noble-gases' || next.id === 'alkali-metals') {
      const symbol = ELEMENT_SYMBOLS[answer.canonical];
      if (symbol) addAlias(answer, symbol, taken);
    }
  }

  const tokenOwners = new Map<string, Set<string>>();
  for (const answer of next.answers) {
    const labels = [answer.canonical, ...answer.aliases];
    for (const label of labels) {
      for (const token of normalizePointlessInput(label).split(' ').filter(Boolean)) {
        if (token.length < 4 || GENERIC_TOKENS.has(token)) continue;
        const owners = tokenOwners.get(token) ?? new Set<string>();
        owners.add(answer.canonical);
        tokenOwners.set(token, owners);
      }
    }
  }
  for (const answer of next.answers) {
    for (const token of normalizePointlessInput(answer.canonical).split(' ').filter(Boolean)) {
      if (token.length < 4 || GENERIC_TOKENS.has(token)) continue;
      if ((tokenOwners.get(token)?.size ?? 0) !== 1) continue;
      addAlias(answer, token, taken);
    }
    const first = normalizePointlessInput(answer.canonical).split(' ')[0] ?? '';
    if (first.length >= 5 && (tokenOwners.get(first)?.size ?? 0) === 1) addAlias(answer, first, taken);
  }

  return next;
}
