export type BleError = { code: string; message: string };

export type AdapterStatus = {
  supported: boolean;
  enabled: boolean;
  permissionsGranted: boolean;
  /** Android 11 and older cannot find devices while location is off. */
  locationServicesBlocking: boolean;
};

export type DiscoveredDevice = {
  address: string;
  name?: string | null;
  rssi: number;
  serviceUuids: string[];
  connectable: boolean;
  lastSeenMs: number;
};

/** A device this app was connected to before. */
export type ConnectedDevice = {
  address: string;
  name?: string | null;
  connections: number;
  /** Missing for a watch paired before the app started to count. */
  lastConnectedMs?: number | null;
};

export type ScanState = {
  scanning: boolean;
  stopReason?:
    | 'USER'
    | 'TIMEOUT'
    | 'CONNECTING'
    | 'BLUETOOTH_OFF'
    | 'FAILED'
    | null;
  error?: BleError | null;
};

export type ConnectionPhase =
  | 'DISCONNECTED'
  | 'CONNECTING'
  | 'DISCOVERING_SERVICES'
  | 'READY'
  | 'RECONNECTING'
  | 'WAITING_FOR_BLUETOOTH'
  | 'DISCONNECTING';

export type ConnectionState = {
  phase: ConnectionPhase;
  address?: string | null;
  name?: string | null;
  attempt: number;
  retryInMs?: number | null;
  error?: BleError | null;
};

export type GattCharacteristic = {
  /** Opaque handle: UUIDs are not unique within a device. */
  id: string;
  uuid: string;
  properties: string[];
  readable: boolean;
  subscribable: boolean;
  subscribed: boolean;
  descriptorUuids: string[];
};

export type GattService = {
  id: string;
  uuid: string;
  primary: boolean;
  characteristics: GattCharacteristic[];
};

export type SubscriptionChange = {
  characteristicId: string;
  subscribed: boolean;
  error?: BleError | null;
};

export type CharacteristicNotification = {
  characteristicId: string;
  hex: string;
  receivedAtMs: number;
};
