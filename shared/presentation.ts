export const CAST_TITLE_MS = 1800;
export const CAST_SLIDE_MS = 3200;
export const FALLEN_TITLE_MS = 1400;
export const FALLEN_SLIDE_MS = 4000;
export const FALLEN_RECAP_MS = 4000;
export const VICTORY_DANCE_MS = 20_000;
export const VICTORY_FANFARE_SEC = 20;
export const FIGHTER_LINEUP_MS = 3000;

export const castPresentationMs = (players: number) => CAST_TITLE_MS + players * CAST_SLIDE_MS;
export const fallenPresentationMs = (fallen: number) => FALLEN_TITLE_MS + fallen * FALLEN_SLIDE_MS;

// Sync latency the host may absorb and still play the tribute; the recap just runs a little shorter.
const TRIBUTE_LATENCY_SLACK_MS = 1000;

export const tributeFits = (phaseEndsAt: number | null, serverNow: number, fallen: number) =>
  phaseEndsAt === null ||
  phaseEndsAt - serverNow >= fallenPresentationMs(fallen) + FALLEN_RECAP_MS - TRIBUTE_LATENCY_SLACK_MS;
