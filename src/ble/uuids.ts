const SIG_SUFFIX = '-0000-1000-8000-00805f9b34fb';

// Names assigned by the Bluetooth SIG. Only entries defined by that standard
// belong here; vendor UUIDs stay unnamed until a capture proves their meaning.
const SIG_NAMES: Record<string, string> = {
  '1800': 'Generic Access',
  '1801': 'Generic Attribute',
  '1802': 'Immediate Alert',
  '1804': 'Tx Power',
  '1805': 'Current Time',
  '180a': 'Device Information',
  '180d': 'Heart Rate',
  '180f': 'Battery',
  '1812': 'Human Interface Device',
  '2902': 'Client Characteristic Configuration',
  '2a00': 'Device Name',
  '2a01': 'Appearance',
  '2a04': 'Peripheral Preferred Connection Parameters',
  '2a05': 'Service Changed',
  '2a19': 'Battery Level',
  '2a23': 'System ID',
  '2a24': 'Model Number String',
  '2a25': 'Serial Number String',
  '2a26': 'Firmware Revision String',
  '2a27': 'Hardware Revision String',
  '2a28': 'Software Revision String',
  '2a29': 'Manufacturer Name String',
  '2a2b': 'Current Time',
  '2a37': 'Heart Rate Measurement',
  '2a50': 'PnP ID',
  '2b29': 'Client Supported Features',
  '2b2a': 'Database Hash',
  '2b3a': 'Server Supported Features',
};

/** "180f" for UUIDs built on the Bluetooth base UUID, otherwise the full UUID. */
export function shortUuid(uuid: string): string {
  const lower = uuid.toLowerCase();
  return lower.startsWith('0000') && lower.endsWith(SIG_SUFFIX)
    ? lower.slice(4, 8)
    : lower;
}

/** The standard name, or null when the meaning is not known. */
export function standardName(uuid: string): string | null {
  return SIG_NAMES[shortUuid(uuid)] ?? null;
}
