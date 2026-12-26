import type { PublicPlayer } from '@shared/types';
import AvatarView from './AvatarView';

function isNameBoundary(text: string, index: number, length: number): boolean {
  const before = index === 0 ? '' : text[index - 1]!;
  const after = text[index + length] ?? '';
  const word = /[A-Za-z0-9]/;
  return !word.test(before) && !word.test(after);
}

export function NamedPlayer({
  player,
  size = 22,
}: {
  player: Pick<PublicPlayer, 'name' | 'avatar'>;
  size?: number;
}) {
  return (
    <span className="feed-name">
      <AvatarView avatar={player.avatar} size={size} />
      <span>{player.name}</span>
    </span>
  );
}

export default function FeedText({
  text,
  players,
  size = 22,
}: {
  text: string;
  players: PublicPlayer[];
  size?: number;
}) {
  const counts = new Map<string, number>();
  for (const player of players) counts.set(player.name, (counts.get(player.name) ?? 0) + 1);
  const named = [...players]
    .filter((player) => player.name && counts.get(player.name) === 1)
    .sort((a, b) => b.name.length - a.name.length);
  const parts: Array<string | PublicPlayer> = [];
  let index = 0;
  while (index < text.length) {
    const match = named.find((player) => {
      if (!text.startsWith(player.name, index) || !isNameBoundary(text, index, player.name.length)) return false;
      if (player.name === 'Box' && text.slice(Math.max(0, index - 8), index) === 'Mystery ') return false;
      return true;
    });
    if (match) {
      parts.push(match);
      index += match.name.length;
      continue;
    }
    const next = parts.length > 0 && typeof parts[parts.length - 1] === 'string' ? parts.length - 1 : -1;
    if (next >= 0) parts[next] = `${parts[next]}${text[index]}`;
    else parts.push(text[index]!);
    index += 1;
  }
  return (
    <>
      {parts.map((part, i) => (
        typeof part === 'string'
          ? <span key={`t-${i}`}>{part}</span>
          : <NamedPlayer key={`${part.id}-${i}`} player={part} size={size} />
      ))}
    </>
  );
}
