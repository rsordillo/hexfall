import type { Phase, PublicHex, PublicPlayer, Role } from './types.ts';

export const MURDERER_ROLE_REMINDER =
  'You are the Murderer: share a hex to secretly poison a player for -1 heart next round. Can\'t poison players on 1 life.';

export type MurdererPanelMode =
  | 'ready'
  | 'no-targets'
  | 'protected-only'
  | 'poisoned'
  | 'skipped'
  | 'wrong-phase'
  | 'cooldown';

export interface MurdererTargetView {
  id: string;
  name: string;
  lives: number;
  protected: boolean;
  hexLabel: string;
  hexTile: string | null;
  avatar: PublicPlayer['avatar'];
}

export interface MurdererPanelModel {
  mode: MurdererPanelMode;
  reminder: string;
  buttonLabel: string;
  buttonEnabled: boolean;
  statusBadge: string;
  confirmation: string | null;
  hint: string;
  eligibleCount: number;
  targets: MurdererTargetView[];
  lockedTargetName: string | null;
}

export function isPoisonProtected(lives: number): boolean {
  return lives <= 1;
}

export function hexInfoFor(
  player: Pick<PublicPlayer, 'q' | 'r'>,
  map: PublicHex[],
): { hexLabel: string; hexTile: string | null } {
  if (player.q === null || player.r === null) return { hexLabel: 'Unknown hex', hexTile: null };
  const hex = map.find((tile) => tile.q === player.q && tile.r === player.r);
  return {
    hexLabel: hex?.label ?? `${player.q},${player.r}`,
    hexTile: hex?.tile ?? null,
  };
}

export function coLocatedMurdererTargets(
  me: PublicPlayer,
  players: PublicPlayer[],
  map: PublicHex[],
): MurdererTargetView[] {
  if (me.q === null || me.r === null) return [];
  return players
    .filter((player) => player.isAlive && player.id !== me.id && player.q === me.q && player.r === me.r)
    .map((player) => {
      const hex = hexInfoFor(player, map);
      return {
        id: player.id,
        name: player.name,
        lives: player.lives,
        protected: isPoisonProtected(player.lives),
        hexLabel: hex.hexLabel,
        hexTile: hex.hexTile,
        avatar: player.avatar,
      };
    });
}

export function murdererPanelModel(input: {
  role: Role | null;
  alive: boolean;
  phase: Phase;
  round: number;
  me: PublicPlayer | undefined;
  players: PublicPlayer[];
  map: PublicHex[];
  submittedPoison: boolean;
  poisonLockedTarget: { id: string; name: string } | null | undefined;
  poisonCooldownUntilRound: number | undefined;
}): MurdererPanelModel | null {
  if (input.role !== 'MURDERER' || !input.alive || !input.me) return null;
  if (input.phase === 'LOBBY' || input.phase === 'GAME_OVER') return null;

  const targets = coLocatedMurdererTargets(input.me, input.players, input.map);
  const eligibleCount = targets.filter((target) => !target.protected).length;
  const lockedTargetName = input.poisonLockedTarget?.name ?? null;
  const cooldownUntil = input.poisonCooldownUntilRound ?? 1;
  const onCooldown = input.round < cooldownUntil && !lockedTargetName;
  const encounterOpen = input.phase === 'ENCOUNTER_DECISION';

  if (lockedTargetName) {
    return {
      mode: 'poisoned',
      reminder: MURDERER_ROLE_REMINDER,
      buttonLabel: 'Poison / Kill a player',
      buttonEnabled: false,
      statusBadge: 'Poisoned',
      confirmation: `Poisoned ${lockedTargetName} — secret for now. Loses 1 heart next round.`,
      hint: 'Nothing is announced this round. The hit lands and is announced next round.',
      eligibleCount,
      targets,
      lockedTargetName,
    };
  }

  if (input.submittedPoison && encounterOpen) {
    return {
      mode: 'skipped',
      reminder: MURDERER_ROLE_REMINDER,
      buttonLabel: 'Poison / Kill a player',
      buttonEnabled: false,
      statusBadge: 'Skipped',
      confirmation: 'No poison this round',
      hint: 'You skipped. Nothing is announced this round.',
      eligibleCount,
      targets,
      lockedTargetName: null,
    };
  }

  if (onCooldown) {
    return {
      mode: 'cooldown',
      reminder: MURDERER_ROLE_REMINDER,
      buttonLabel: 'Poison / Kill a player',
      buttonEnabled: false,
      statusBadge: 'Cooling down',
      confirmation: null,
      hint: 'Poison is locked this round after your last strike. It will be available again next round.',
      eligibleCount,
      targets,
      lockedTargetName: null,
    };
  }

  if (!encounterOpen) {
    return {
      mode: 'wrong-phase',
      reminder: MURDERER_ROLE_REMINDER,
      buttonLabel: 'Poison / Kill a player',
      buttonEnabled: false,
      statusBadge: 'Locked',
      confirmation: null,
      hint: 'Available after moving onto a shared hex. The poison stays secret until next round.',
      eligibleCount,
      targets,
      lockedTargetName: null,
    };
  }

  if (targets.length === 0) {
    return {
      mode: 'no-targets',
      reminder: MURDERER_ROLE_REMINDER,
      buttonLabel: 'Poison / Kill a player',
      buttonEnabled: false,
      statusBadge: 'No targets',
      confirmation: null,
      hint: 'Move onto a hex with another player to poison them.',
      eligibleCount,
      targets,
      lockedTargetName: null,
    };
  }

  if (eligibleCount === 0) {
    return {
      mode: 'protected-only',
      reminder: MURDERER_ROLE_REMINDER,
      buttonLabel: 'Poison / Kill a player',
      buttonEnabled: true,
      statusBadge: `${targets.length} on your hex`,
      confirmation: null,
      hint: 'Players with 1 life left are protected. You cannot take them out of the game.',
      eligibleCount,
      targets,
      lockedTargetName: null,
    };
  }

  return {
    mode: 'ready',
    reminder: MURDERER_ROLE_REMINDER,
    buttonLabel: 'Poison / Kill a player',
    buttonEnabled: true,
    statusBadge: `${eligibleCount} target${eligibleCount === 1 ? '' : 's'} on your hex`,
    confirmation: null,
    hint: 'Pick someone on your hex. The poison stays secret until next round.',
    eligibleCount,
    targets,
    lockedTargetName: null,
  };
}
