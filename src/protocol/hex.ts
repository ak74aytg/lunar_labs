export function parseHex(hex: string): number[] {
  return hex === '' ? [] : hex.split(' ').map(byte => parseInt(byte, 16));
}

const BYTES_PER_ROW = 8;

/** Rows of offset, bytes and printable ASCII. Shows values, claims no meaning. */
export function hexDump(hex: string): string[] {
  const bytes = parseHex(hex);
  const rows: string[] = [];
  for (let start = 0; start < bytes.length; start += BYTES_PER_ROW) {
    const row = bytes.slice(start, start + BYTES_PER_ROW);
    const digits = row.map(b => b.toString(16).padStart(2, '0')).join(' ');
    const ascii = row
      .map(b => (b >= 0x20 && b < 0x7f ? String.fromCharCode(b) : '.'))
      .join('');
    rows.push(
      `${start.toString(16).padStart(4, '0')}  ${digits.padEnd(
        BYTES_PER_ROW * 3 - 1,
      )}  ${ascii}`,
    );
  }
  return rows;
}

/** "ae02" from a characteristic handle such as "<service>#0/<uuid>#12". */
export function characteristicUuid(characteristicId: string): string {
  return characteristicId.split('/')[1].split('#')[0];
}
