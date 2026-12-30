import type { EventSubscription } from 'react-native';
import NativeLunarBle from './NativeLunarBle';
import type {
  AdapterStatus,
  ConnectedDevice,
  CharacteristicNotification,
  ConnectionState,
  DiscoveredDevice,
  GattService,
  ScanState,
  SubscriptionChange,
} from './types';

/** The only doorway from the UI to Bluetooth. Contains no React code. */
export const BleClient = {
  requiredPermissions: (): string[] => NativeLunarBle.getRequiredPermissions(),
  adapterStatus: (): Promise<AdapterStatus> =>
    NativeLunarBle.getAdapterStatus(),
  requestEnableBluetooth: () => NativeLunarBle.requestEnableBluetooth(),
  startScan: () => NativeLunarBle.startScan(),
  stopScan: () => NativeLunarBle.stopScan(),
  /** Takes a device from the latest scan, or one of [connectedDevices]. */
  connect: (address: string) => NativeLunarBle.connect(address),
  /** Devices used before, starting with the one connected most often. */
  connectedDevices: (): Promise<ConnectedDevice[]> =>
    NativeLunarBle.getConnectedDevices(),
  /** Takes a device off that list. Its pairing and measurements are kept. */
  forgetConnections: (address: string) =>
    NativeLunarBle.forgetConnections(address),
  disconnect: () => NativeLunarBle.disconnect(),
  connectionState: () =>
    NativeLunarBle.getConnectionState() as Promise<ConnectionState>,
  services: (): Promise<GattService[]> => NativeLunarBle.getServices(),
  /** Resolves to the raw value as hexadecimal. */
  read: (characteristicId: string) =>
    NativeLunarBle.readCharacteristic(characteristicId),
  /** Ask the user before calling this. */
  subscribe: (characteristicId: string) =>
    NativeLunarBle.subscribe(characteristicId),
  unsubscribe: (characteristicId: string) =>
    NativeLunarBle.unsubscribe(characteristicId),

  onAdapterStatus: (
    listener: (status: AdapterStatus) => void,
  ): EventSubscription => NativeLunarBle.onAdapterStatus(listener),
  onDevices: (
    listener: (devices: DiscoveredDevice[]) => void,
  ): EventSubscription =>
    NativeLunarBle.onDevices(event => listener(event.devices)),
  onScanState: (listener: (state: ScanState) => void): EventSubscription =>
    NativeLunarBle.onScanState(state => listener(state as ScanState)),
  onConnectionState: (
    listener: (state: ConnectionState) => void,
  ): EventSubscription =>
    NativeLunarBle.onConnectionState(state =>
      listener(state as ConnectionState),
    ),
  onSubscriptionChange: (
    listener: (change: SubscriptionChange) => void,
  ): EventSubscription => NativeLunarBle.onSubscriptionChange(listener),
  onNotification: (
    listener: (notification: CharacteristicNotification) => void,
  ): EventSubscription => NativeLunarBle.onNotification(listener),
};

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
