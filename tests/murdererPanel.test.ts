import { describe, expect, it } from 'vitest';
import { murdererPanelModel, MURDERER_ROLE_REMINDER } from '../shared/murdererAction.ts';
import type { PublicHex, PublicPlayer } from '../shared/types.ts';

const map: PublicHex[] = [
  { q: 0, r: 0, ring: 0, revealed: true, collapsed: false, warning: false, cracking: false, tile: 'wood', label: 'C', mysteryAvailable: false },
];

function person(id: string, name: string, lives: number, q = 0, r = 0): PublicPlayer {
  return {
    id,
    name,
    avatar: { type: 'emoji', value: '🦊' },
    lives,
    shields: 0,
    isAlive: true,
    connected: true,
    q,
    r,
  };
}

const murderer = person('m', 'Mara', 3);
const blair = person('b', 'Blair', 3);
const casey = person('c', 'Casey', 1);

describe('Murderer phone panel model', () => {
  it('never builds a panel for a Survivor', () => {
    expect(murdererPanelModel({
      role: 'SURVIVOR',
      alive: true,
      phase: 'ENCOUNTER_DECISION',
      round: 1,
      me: blair,
      players: [murderer, blair],
      map,
      submittedPoison: false,
      poisonLockedTarget: null,
      poisonCooldownUntilRound: undefined,
    })).toBeNull();
  });

  it('shows a ready strike button when an eligible player shares the hex', () => {
    const model = murdererPanelModel({
      role: 'MURDERER',
      alive: true,
      phase: 'ENCOUNTER_DECISION',
      round: 1,
      me: murderer,
      players: [murderer, blair],
      map,
      submittedPoison: false,
      poisonLockedTarget: null,
      poisonCooldownUntilRound: 1,
    });
    expect(model?.mode).toBe('ready');
    expect(model?.buttonEnabled).toBe(true);
    expect(model?.buttonLabel).toBe('Poison / Kill a player');
    expect(model?.eligibleCount).toBe(1);
    expect(model?.reminder).toBe(MURDERER_ROLE_REMINDER);
    expect(model?.hint).toMatch(/secret until next round/);
  });

  it('locks the button when nobody else is on the hex', () => {
    const model = murdererPanelModel({
      role: 'MURDERER',
      alive: true,
      phase: 'ENCOUNTER_DECISION',
      round: 1,
      me: murderer,
      players: [murderer, person('b', 'Blair', 3, 1, 0)],
      map,
      submittedPoison: false,
      poisonLockedTarget: null,
      poisonCooldownUntilRound: 1,
    });
    expect(model?.mode).toBe('no-targets');
    expect(model?.buttonEnabled).toBe(false);
    expect(model?.hint).toMatch(/Move onto a hex with another player/);
  });

  it('marks 1-life players as protected in the picker', () => {
    const model = murdererPanelModel({
      role: 'MURDERER',
      alive: true,
      phase: 'ENCOUNTER_DECISION',
      round: 1,
      me: murderer,
      players: [murderer, casey],
      map,
      submittedPoison: false,
      poisonLockedTarget: null,
      poisonCooldownUntilRound: 1,
    });
    expect(model?.mode).toBe('protected-only');
    expect(model?.targets[0]?.protected).toBe(true);
    expect(model?.hint).toMatch(/1 life left/);
  });

  it('confirms a locked poison and explains the delayed announcement', () => {
    const model = murdererPanelModel({
      role: 'MURDERER',
      alive: true,
      phase: 'ENCOUNTER_DECISION',
      round: 1,
      me: murderer,
      players: [murderer, blair],
      map,
      submittedPoison: true,
      poisonLockedTarget: { id: 'b', name: 'Blair' },
      poisonCooldownUntilRound: 1,
    });
    expect(model?.mode).toBe('poisoned');
    expect(model?.statusBadge).toBe('Poisoned');
    expect(model?.confirmation).toMatch(/Poisoned Blair/);
    expect(model?.confirmation).toMatch(/next round/);
    expect(model?.hint).toMatch(/Nothing is announced this round/);
  });

  it('explains the wrong phase before encounters', () => {
    const model = murdererPanelModel({
      role: 'MURDERER',
      alive: true,
      phase: 'MOVEMENT',
      round: 1,
      me: murderer,
      players: [murderer, blair],
      map,
      submittedPoison: false,
      poisonLockedTarget: null,
      poisonCooldownUntilRound: 1,
    });
    expect(model?.mode).toBe('wrong-phase');
    expect(model?.buttonEnabled).toBe(false);
    expect(model?.hint).toMatch(/Available after moving onto a shared hex/);
  });
});
