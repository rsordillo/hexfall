const LOCAL_KEYS: Array<[string, string]> = [
  ['hexfall.playerToken', 'hexpulsion.playerToken'],
  ['hexfall.roomCode', 'hexpulsion.roomCode'],
  ['hexfall.onboarded', 'hexpulsion.onboarded'],
  ['hexfall.playerStats', 'hexpulsion.playerStats'],
  ['hexfall.host.muted', 'hexpulsion.host.muted'],
  ['hexfall.phone.muted', 'hexpulsion.phone.muted'],
  ['hexfall.host.music', 'hexpulsion.host.music'],
  ['hexfall.phone.music', 'hexpulsion.phone.music'],
  ['hexfall.host.sfx', 'hexpulsion.host.sfx'],
  ['hexfall.phone.sfx', 'hexpulsion.phone.sfx'],
];

const SESSION_KEYS: Array<[string, string]> = [
  ['hexfall.host', 'hexpulsion.host'],
  ['hexfall.hostCreateRequest', 'hexpulsion.hostCreateRequest'],
];

function migratePairs(store: Storage, pairs: Array<[string, string]>): void {
  for (const [from, to] of pairs) {
    const value = store.getItem(from);
    if (value == null) continue;
    if (store.getItem(to) == null) store.setItem(to, value);
    store.removeItem(from);
  }
}

function migratePrefixedKeys(store: Storage, fromPrefix: string, toPrefix: string): void {
  const keys: string[] = [];
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i);
    if (key?.startsWith(fromPrefix)) keys.push(key);
  }
  for (const from of keys) {
    const to = toPrefix + from.slice(fromPrefix.length);
    const value = store.getItem(from);
    if (value == null) continue;
    if (store.getItem(to) == null) store.setItem(to, value);
    store.removeItem(from);
  }
}

export function migrateBrowserStorage(
  local: Storage | undefined = globalThis.localStorage,
  session: Storage | undefined = globalThis.sessionStorage,
): void {
  try {
    if (local) {
      migratePairs(local, LOCAL_KEYS);
      migratePrefixedKeys(local, 'hexfall.start.', 'hexpulsion.start.');
    }
    if (session) {
      migratePairs(session, SESSION_KEYS);
      migratePrefixedKeys(session, 'hexfall.start.', 'hexpulsion.start.');
    }
  } catch {
    // Private mode or blocked storage should not stop the app from loading.
  }
}
