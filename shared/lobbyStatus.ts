export type LobbySeat = {
  name: string;
  isBot?: boolean;
  connected: boolean;
  onboarded?: boolean;
  ready?: boolean;
};

export function joinPlayerNames(names: string[]): string {
  if (names.length === 0) return '';
  if (names.length === 1) return names[0]!;
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.slice(0, -1).join(', ')}, and ${names[names.length - 1]}`;
}

export function lobbyPlayerBadge(player: LobbySeat): string {
  if (!player.isBot && !player.connected) return 'Away';
  if (!player.isBot && player.onboarded === false) return 'Reading guide';
  if (player.ready) return 'Ready';
  if (player.isBot) return 'Bot';
  return 'Joined';
}

export function lobbyStartBlockReason(players: LobbySeat[], minPlayers: number): string | null {
  if (players.length < minPlayers) return `Need at least ${minPlayers} players`;
  const reading = players.filter((player) => !player.isBot && player.connected && player.onboarded === false);
  const away = players.filter((player) => !player.isBot && !player.connected);
  const parts: string[] = [];
  if (reading.length === 1) parts.push(`${reading[0]!.name} is still reading the guide`);
  else if (reading.length > 1) parts.push(`${joinPlayerNames(reading.map((player) => player.name))} are still reading the guide`);
  if (away.length === 1) parts.push(`${away[0]!.name} is away`);
  else if (away.length > 1) parts.push(`${joinPlayerNames(away.map((player) => player.name))} are away`);
  return parts.length ? parts.join('. ') : null;
}
