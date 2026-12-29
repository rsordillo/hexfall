export const TOKEN_KEY = 'hexpulsion.playerToken';
export const ROOM_KEY = 'hexpulsion.roomCode';

export function loadPlayerToken(roomCode: string): string | null {
  const token = localStorage.getItem(TOKEN_KEY);
  const room = localStorage.getItem(ROOM_KEY);
  if (token && room === roomCode.toUpperCase()) return token;
  return null;
}

export function savePlayerSession(roomCode: string, token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(ROOM_KEY, roomCode.toUpperCase());
}

export function clearPlayerSession(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(ROOM_KEY);
}

export function isJoinFirstError(message: string | null | undefined): boolean {
  if (!message) return false;
  const normalized = message.trim().toLowerCase();
  return normalized === 'join a room first' || normalized === 'not_in_room';
}
