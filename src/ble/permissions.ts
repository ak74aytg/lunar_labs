import { PermissionsAndroid, type Permission } from 'react-native';
import { BleClient } from './BleClient';

export type PermissionOutcome = 'granted' | 'denied' | 'blocked';

/** Shows the system prompt. "blocked" means only system settings can grant it. */
export async function requestBlePermissions(): Promise<PermissionOutcome> {
  const permissions = BleClient.requiredPermissions() as Permission[];
  const results: Record<string, string> =
    await PermissionsAndroid.requestMultiple(permissions);
  const outcomes = permissions.map(permission => results[permission]);
  if (outcomes.every(o => o === PermissionsAndroid.RESULTS.GRANTED)) {
    return 'granted';
  }
  return outcomes.includes(PermissionsAndroid.RESULTS.NEVER_ASK_AGAIN)
    ? 'blocked'
    : 'denied';
}
