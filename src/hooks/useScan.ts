import { useCallback, useEffect, useState } from 'react';
import { BleClient, errorMessage } from '../ble/BleClient';
import type { DiscoveredDevice, ScanState } from '../ble/types';

export function useScan() {
  const [devices, setDevices] = useState<Map<string, DiscoveredDevice>>(
    new Map(),
  );
  const [state, setState] = useState<ScanState>({ scanning: false });
  const [startError, setStartError] = useState<string | null>(null);

  useEffect(() => {
    const subscriptions = [
      BleClient.onDevices(changed =>
        setDevices(previous => {
          const next = new Map(previous);
          changed.forEach(device => next.set(device.address, device));
          return next;
        }),
      ),
      BleClient.onScanState(next => {
        // The native side forgets earlier devices when a new scan starts.
        if (next.scanning) {
          setDevices(new Map());
        }
        setState(next);
      }),
    ];
    return () => subscriptions.forEach(s => s.remove());
  }, []);

  const start = useCallback(async () => {
    setStartError(null);
    try {
      await BleClient.startScan();
    } catch (e) {
      setStartError(errorMessage(e));
    }
  }, []);

  return {
    devices: [...devices.values()],
    scanning: state.scanning,
    finished: !state.scanning && state.stopReason != null,
    error: startError ?? state.error?.message ?? null,
    start,
    stop: BleClient.stopScan,
  };
}
