import { BleClient } from '../ble/BleClient';
import type { ConnectionState } from '../ble/types';
import { useNativeState } from './useNativeState';

const DISCONNECTED: ConnectionState = { phase: 'DISCONNECTED', attempt: 0 };

export const useConnectionState = (): ConnectionState =>
  useNativeState(
    DISCONNECTED,
    BleClient.connectionState,
    BleClient.onConnectionState,
  );
