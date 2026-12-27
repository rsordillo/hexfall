import { useEffect, useRef, useState } from 'react';
import type { StateSyncPayload } from '@shared/types';
import { socket } from './socket';

export function useUnlockOnError(unlock: () => void) {
  const latest = useRef(unlock);
  latest.current = unlock;
  useEffect(() => {
    const onError = () => latest.current();
    socket.on('room:error', onError);
    return () => {
      socket.off('room:error', onError);
    };
  }, []);
}

/** After a drop, unlock a pending tap if the next authoritative sync did not confirm it. */
export function useUnlockUnconfirmed(confirmed: boolean, unlock: () => void) {
  const confirmedRef = useRef(confirmed);
  confirmedRef.current = confirmed;
  const unlockRef = useRef(unlock);
  unlockRef.current = unlock;
  const awaitingSync = useRef(false);
  const [reconnectSync, setReconnectSync] = useState(0);

  useUnlockOnError(() => {
    if (!confirmedRef.current) unlockRef.current();
  });

  useEffect(() => {
    if (confirmed) unlockRef.current();
  }, [confirmed]);

  useEffect(() => {
    const onDisconnect = () => {
      awaitingSync.current = true;
    };
    const onSync = (_payload: StateSyncPayload) => {
      if (!awaitingSync.current) return;
      awaitingSync.current = false;
      setReconnectSync((value) => value + 1);
    };
    socket.on('disconnect', onDisconnect);
    socket.on('state:sync', onSync);
    return () => {
      socket.off('disconnect', onDisconnect);
      socket.off('state:sync', onSync);
    };
  }, []);

  useEffect(() => {
    if (reconnectSync === 0) return;
    if (!confirmed) unlockRef.current();
  }, [reconnectSync, confirmed]);
}
