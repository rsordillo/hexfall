import fs from 'node:fs';
import path from 'node:path';
import { GameRoom, type RoomSnapshot } from './game/stateMachine.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const SNAPSHOT_PATH = path.join(DATA_DIR, 'hexfall-snapshot.json');
const SNAPSHOT_TMP_PATH = `${SNAPSHOT_PATH}.tmp`;

function snapshotPayload(rooms: GameRoom[]): string {
  return JSON.stringify({
    savedAt: Date.now(),
    rooms: rooms.filter((r) => r.phase !== 'GAME_OVER').map((r) => r.toSnapshot()),
  });
}

export function saveSnapshots(rooms: GameRoom[]): void {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(SNAPSHOT_TMP_PATH, snapshotPayload(rooms), 'utf8');
    fs.renameSync(SNAPSHOT_TMP_PATH, SNAPSHOT_PATH);
  } catch (err) {
    console.warn('Failed to persist Hexfall snapshot', err);
  }
}

export async function saveSnapshotsAsync(rooms: GameRoom[]): Promise<void> {
  try {
    await fs.promises.mkdir(DATA_DIR, { recursive: true });
    await fs.promises.writeFile(SNAPSHOT_TMP_PATH, snapshotPayload(rooms), 'utf8');
    await fs.promises.rename(SNAPSHOT_TMP_PATH, SNAPSHOT_PATH);
  } catch (err) {
    console.warn('Failed to persist Hexfall snapshot', err);
  }
}

export function loadSnapshots(timerScale?: number): GameRoom[] {
  try {
    if (!fs.existsSync(SNAPSHOT_PATH)) return [];
    const raw = JSON.parse(fs.readFileSync(SNAPSHOT_PATH, 'utf8')) as { rooms?: RoomSnapshot[] };
    return (raw.rooms ?? []).map((snap) => GameRoom.fromSnapshot(snap, timerScale));
  } catch (err) {
    console.warn('Failed to load Hexfall snapshot', err);
    return [];
  }
}
