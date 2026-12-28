/** Family-friendly 4-letter English words for players aged 10+. */
export const WORDLE_BANK: readonly string[] = [
  'FIRE', 'GOLD', 'STAR', 'MOON', 'WOLF', 'SHIP', 'TREE', 'WAVE', 'SNOW', 'HERO',
  'LOCK', 'RING', 'BOOK', 'DRUM', 'FROG', 'JUMP', 'CAKE', 'WIND', 'ABLE', 'ACID',
  'ACRE', 'AGES', 'ALLY', 'AREA', 'ARMY', 'ATOM', 'AUNT', 'AWAY', 'BABY', 'BACK',
  'BAKE', 'BALL', 'BAND', 'BANK', 'BARN', 'BASE', 'BATH', 'BEAM', 'BEAN', 'BEAR',
  'BEAT', 'BELL', 'BELT', 'BEST', 'BIKE', 'BIRD', 'BLUE', 'BOAT', 'BOLD', 'BOLT',
  'BONE', 'BOOT', 'BOWL', 'BUSH', 'BUSY', 'CAFE', 'CAGE', 'CALM', 'CAMP', 'CARD',
  'CARE', 'CART', 'CASE', 'CASH', 'CAST', 'CAVE', 'CHAT', 'CHEF', 'CHIP', 'CITY',
  'CLAM', 'CLAP', 'CLAY', 'CLIP', 'CLUB', 'CLUE', 'COAL', 'COAT', 'CODE', 'COIN',
  'COLD', 'COOK', 'COOL', 'COPY', 'CORN', 'COZY', 'CRAB', 'CREW', 'CROP', 'CROW',
  'CUBE', 'CUTE', 'DARK', 'DART', 'DASH', 'DATE', 'DAWN', 'DEAL', 'DEAR', 'DECK',
  'DEEP', 'DEER', 'DESK', 'DICE', 'DISH', 'DIVE', 'DOCK', 'DOLL', 'DOOR', 'DOVE',
  'DOWN', 'DRAW', 'DROP', 'DUCK', 'DUST', 'EAST', 'EASY', 'ECHO', 'EDGE', 'EPIC',
  'EVEN', 'FACE', 'FACT', 'FAIR', 'FALL', 'FARM', 'FAST', 'FEED', 'FEEL', 'FERN',
  'FILM', 'FIND', 'FINE', 'FISH', 'FLAG', 'FLAT', 'FLIP', 'FLOW', 'FOAM', 'FOLD',
  'FOOD', 'FOOT', 'FORK', 'FORM', 'FORT', 'FOUR', 'FREE', 'FUEL', 'FULL', 'GAME',
  'GATE', 'GEAR', 'GIFT', 'GIRL', 'GIVE', 'GLAD', 'GLOW', 'GLUE', 'GOAL', 'GOAT',
  'GOLF', 'GOOD', 'GRAY', 'GRID', 'GRIN', 'GROW', 'HAIR', 'HALF', 'HALL', 'HAND',
  'HARD', 'HAWK', 'HEAD', 'HEAL', 'HEAR', 'HEAT', 'HELP', 'HERB', 'HIDE', 'HIGH',
  'HIKE', 'HILL', 'HINT', 'HOLD', 'HOME', 'HOPE', 'HORN', 'HOST', 'HUGE', 'HUNT',
];

const UNIQUE_BANK = [...new Set(WORDLE_BANK.filter((word) => /^[A-Z]{4}$/.test(word)))];

export function wordleBankSize(): number {
  return UNIQUE_BANK.length;
}

export function pickWordleSecret(pick: <T>(items: T[]) => T, used: string[] = []): string {
  const unused = UNIQUE_BANK.filter((word) => !used.includes(word));
  return pick(unused.length > 0 ? unused : [...UNIQUE_BANK]);
}

export function isWordleBankWord(word: string): boolean {
  return UNIQUE_BANK.includes(word);
}

export function wordleBankWords(): string[] {
  return [...UNIQUE_BANK];
}
