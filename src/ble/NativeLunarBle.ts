import type { CodegenTypes, TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

// Codegen turns this file into the Kotlin base class of LunarBleModule.
// Use it only through BleClient, which adds the precise types.

type AdapterStatus = {
  supported: boolean;
  enabled: boolean;
  permissionsGranted: boolean;
  locationServicesBlocking: boolean;
};

type ErrorInfo = {
  code: string;
  message: string;
};

type Device = {
  address: string;
  name?: string | null;
  rssi: CodegenTypes.Int32;
  serviceUuids: string[];
  connectable: boolean;
  lastSeenMs: CodegenTypes.Double;
};

type DevicesEvent = {
  devices: Device[];
};

type ConnectedDevice = {
  address: string;
  name?: string | null;
  connections: CodegenTypes.Int32;
  lastConnectedMs?: CodegenTypes.Double | null;
};

type ScanState = {
  scanning: boolean;
  stopReason?: string | null;
  error?: ErrorInfo | null;
};

type ConnectionState = {
  phase: string;
  address?: string | null;
  name?: string | null;
  attempt: CodegenTypes.Int32;
  retryInMs?: CodegenTypes.Double | null;
  error?: ErrorInfo | null;
};

type SubscriptionChange = {
  characteristicId: string;
  subscribed: boolean;
  error?: ErrorInfo | null;
};

type CharacteristicNotification = {
  characteristicId: string;
  hex: string;
  receivedAtMs: CodegenTypes.Double;
};

type Characteristic = {
  id: string;
  uuid: string;
  properties: string[];
  readable: boolean;
  subscribable: boolean;
  subscribed: boolean;
  descriptorUuids: string[];
};

type Service = {
  id: string;
  uuid: string;
  primary: boolean;
  characteristics: Characteristic[];
};

export interface Spec extends TurboModule {
  getRequiredPermissions(): string[];
  getAdapterStatus(): Promise<AdapterStatus>;
  requestEnableBluetooth(): Promise<void>;
  startScan(): Promise<void>;
  stopScan(): Promise<void>;
  connect(address: string): Promise<void>;
  getConnectedDevices(): Promise<ConnectedDevice[]>;
  forgetConnections(address: string): Promise<void>;
  disconnect(): Promise<void>;
  getConnectionState(): Promise<ConnectionState>;
  getServices(): Promise<Service[]>;
  readCharacteristic(characteristicId: string): Promise<string>;
  subscribe(characteristicId: string): Promise<void>;
  unsubscribe(characteristicId: string): Promise<void>;

  readonly onAdapterStatus: CodegenTypes.EventEmitter<AdapterStatus>;
  readonly onDevices: CodegenTypes.EventEmitter<DevicesEvent>;
  readonly onScanState: CodegenTypes.EventEmitter<ScanState>;
  readonly onConnectionState: CodegenTypes.EventEmitter<ConnectionState>;
  readonly onSubscriptionChange: CodegenTypes.EventEmitter<SubscriptionChange>;
  readonly onNotification: CodegenTypes.EventEmitter<CharacteristicNotification>;
}

export default TurboModuleRegistry.getEnforcing<Spec>('LunarBle');
