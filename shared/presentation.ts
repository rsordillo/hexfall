export const CAST_TITLE_MS = 1800;
export const CAST_SLIDE_MS = 3200;
export const FALLEN_TITLE_MS = 1400;
export const FALLEN_SLIDE_MS = 4000;
export const FALLEN_RECAP_MS = 4000;

export const castPresentationMs = (players: number) => CAST_TITLE_MS + players * CAST_SLIDE_MS;
export const fallenPresentationMs = (fallen: number) => FALLEN_TITLE_MS + fallen * FALLEN_SLIDE_MS;
