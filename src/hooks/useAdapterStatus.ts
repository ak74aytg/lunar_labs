import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { BleClient } from '../ble/BleClient';
import type { AdapterStatus } from '../ble/types';

export function useAdapterStatus() {
  const [status, setStatus] = useState<AdapterStatus | null>(null);

  const refresh = useCallback(async () => {
    setStatus(await BleClient.adapterStatus());
  }, []);

  useEffect(() => {
    refresh();
    const adapter = BleClient.onAdapterStatus(setStatus);
    // Permissions and location can change in system settings without any event.
    const app = AppState.addEventListener('change', state => {
      if (state === 'active') {
        refresh();
      }
    });
    return () => {
      adapter.remove();
      app.remove();
    };
  }, [refresh]);

  return { status, refresh };
}
