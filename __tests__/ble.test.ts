import { characteristicUuid, hexDump } from '../src/protocol/hex';
import { filterDevices } from '../src/ble/deviceFilter';
import type { DiscoveredDevice } from '../src/ble/types';
import { shortUuid, standardName } from '../src/ble/uuids';

const device = (over: Partial<DiscoveredDevice>): DiscoveredDevice => ({
  address: 'AA:BB',
  name: 'Watch',
  rssi: -60,
  serviceUuids: [],
  connectable: true,
  lastSeenMs: 0,
  ...over,
});
const all = { query: '', namedOnly: false, nearbyOnly: false };

test('filters by name, address, naming and signal', () => {
  const watch = device({});
  const unnamed = device({ address: 'CC:DD', name: null, rssi: -90 });
  const devices = [unnamed, watch];
  expect(filterDevices(devices, all)).toEqual(devices);
  expect(filterDevices(devices, { ...all, query: ' waTCH ' })).toEqual([watch]);
  expect(filterDevices(devices, { ...all, query: 'cc:' })).toEqual([unnamed]);
  expect(filterDevices(devices, { ...all, namedOnly: true })).toEqual([watch]);
  expect(filterDevices(devices, { ...all, nearbyOnly: true })).toEqual([watch]);
});

test('names only UUIDs assigned by the Bluetooth standard', () => {
  expect(standardName('0000180F-0000-1000-8000-00805F9B34FB')).toBe('Battery');
  const vendor = '0000180f-1234-1000-8000-00805f9b34fb';
  expect(standardName(vendor)).toBeNull();
  expect(shortUuid(vendor)).toBe(vendor);
});

test('dumps bytes with offsets and printable text', () => {
  expect(hexDump('')).toEqual([]);
  expect(hexDump('4c 44 49 53 43 4f 56 45 52 ff')).toEqual([
    '0000  4c 44 49 53 43 4f 56 45  LDISCOVE',
    '0008  52 ff                    R.',
  ]);
});

test('extracts the characteristic from its handle', () => {
  expect(characteristicUuid('a#0/b#12')).toBe('b');
});
