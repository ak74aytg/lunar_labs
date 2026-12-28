import { useEffect, useState } from 'react';
import { BleClient } from '../ble/BleClient';
import type { ConnectionState } from '../ble/types';

export function useConnectionState(): ConnectionState {
  const [state, setState] = useState<ConnectionState>({
    phase: 'DISCONNECTED',
    attempt: 0,
  });

  useEffect(() => {
    let eventSeen = false;
    const subscription = BleClient.onConnectionState(next => {
      eventSeen = true;
      setState(next);
    });
    // Events are newer than this snapshot, so never let it overwrite one.
    BleClient.connectionState().then(snapshot => {
      if (!eventSeen) {
        setState(snapshot);
      }
    });
    return () => {
      eventSeen = true;
      subscription.remove();
    };
  }, []);

  return state;
}
