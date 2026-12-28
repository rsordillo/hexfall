import type { PublicPlayer, ResourceKind } from '@shared/types';
import { RESOURCE_LABELS } from '@shared/gameRules';
import AvatarView from './AvatarView';
import { FoodIcon, IronIcon, WoodIcon } from './Icons';

const RESOURCE_LOOK: Record<ResourceKind, { fill: string; ink: string; Icon: typeof WoodIcon }> = {
  wood: { fill: '#3ddc64', ink: '#053d14', Icon: WoodIcon },
  food: { fill: '#ffc107', ink: '#5c2200', Icon: FoodIcon },
  iron: { fill: '#8aa4c8', ink: '#12203a', Icon: IronIcon },
};

const RESOURCE_TOKENS: { kind: ResourceKind; label: string }[] = [
  { kind: 'wood', label: RESOURCE_LABELS.wood },
  { kind: 'food', label: RESOURCE_LABELS.food },
  { kind: 'iron', label: RESOURCE_LABELS.iron },
];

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

function NamedResource({ kind, size }: { kind: ResourceKind; size: number }) {
  const look = RESOURCE_LOOK[kind];
  const Icon = look.Icon;
  return (
    <span className="feed-resource" style={{ background: look.fill, color: look.ink }}>
      <Icon size={Math.max(12, size - 8)} />
      <span>{RESOURCE_LABELS[kind]}</span>
    </span>
  );
}

type FeedPart =
  | { type: 'text'; value: string }
  | { type: 'player'; player: PublicPlayer }
  | { type: 'resource'; kind: ResourceKind };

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
  const parts: FeedPart[] = [];
  let index = 0;
  while (index < text.length) {
    const playerMatch = named.find((player) => {
      if (!text.startsWith(player.name, index) || !isNameBoundary(text, index, player.name.length)) return false;
      return true;
    });
    if (playerMatch) {
      parts.push({ type: 'player', player: playerMatch });
      index += playerMatch.name.length;
      continue;
    }
    const resourceMatch = RESOURCE_TOKENS.find((token) => (
      text.startsWith(token.label, index) && isNameBoundary(text, index, token.label.length)
    ));
    if (resourceMatch) {
      parts.push({ type: 'resource', kind: resourceMatch.kind });
      index += resourceMatch.label.length;
      continue;
    }
    const last = parts[parts.length - 1];
    if (last?.type === 'text') last.value += text[index];
    else parts.push({ type: 'text', value: text[index]! });
    index += 1;
  }
  return (
    <>
      {parts.map((part, i) => (
        part.type === 'text'
          ? <span key={`t-${i}`}>{part.value}</span>
          : part.type === 'player'
            ? <NamedPlayer key={`${part.player.id}-${i}`} player={part.player} size={size} />
            : <NamedResource key={`r-${part.kind}-${i}`} kind={part.kind} size={size} />
      ))}
    </>
  );
}
