import type { DiscoveredDevice } from './types';

export type DeviceFilter = {
  query: string;
  namedOnly: boolean;
  nearbyOnly: boolean;
};

const NEARBY_RSSI_DBM = -70;

/** Keeps the order of discovery, so rows do not move under the user's finger. */
export function filterDevices(
  devices: DiscoveredDevice[],
  { query, namedOnly, nearbyOnly }: DeviceFilter,
): DiscoveredDevice[] {
  const needle = query.trim().toLowerCase();
  return devices.filter(
    device =>
      (!namedOnly || !!device.name) &&
      (!nearbyOnly || device.rssi >= NEARBY_RSSI_DBM) &&
      (needle === '' ||
        !!device.name?.toLowerCase().includes(needle) ||
        device.address.toLowerCase().includes(needle)),
  );
}
