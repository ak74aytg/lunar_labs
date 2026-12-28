import React from 'react';
import { Alert, PermissionsAndroid } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import App from '../App';
import type { AdapterStatus, GattService } from '../src/ble/types';

type Listener = (event: unknown) => void;
const mockListeners: Record<string, Set<Listener>> = {};
const mockEvent = (name: string) => (listener: Listener) => {
  (mockListeners[name] ??= new Set()).add(listener);
  return { remove: () => mockListeners[name].delete(listener) };
};
const mockNative = {
  getRequiredPermissions: jest.fn(() => ['android.permission.BLUETOOTH_SCAN']),
  getAdapterStatus: jest.fn(),
  getConnectionState: jest.fn(async () => ({
    phase: 'DISCONNECTED',
    attempt: 0,
  })),
  getServices: jest.fn(),
  startScan: jest.fn(async () => {}),
  stopScan: jest.fn(async () => {}),
  connect: jest.fn(async () => {}),
  disconnect: jest.fn(async () => {}),
  readCharacteristic: jest.fn(),
  subscribe: jest.fn(async () => {}),
  onAdapterStatus: mockEvent('adapter'),
  onDevices: mockEvent('devices'),
  onScanState: mockEvent('scan'),
  onConnectionState: mockEvent('connection'),
  onSubscriptionChange: mockEvent('subscription'),
  onNotification: mockEvent('notification'),
};
jest.mock('../src/ble/NativeLunarBle', () => ({
  __esModule: true,
  get default() {
    return mockNative;
  },
}));
const mockLog = {
  getStatus: jest.fn(async () => ({ recording: false, count: 1 })),
  getLatest: jest.fn(async () => [
    {
      id: 1,
      atMs: 0,
      kind: 'NOTIFICATION',
      characteristicId:
        '0000ae00-0000-1000-8000-00805f9b34fb#0/0000ae02-0000-1000-8000-00805f9b34fb#5',
      hex: '4c 44 00',
    },
  ]),
  setRecording: jest.fn(async () => {}),
  addNote: jest.fn(async () => {}),
  clear: jest.fn(async () => {}),
  share: jest.fn(async () => {}),
};
jest.mock('../src/protocol/NativeLunarObservations', () => ({
  __esModule: true,
  get default() {
    return mockLog;
  },
}));
jest.mock(
  'react-native-safe-area-context',
  () => require('react-native-safe-area-context/jest/mock').default,
);

const usable: AdapterStatus = {
  supported: true,
  enabled: true,
  permissionsGranted: true,
  locationServicesBlocking: false,
};
const battery: GattService = {
  id: 's',
  uuid: '0000180f-0000-1000-8000-00805f9b34fb',
  primary: true,
  characteristics: [
    {
      id: 'c',
      uuid: '12345678-0000-0000-0000-000000000000',
      properties: ['read', 'notify', 'write'],
      readable: true,
      subscribable: true,
      subscribed: false,
      descriptorUuids: [],
    },
  ],
};

let app: ReactTestRenderer.ReactTestRenderer;

const emit = (name: string, event: unknown) =>
  act(async () => mockListeners[name].forEach(listener => listener(event)));
const button = (name: string) =>
  app.root.find(n => n.props.label === name && !!n.props.onPress);
const press = (name: string) => act(async () => button(name).props.onPress());
const text = () =>
  app.root
    .findAll(n => typeof n.type === 'string')
    .flatMap(n => n.children.filter(child => typeof child === 'string'))
    .join('\n');

async function render(status: AdapterStatus) {
  mockNative.getAdapterStatus.mockResolvedValue(status);
  await act(async () => {
    app = ReactTestRenderer.create(<App />);
  });
}

async function renderConnected() {
  mockNative.getServices.mockResolvedValue([battery]);
  await render(usable);
  await emit('connection', {
    phase: 'READY',
    address: 'AA',
    name: 'Watch',
    attempt: 0,
  });
}

beforeEach(() => jest.clearAllMocks());
afterEach(() => act(async () => app.unmount()));

test('asks for permission before offering to scan', async () => {
  const request = jest
    .spyOn(PermissionsAndroid, 'requestMultiple')
    .mockResolvedValue({
      'android.permission.BLUETOOTH_SCAN': 'never_ask_again',
    } as never);
  await render({ ...usable, permissionsGranted: false });
  expect(text()).not.toContain('Scan for devices');

  await press('Allow access');
  expect(request).toHaveBeenCalledWith(['android.permission.BLUETOOTH_SCAN']);
  expect(button('Open app settings')).toBeTruthy();
});

test('lists discovered devices and connects to the chosen one', async () => {
  await render(usable);
  await press('Scan for devices');
  await emit('scan', { scanning: true });
  await emit('devices', {
    devices: [
      {
        address: 'AA',
        name: 'Watch',
        rssi: -60,
        serviceUuids: ['0000180f-0000-1000-8000-00805f9b34fb'],
        connectable: true,
        lastSeenMs: 1,
      },
    ],
  });
  expect(text()).toContain('Watch');
  expect(mockNative.connect).not.toHaveBeenCalled();

  await press('Connect to Watch');
  expect(mockNative.connect).toHaveBeenCalledWith('AA');
});

test('reads only on request and shows the raw value', async () => {
  mockNative.readCharacteristic.mockResolvedValue('01 ff');
  await renderConnected();
  expect(text()).toContain('Unknown characteristic');
  expect(mockNative.readCharacteristic).not.toHaveBeenCalled();

  await press('Read');
  expect(text()).toContain('01 ff');
});

test('subscribes only after the user agrees', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await renderConnected();
  await press('Receive notifications');
  expect(mockNative.subscribe).not.toHaveBeenCalled();

  await act(async () => alert.mock.calls[0][2]?.[1].onPress?.());
  expect(mockNative.subscribe).toHaveBeenCalledWith('c');
  await emit('subscription', { characteristicId: 'c', subscribed: true });
  expect(button('Stop notifications')).toBeTruthy();
});

test('returns to discovery with the reason when the connection is given up', async () => {
  await renderConnected();
  await emit('connection', {
    phase: 'DISCONNECTED',
    address: 'AA',
    attempt: 8,
    error: { code: 'CONNECTION_LOST', message: 'Connection lost' },
  });
  expect(text()).toContain('Find your watch');
  expect(text()).toContain('Connection lost');
});

test('records only when asked and shows raw packets', async () => {
  await renderConnected();
  await press('Observations');
  expect(mockLog.setRecording).not.toHaveBeenCalled();
  expect(text()).toContain('(unknown)');

  await act(async () =>
    app.root
      .find(
        n => n.props.accessibilityState?.expanded === false && n.props.onPress,
      )
      .props.onPress(),
  );
  expect(text()).toContain('LD.');
  await press('Start recording');
  expect(mockLog.setRecording).toHaveBeenCalledWith(true);

  await press('Back');
  expect(button('Read')).toBeTruthy();
});

test('deletes observations only after confirmation', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await render(usable);
  await press('Observations');
  await press('Delete all');
  expect(mockLog.clear).not.toHaveBeenCalled();
  const buttons = alert.mock.calls[alert.mock.calls.length - 1][2];
  await act(async () => buttons?.[1].onPress?.());
  expect(mockLog.clear).toHaveBeenCalled();
});
