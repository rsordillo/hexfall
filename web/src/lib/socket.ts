import { io, type Socket } from 'socket.io-client';

export const socket: Socket = io({
  autoConnect: true,
  transports: ['websocket', 'polling'],
  reconnection: true,
  reconnectionAttempts: Infinity,
  reconnectionDelay: 400,
  reconnectionDelayMax: 4000,
  timeout: 10000,
});

export function isDocumentHidden(): boolean {
  return typeof document !== 'undefined' && document.visibilityState === 'hidden';
}

/** Reconnect after Safari bfcache, tab freeze, or a socket that still looks connected. */
export function resyncSocket(options: { force?: boolean } = {}): void {
  if (isDocumentHidden()) return;
  if (!socket.connected || options.force) {
    if (socket.connected) socket.disconnect();
    socket.connect();
    return;
  }
}

export function bindSocketResync(onVisible: () => void): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return () => {};
  const handleVisible = () => {
    if (isDocumentHidden()) return;
    onVisible();
  };
  const handlePageShow = (event: PageTransitionEvent) => {
    if (event.persisted) resyncSocket({ force: true });
    handleVisible();
  };
  document.addEventListener('visibilitychange', handleVisible);
  window.addEventListener('pageshow', handlePageShow);
  window.addEventListener('focus', handleVisible);
  window.addEventListener('online', handleVisible);
  return () => {
    document.removeEventListener('visibilitychange', handleVisible);
    window.removeEventListener('pageshow', handlePageShow);
    window.removeEventListener('focus', handleVisible);
    window.removeEventListener('online', handleVisible);
  };
}
