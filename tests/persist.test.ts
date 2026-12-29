import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GameRoom } from '../server/src/game/stateMachine.ts';
import { flushSnapshots, loadSnapshots, queueSnapshots } from '../server/src/persist.ts';

const photo = `data:image/jpeg;base64,${Buffer.alloc(20_000, 7).toString('base64')}`;

function photoRoom(code = 'SNAP') {
  const room = new GameRoom({ roomCode: code, seed: 4 });
  const alex = room.addPlayer('Alex', { type: 'photo', dataUrl: photo }, '19-35');
  room.addPlayer('Blair', { type: 'emoji', value: '🐻' }, '19-35');
  room.damageFeed.push({
    id: 'duel', kind: 'duel', text: 'Alex duelled',
    duel: { sides: [{ playerId: alex.id, name: 'Alex', avatar: alex.avatar, outcome: 'win', livesLost: 0 }] },
  } as never);
  return room;
}

describe('snapshot persistence', () => {
  let dir: string;
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hexpulsion-persist-')); });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  it('stores each photo once outside the snapshot and restores every copy on load', async () => {
    queueSnapshots(() => [photoRoom()], dir);
    await flushSnapshots();
    const snapshot = fs.readFileSync(path.join(dir, 'hexpulsion-snapshot.json'), 'utf8');
    expect(snapshot).not.toContain(photo.slice(30, 200));
    expect(snapshot.length).toBeLessThan(20_000);
    expect(fs.readdirSync(path.join(dir, 'avatars'))).toHaveLength(1);

    const [restored] = loadSnapshots(undefined, dir);
    expect(restored!.players[0]!.avatar).toEqual({ type: 'photo', dataUrl: photo });
    expect((restored!.damageFeed[0] as never as { duel: { sides: { avatar: unknown }[] } }).duel.sides[0]!.avatar)
      .toEqual({ type: 'photo', dataUrl: photo });
  });

  it('falls back to an emoji when a stored photo is missing', async () => {
    queueSnapshots(() => [photoRoom()], dir);
    await flushSnapshots();
    fs.rmSync(path.join(dir, 'avatars'), { recursive: true });
    const [restored] = loadSnapshots(undefined, dir);
    expect(restored!.players[0]!.avatar.type).toBe('emoji');
  });

  it('coalesces overlapping saves into the latest state and prunes photos no room uses', async () => {
    let rooms = [photoRoom('ONE')];
    for (let i = 0; i < 20; i++) queueSnapshots(() => rooms, dir);
    rooms = [new GameRoom({ roomCode: 'TWO', seed: 1 })];
    queueSnapshots(() => rooms, dir);
    await flushSnapshots();
    expect(loadSnapshots(undefined, dir).map((room) => room.roomCode)).toEqual(['TWO']);
    expect(fs.readdirSync(path.join(dir, 'avatars'))).toHaveLength(0);
    expect(fs.readdirSync(dir).filter((file) => file.endsWith('.tmp'))).toHaveLength(0);
    expect(fs.readdirSync(path.join(dir, 'avatars')).filter((file) => file.endsWith('.tmp'))).toHaveLength(0);
  });

  it('clears temp files left by a crashed save when the server starts', async () => {
    queueSnapshots(() => [photoRoom()], dir);
    await flushSnapshots();
    fs.writeFileSync(path.join(dir, 'hexpulsion-snapshot.json.1.1.tmp'), 'partial');
    fs.writeFileSync(path.join(dir, 'avatars', 'abc.1.2.tmp'), 'partial');
    expect(loadSnapshots(undefined, dir)).toHaveLength(1);
    expect(fs.readdirSync(dir).filter((file) => file.endsWith('.tmp'))).toHaveLength(0);
    expect(fs.readdirSync(path.join(dir, 'avatars')).filter((file) => file.endsWith('.tmp'))).toHaveLength(0);
  });

  it('still loads a snapshot saved under the previous file name', () => {
    const legacy = { savedAt: Date.now(), rooms: [photoRoom().toSnapshot()] };
    fs.writeFileSync(path.join(dir, 'hexfall-snapshot.json'), JSON.stringify(legacy));
    expect(loadSnapshots(undefined, dir)[0]!.players[0]!.avatar).toEqual({ type: 'photo', dataUrl: photo });
  });

  it('still loads snapshots written before photos were split out', () => {
    const legacy = { savedAt: Date.now(), rooms: [photoRoom().toSnapshot()] };
    fs.writeFileSync(path.join(dir, 'hexpulsion-snapshot.json'), JSON.stringify(legacy));
    expect(loadSnapshots(undefined, dir)[0]!.players[0]!.avatar).toEqual({ type: 'photo', dataUrl: photo });
  });

  it('still restores rooms when a leftover temp entry cannot be removed', async () => {
    queueSnapshots(() => [photoRoom()], dir);
    await flushSnapshots();
    fs.mkdirSync(path.join(dir, 'stuck.tmp', 'inner'), { recursive: true });
    const [restored] = loadSnapshots(undefined, dir);
    expect(restored!.players[0]!.avatar).toEqual({ type: 'photo', dataUrl: photo });
  });
});
