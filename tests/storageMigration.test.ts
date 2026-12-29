import { describe, expect, it } from 'vitest';
import { migrateBrowserStorage } from '../web/src/lib/storageMigration.ts';

function memoryStorage(initial: Record<string, string> = {}): Storage {
  const data = new Map(Object.entries(initial));
  return {
    get length() { return data.size; },
    clear() { data.clear(); },
    getItem(key: string) { return data.has(key) ? data.get(key)! : null; },
    key(index: number) { return [...data.keys()][index] ?? null; },
    removeItem(key: string) { data.delete(key); },
    setItem(key: string, value: string) { data.set(key, String(value)); },
  };
}

describe('browser storage migration', () => {
  it('copies saved room, settings, and start flags onto the new keys', () => {
    const local = memoryStorage({
      'hexfall.playerToken': 'token-1',
      'hexfall.roomCode': 'ABCD',
      'hexfall.onboarded': '1',
      'hexfall.phone.music': '35',
    });
    const session = memoryStorage({
      'hexfall.host': '{"roomCode":"ABCD","hostToken":"host-1"}',
      'hexfall.start.game-1': '1',
    });

    migrateBrowserStorage(local, session);

    expect(local.getItem('hexpulsion.playerToken')).toBe('token-1');
    expect(local.getItem('hexpulsion.roomCode')).toBe('ABCD');
    expect(local.getItem('hexpulsion.onboarded')).toBe('1');
    expect(local.getItem('hexpulsion.phone.music')).toBe('35');
    expect(local.getItem('hexfall.playerToken')).toBeNull();
    expect(session.getItem('hexpulsion.host')).toContain('host-1');
    expect(session.getItem('hexpulsion.start.game-1')).toBe('1');
    expect(session.getItem('hexfall.host')).toBeNull();
  });

  it('does not overwrite a value already saved under the new key', () => {
    const local = memoryStorage({
      'hexfall.playerToken': 'old-token',
      'hexpulsion.playerToken': 'new-token',
    });
    migrateBrowserStorage(local, memoryStorage());
    expect(local.getItem('hexpulsion.playerToken')).toBe('new-token');
    expect(local.getItem('hexfall.playerToken')).toBeNull();
  });
});
