import React from 'react';
import { Alert, BackHandler, PermissionsAndroid } from 'react-native';
import ReactTestRenderer, { act } from 'react-test-renderer';
import App from '../App';
import type {
  AdapterStatus,
  ConnectedDevice,
  GattService,
} from '../src/ble/types';
import { DeviceScreen } from '../src/screens/DeviceScreen';
import { knownStepGoal } from '../src/watch/stepGoal';
import type { Alarm, Faces, Timeline, WatchState } from '../src/watch/types';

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
  getConnectedDevices: jest.fn(async (): Promise<ConnectedDevice[]> => []),
  forgetConnections: jest.fn(async () => {}),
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
const mockNoWatch: WatchState = {
  supported: false,
  phase: 'OFFLINE',
  paired: false,
  canBeFound: false,
  hasRecordsAndSettings: false,
  schedules: [],
  ringing: false,
};
const mockCommands = {
  pair: jest.fn(async () => {}),
  logIn: jest.fn(async () => {}),
  forget: jest.fn(async () => {}),
  refresh: jest.fn(async () => {}),
  findWatch: jest.fn(async () => {}),
  getFaces: jest.fn(async (): Promise<Faces> => ({ current: 1, ids: [1, 7] })),
  setFace: jest.fn(
    async (current: number): Promise<Faces> => ({ current, ids: [1, 7] }),
  ),
  stopRinging: jest.fn(async () => {}),
  copyMeasurements: jest.fn(async () => ({ received: 49, added: 2 })),
  getStepGoal: jest.fn(async () => 8000),
  setStepGoal: jest.fn(async () => {}),
  getHour12: jest.fn(async () => false),
  setHour12: jest.fn(async () => {}),
  getProfile: jest.fn(async () => {
    throw new Error('The watch did not report this setting');
  }),
  setProfile: jest.fn(async () => {}),
  getSchedule: jest.fn(async () => ({
    enabled: false,
    startMinute: 540,
    endMinute: 1320,
    interval: 60,
    days: [0, 1],
  })),
  setSchedule: jest.fn(async () => {}),
  getAlarms: jest.fn(async (): Promise<Alarm[]> => []),
  saveAlarm: jest.fn(async () => {}),
  deleteAlarm: jest.fn(async () => {}),
};
const mockHours = Array.from({ length: 24 }, (_, hour) =>
  hour === 9 ? 2000 : hour === 18 ? 500 : 0,
);
const mockWatch = {
  ...mockCommands,
  getState: jest.fn(async () => mockNoWatch),
  getDay: jest.fn(async (daysAgo: number) => ({
    date: `2026-12-${String(29 - daysAgo).padStart(2, '0')}`,
    steps: daysAgo === 0 ? 2500 : null,
    distanceMeters: daysAgo === 0 ? 1700 : null,
    kilocalories: daysAgo === 0 ? 90 : null,
  })),
  getTimeline: jest.fn(
    async (daysAgo: number): Promise<Timeline> => ({
      steps: daysAgo === 0 ? mockHours : null,
      heartRate: [],
      bloodOxygen: [],
      hrv: [],
      stress: [],
      sleep: [],
    }),
  ),
  onState: mockEvent('watch'),
};
jest.mock('../src/watch/NativeLunarWatch', () => ({
  __esModule: true,
  get default() {
    return mockWatch;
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
const toggle = (name: string, on: boolean) =>
  act(async () =>
    app.root
      .findAll(n => n.props.label === name && !!n.props.onChange)[0]
      .props.onChange(on),
  );
const enter = (name: string, value: string) =>
  act(async () =>
    app.root
      .findAll(n => n.props.label === name && !!n.props.onChangeText)[0]
      .props.onChangeText(value),
  );
const shown = (name: string): string =>
  app.root.findAll(n => n.props.label === name && !!n.props.onChangeText)[0]
    .props.value;
const openTab = (name: string) =>
  act(async () =>
    app.root
      .findAll(
        n =>
          n.props.accessibilityRole === 'tab' &&
          n.props.accessibilityLabel === name &&
          !!n.props.onPress,
      )[0]
      .props.onPress(),
  );
/** Something that can be chosen, by the start of what a screen reader says. */
const choose = (role: string, name: string) =>
  act(async () =>
    app.root
      .findAll(
        n =>
          n.props.accessibilityRole === role &&
          !!n.props.accessibilityLabel?.startsWith(name) &&
          !!n.props.onPress,
      )[0]
      .props.onPress(),
  );
/** Gives every chart a width, which only a real screen does. */
const layOut = () =>
  act(async () =>
    app.root
      .findAll(n => typeof n.type === 'string' && !!n.props.onLayout)
      .forEach(n =>
        n.props.onLayout({
          nativeEvent: { layout: { width: 360, height: 200 } },
          persist: () => {},
        }),
      ),
  );
const chart = (label: string) =>
  app.root.findAll(
    n =>
      n.props.accessibilityRole === 'adjustable' &&
      n.props.accessibilityLabel === label,
  )[0];
const step = (label: string, actionName: 'increment' | 'decrement') =>
  act(async () =>
    chart(label).props.onAccessibilityAction({ nativeEvent: { actionName } }),
  );
const chartText = (label: string) =>
  chart(label).props.accessibilityValue.text as string;
const text = () =>
  app.root
    .findAll(n => typeof n.type === 'string')
    .flatMap(n => n.children.filter(child => typeof child === 'string'))
    .join('\n');

/** Starts on the tab of the watch, as most tests are about it. */
async function render(status: AdapterStatus) {
  mockNative.getAdapterStatus.mockResolvedValue(status);
  await act(async () => {
    app = ReactTestRenderer.create(<App />);
  });
  await openTab('Watch');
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

const ready: WatchState = {
  supported: true,
  phase: 'READY',
  paired: true,
  battery: 87,
  firmware: '1.0.12',
  canBeFound: true,
  hasRecordsAndSettings: true,
  schedules: ['MOVE_REMINDER'],
  ringing: false,
};

async function renderWatch(state: WatchState) {
  mockWatch.getState.mockResolvedValueOnce(state);
  await renderConnected();
}

let alert: jest.SpyInstance;
const agree = () =>
  act(async () =>
    alert.mock.calls[alert.mock.calls.length - 1][2][1].onPress(),
  );

beforeEach(() => {
  jest.clearAllMocks();
  knownStepGoal.set(null);
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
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

test('connects to a watch used before without a scan', async () => {
  const sigma = {
    address: 'BB',
    name: 'Wave Sigma 3',
    connections: 3,
    lastConnectedMs: 0,
  };
  mockNative.getConnectedDevices.mockResolvedValueOnce([
    { ...sigma, address: 'AA', name: 'Lunar', connections: 9 },
    sigma,
  ]);
  await render(usable);
  expect(text()).toContain('Most connected');
  expect(text().indexOf('Lunar')).toBeLessThan(text().indexOf('Wave Sigma 3'));

  await choose('button', 'Wave Sigma 3');
  expect(mockNative.startScan).not.toHaveBeenCalled();
  expect(mockNative.connect).toHaveBeenCalledWith('BB');

  await choose('button', 'Remove Lunar');
  expect(mockNative.forgetConnections).not.toHaveBeenCalled();
  mockNative.getConnectedDevices.mockResolvedValueOnce([sigma]);
  await agree();
  expect(mockNative.forgetConnections).toHaveBeenCalledWith('AA');
  expect(text()).not.toContain('Lunar');
});

test('says so when a device lacks the functions of a watch', async () => {
  await renderConnected();
  expect(text()).toContain('Watch functions not available');
});

test('does not show the goal of another watch', async () => {
  await renderWatch(ready);
  await act(async () => knownStepGoal.set(8000));
  await emit('connection', {
    phase: 'DISCONNECTED',
    address: 'AA',
    attempt: 0,
  });
  expect(knownStepGoal.get()).toBe(8000);
  await emit('connection', { phase: 'CONNECTING', address: 'BB', attempt: 0 });
  expect(knownStepGoal.get()).toBeNull();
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
  await renderConnected();
  await press('Receive notifications');
  expect(mockNative.subscribe).not.toHaveBeenCalled();

  await agree();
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
  await render(usable);
  await press('Observations');
  await press('Delete all');
  expect(mockLog.clear).not.toHaveBeenCalled();
  await agree();
  expect(mockLog.clear).toHaveBeenCalled();
});

test('recognizes a watch, but sends nothing until asked', async () => {
  await renderWatch({
    ...mockNoWatch,
    supported: true,
    phase: 'IDLE',
  });
  expect(text()).toContain('Not paired with this app');
  Object.values(mockCommands).forEach(command =>
    expect(command).not.toHaveBeenCalled(),
  );
});

test('an old snapshot never replaces newer events', async () => {
  let answer: (state: WatchState) => void = () => {};
  mockWatch.getState.mockReturnValueOnce(
    new Promise(resolve => (answer = resolve)),
  );
  await renderConnected();
  await emit('watch', ready);
  await act(async () => answer(mockNoWatch));
  expect(text()).toContain('Logged in');
});

test('pairs only after the user agrees', async () => {
  const idle: WatchState = { ...mockNoWatch, supported: true, phase: 'IDLE' };
  await renderWatch(idle);
  await press('Pair');
  expect(mockWatch.pair).not.toHaveBeenCalled();
  await agree();
  expect(mockWatch.pair).toHaveBeenCalled();

  await emit('watch', { ...idle, phase: 'PAIRING' });
  expect(button('Pair').props.disabled).toBe(true);
  await emit('watch', { ...idle, error: 'The pairing was declined' });
  expect(text()).toContain('The pairing was declined');
  await emit('watch', ready);
  expect(text()).toContain('Logged in');
  expect(button('Find watch')).toBeTruthy();
});

test('shows stored measurements without a connection', async () => {
  await render({ ...usable, enabled: false });
  await openTab('Today');
  expect(text()).toContain((2500).toLocaleString());
  expect(text()).toContain('1.7');
  expect(() => button('Copy measurements')).toThrow();

  await choose('radio', 'Yesterday');
  expect(mockWatch.getTimeline).toHaveBeenLastCalledWith(1);
  expect(text()).toContain('no measurements of this day');
  await press('Go to today');
  expect(text()).toContain((2500).toLocaleString());

  await press('Week before');
  expect(mockWatch.getTimeline).toHaveBeenLastCalledWith(7);
});

test('steps through the hours of a day', async () => {
  mockWatch.getTimeline.mockResolvedValueOnce({
    steps: mockHours,
    heartRate: [
      { minute: 545, value: 80 },
      { minute: 590, value: 90 },
    ],
    bloodOxygen: [],
    hrv: [],
    stress: [],
    sleep: [{ kind: 'DEEP', startMinute: -30, endMinute: 90 }],
  });
  await render(usable);
  const dial = 'Steps and sleep by hour';
  expect(chartText(dial)).toContain('Whole day, 2,500 steps');

  await step(dial, 'increment');
  expect(chartText(dial)).toBe('00:00 to 00:59, 0 steps, 60 min asleep');
  for (let hour = 1; hour <= 9; hour++) {
    await step(dial, 'increment');
  }
  expect(chartText(dial)).toBe('09:00 to 09:59, 2,000 steps, 85 bpm');
});

test('asks the watch for the goal only when told to', async () => {
  await renderWatch(ready);
  expect(mockWatch.getStepGoal).not.toHaveBeenCalled();
  await openTab('Today');
  await press('Show my step goal');
  expect(text()).toContain('31 % of your goal of 8,000 steps');
});

test('compares days, and opens one of them', async () => {
  await render(usable);
  await openTab('Trends');
  await layOut();
  const steps = 'Steps by day';
  expect(chartText(steps)).toBe('Average of 1 day: 2,500 steps');
  await step(steps, 'decrement');
  expect(chartText(steps)).toBe('Today: 2,500 steps');
  await step(steps, 'decrement');
  expect(chartText(steps)).toBe('Yesterday: No measurements');

  await press('Show this day');
  expect(mockWatch.getTimeline).toHaveBeenLastCalledWith(1);
  await openTab('Trends');
  await toggle('Sleep', true);
  expect(text()).toContain('Nothing in this period');
});

test('clears the watch only after confirmation', async () => {
  await renderWatch(ready);
  await openTab('Today');
  await press('Copy measurements');
  await press('Copy the oldest batch');
  expect(mockWatch.copyMeasurements.mock.calls).toEqual([[false]]);
  expect(text()).toContain('49 records received, 2 of them new');
  expect(mockWatch.getTimeline).toHaveBeenCalledTimes(2);

  await press('Copy measurements');
  await press('Copy all and clear the watch');
  expect(mockWatch.copyMeasurements).toHaveBeenCalledTimes(1);
  await agree();
  expect(mockWatch.copyMeasurements).toHaveBeenLastCalledWith(true);

  await press('Copy measurements');
  await emit('watch', { ...ready, syncing: 'SLEEP' });
  expect(text()).toContain('Copying sleep');
  expect(button('Copy the oldest batch').props.disabled).toBe(true);
});

test('shows the alarms the watch has after every change', async () => {
  const alarm: Alarm = {
    id: 3,
    enabled: true,
    minute: 390,
    days: [0, 4],
    label: 'Up',
  };
  await renderWatch(ready);
  await press('Alarms');
  expect(text()).toContain('The watch has no alarms');

  await press('Add alarm');
  await enter('Time', '6');
  expect(button('Save alarm').props.disabled).toBe(true);
  await enter('Time', '630');
  await toggle('Mon', true);
  await toggle('Fri', true);
  await enter('Name (optional)', 'Up');
  mockWatch.getAlarms.mockResolvedValue([alarm]);
  await press('Save alarm');
  expect(mockWatch.saveAlarm).toHaveBeenLastCalledWith({ ...alarm, id: null });
  expect(text()).toContain('06:30');
  expect(text()).toContain('Up · Mon, Fri');

  await toggle('Alarm 06:30 Up', false);
  expect(mockWatch.saveAlarm).toHaveBeenLastCalledWith({
    ...alarm,
    enabled: false,
  });
  await press('Delete 06:30 Up');
  expect(mockWatch.deleteAlarm).not.toHaveBeenCalled();
  await agree();
  expect(mockWatch.deleteAlarm).toHaveBeenCalledWith(3);
});

test('changes the clock face to one that is on the watch', async () => {
  await renderWatch(ready);
  expect(mockWatch.getFaces).not.toHaveBeenCalled();
  await press('Clock face');
  expect(text()).toContain('Face 7');
  expect(mockWatch.setFace).not.toHaveBeenCalled();
  await toggle('Face 7', true);
  expect(mockWatch.setFace).toHaveBeenCalledWith(7);
  expect(text()).toContain('The watch now shows face 7');
});

test('steps through clock faces if the watch only tells the current one', async () => {
  mockWatch.getFaces.mockResolvedValueOnce({ current: 0 });
  await renderWatch(ready);
  await press('Clock face');
  expect(button('Previous face').props.disabled).toBe(true);
  // This watch has no face 1, and stays where it is.
  mockWatch.setFace.mockResolvedValueOnce({ current: 0 });
  await press('Next face');
  expect(mockWatch.setFace).toHaveBeenCalledWith(1);
  expect(text()).toContain('still shows face 0');
});

test('says when the watch does not tell its clock face', async () => {
  mockWatch.getFaces.mockRejectedValueOnce(
    new Error('The watch did not answer'),
  );
  await renderWatch(ready);
  await press('Clock face');
  expect(text()).toContain('The watch did not answer');
  expect(() => button('Next face')).toThrow();
  await press('Read again');
  expect(text()).toContain('Face 7');
});

test('offers only what a watch of another kind can do', async () => {
  await renderWatch({ ...ready, hasRecordsAndSettings: false, schedules: [] });
  expect(button('Clock face')).toBeTruthy();
  expect(button('Find watch')).toBeTruthy();
  expect(() => button('Alarms')).toThrow();
  expect(() => button('Watch settings')).toThrow();
  expect(text()).toContain('only the basics');

  await openTab('Today');
  expect(() => button('Copy measurements')).toThrow();
  expect(() => button('Show my step goal')).toThrow();
});

test('writes a setting only when it is valid and saved', async () => {
  await renderWatch(ready);
  expect(mockWatch.getStepGoal).not.toHaveBeenCalled();
  await press('Watch settings');
  await press('Step goal');
  expect(button('Save step goal').props.disabled).toBe(true);
  await enter('Steps per day', '');
  expect(button('Save step goal').props.disabled).toBe(true);
  await enter('Steps per day', '9000');
  expect(mockWatch.setStepGoal).not.toHaveBeenCalled();
  await press('Save step goal');
  expect(mockWatch.setStepGoal).toHaveBeenCalledWith(9000);
  expect(text()).toContain('Saved on the watch');

  await press('Reminder to move');
  await toggle('Reminder to move', true);
  await toggle('Tue', false);
  await enter('From', '1000');
  await press('Save reminder to move');
  expect(mockWatch.setSchedule).toHaveBeenCalledWith('MOVE_REMINDER', {
    enabled: true,
    startMinute: 600,
    endMinute: 1320,
    interval: 60,
    days: [0],
  });
  expect(shown('From')).toBe('10:00');
});

test('keeps what is typed while a setting is being saved', async () => {
  let finish = () => {};
  mockWatch.setStepGoal.mockReturnValueOnce(
    new Promise<void>(resolve => (finish = resolve)),
  );
  await renderWatch(ready);
  await press('Watch settings');
  await press('Step goal');
  await enter('Steps per day', '9000');
  await act(async () => {
    button('Save step goal').props.onPress();
  });
  await enter('Steps per day', '9500');
  await act(async () => finish());
  expect(shown('Steps per day')).toBe('9500');
  expect(text()).not.toContain('Saved on the watch');
});

test('suggests values for a reminder that was never set up', async () => {
  mockWatch.getSchedule.mockResolvedValueOnce({
    enabled: false,
    startMinute: 0,
    endMinute: 0,
    interval: 1,
    days: [],
  });
  await renderWatch(ready);
  await press('Watch settings');
  await press('Reminder to move');
  expect(shown('From')).toBe('09:00');
  expect(shown('To')).toBe('21:00');
  expect(shown('Every')).toBe('60');
});

test('says when a setting is not known, but lets the user set it', async () => {
  await renderWatch(ready);
  await press('Watch settings');
  expect(text()).toContain('did not report this setting');
  await press('Your profile');
  expect(text()).toContain('not the ones on the watch');
  expect(button('Save your profile').props.disabled).toBe(true);

  await enter('Age', '30');
  await enter('Height', '170');
  await enter('Weight', '65');
  await press('Save your profile');
  expect(mockWatch.setProfile).toHaveBeenCalledWith({
    gender: 'UNSPECIFIED',
    age: 30,
    heightCm: 170,
    weightKg: 65,
  });
  expect(text()).not.toContain('not the ones on the watch');
});

test('goes back one page at a time', async () => {
  let goBack: () => unknown = () => false;
  jest
    .spyOn(BackHandler, 'addEventListener')
    .mockImplementation((_, handler) => {
      goBack = () => handler({} as never);
      return { remove: () => (goBack = () => false) };
    });
  await renderWatch(ready);
  expect(goBack()).toBe(false);
  await press('Bluetooth services');
  expect(text()).toContain('Unknown characteristic');
  await act(async () => app.root.findByType(DeviceScreen).props.onOpenLog());
  expect(text()).toContain('Start recording');

  await act(async () => expect(goBack()).toBe(true));
  expect(text()).not.toContain('Start recording');
  expect(text()).toContain('Unknown characteristic');
  await act(async () => expect(goBack()).toBe(true));
  expect(text()).not.toContain('Unknown characteristic');
  expect(goBack()).toBe(false);
});

test('leaves the pages of a watch that is gone', async () => {
  await renderWatch(ready);
  await press('Alarms');
  await emit('connection', { phase: 'RECONNECTING', attempt: 1 });
  expect(button('Add alarm')).toBeTruthy();

  await emit('connection', { phase: 'DISCONNECTED', attempt: 8 });
  expect(() => button('Add alarm')).toThrow();
  expect(text()).toContain('Find your watch');
});

test('can stop ringing from every page', async () => {
  await renderWatch(ready);
  await openTab('Today');
  await emit('watch', { ...ready, ringing: true });
  await press('Stop ringing');
  expect(mockWatch.stopRinging).toHaveBeenCalled();
});
