import { PermissionsAndroid, Platform, type Permission } from 'react-native';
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

/**
 * Lets the app show that it keeps the watch connected. The connection works without it, so the
 * answer does not matter. Android stops asking after two refusals.
 */
export async function askToShowConnection(): Promise<void> {
  if (Platform.OS === 'android' && Platform.Version >= 33) {
    await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
    ).catch(() => {});
  }
}
