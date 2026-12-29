import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { GameRoom, type RoomSnapshot } from './game/stateMachine.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const SNAPSHOT_FILE = 'hexpulsion-snapshot.json';
const LEGACY_SNAPSHOT_FILE = 'hexfall-snapshot.json';
const AVATAR_REF = 'hexpulsion-avatar:';
const LEGACY_AVATAR_REF = 'hexfall-avatar:';
const missingPhoto = () => ({ type: 'emoji', value: '🙂' });

// Photo strings are reused by reference, so this cache costs one hash per photo, not one per save.
const avatarRefs = new WeakMap<object, string>();
let tmpSeq = 0;

function refFor(avatar: object, dataUrl: string): string {
  let ref = avatarRefs.get(avatar);
  if (!ref) {
    ref = createHash('sha256').update(dataUrl).digest('hex');
    avatarRefs.set(avatar, ref);
  }
  return ref;
}

async function writeSnapshot(rooms: GameRoom[], dir: string): Promise<void> {
  const avatarDir = path.join(dir, 'avatars');
  const photos = new Map<string, string>();
  const payload = JSON.stringify({
    savedAt: Date.now(),
    rooms: rooms.filter((r) => r.phase !== 'GAME_OVER').map((r) => r.toSnapshot()),
  }, function replacer(key, value) {
    if (key === 'dataUrl' && typeof value === 'string' && value.startsWith('data:')) {
      const ref = refFor(this as object, value);
      photos.set(ref, value);
      return AVATAR_REF + ref;
    }
    return value;
  });
  await fs.promises.mkdir(avatarDir, { recursive: true });
  const stored = new Set(await fs.promises.readdir(avatarDir));
  for (const [ref, dataUrl] of photos) {
    if (!stored.has(ref)) await writeAtomic(path.join(avatarDir, ref), dataUrl);
  }
  await writeAtomic(path.join(dir, SNAPSHOT_FILE), payload);
  for (const file of stored) {
    if (!photos.has(file) && !file.endsWith('.tmp')) await fs.promises.rm(path.join(avatarDir, file), { force: true });
  }
}

async function writeAtomic(file: string, data: string): Promise<void> {
  const tmp = `${file}.${process.pid}.${++tmpSeq}.tmp`;
  try {
    await fs.promises.writeFile(tmp, data, 'utf8');
    await fs.promises.rename(tmp, file);
  } catch (err) {
    await fs.promises.rm(tmp, { force: true });
    throw err;
  }
}

// Best effort only: a cleanup failure must never stop saved rooms from loading.
function clearStaleTemps(dir: string): void {
  for (const folder of [dir, path.join(dir, 'avatars')]) {
    try {
      for (const file of fs.readdirSync(folder)) {
        if (!file.endsWith('.tmp')) continue;
        try {
          fs.rmSync(path.join(folder, file), { force: true });
        } catch (err) {
          console.warn('Could not remove stale Hexpulsion temp file', file, err);
        }
      }
    } catch {
      // Folder missing or unreadable; nothing to sweep.
    }
  }
}

let pending: { rooms: () => GameRoom[]; dir: string } | null = null;
let writing: Promise<void> | null = null;

/** Saves off the hot path; calls made while a write is running collapse into one follow-up write of the latest state. */
export function queueSnapshots(rooms: () => GameRoom[], dir = DATA_DIR): void {
  pending = { rooms, dir };
  writing ??= (async () => {
    while (pending) {
      const job = pending;
      pending = null;
      try {
        await writeSnapshot(job.rooms(), job.dir);
      } catch (err) {
        console.warn('Failed to persist Hexpulsion snapshot', err);
      }
    }
    writing = null;
  })();
}

export async function flushSnapshots(): Promise<void> {
  while (writing) await writing;
}

export function loadSnapshots(timerScale?: number, dir = DATA_DIR): GameRoom[] {
  try {
    clearStaleTemps(dir);
    const current = path.join(dir, SNAPSHOT_FILE);
    const legacy = path.join(dir, LEGACY_SNAPSHOT_FILE);
    const file = fs.existsSync(current) ? current : legacy;
    if (!fs.existsSync(file)) return [];
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'), (_key, value) => {
      if (typeof value?.dataUrl !== 'string') return value;
      const prefix = value.dataUrl.startsWith(AVATAR_REF)
        ? AVATAR_REF
        : value.dataUrl.startsWith(LEGACY_AVATAR_REF)
          ? LEGACY_AVATAR_REF
          : null;
      if (!prefix) return value;
      const ref = value.dataUrl.slice(prefix.length);
      if (!/^[a-f0-9]{64}$/.test(ref)) return missingPhoto();
      try {
        return { ...value, dataUrl: fs.readFileSync(path.join(dir, 'avatars', ref), 'utf8') };
      } catch {
        return missingPhoto();
      }
    }) as { rooms?: RoomSnapshot[] };
    return (raw.rooms ?? []).map((snap) => GameRoom.fromSnapshot(snap, timerScale));
  } catch (err) {
    console.warn('Failed to load Hexpulsion snapshot', err);
    return [];
  }
}
