import { useState } from 'react';
import { Linking } from 'react-native';
import { BleClient, errorMessage } from '../ble/BleClient';
import {
  requestBlePermissions,
  type PermissionOutcome,
} from '../ble/permissions';
import type { AdapterStatus } from '../ble/types';
import { Button, Card, Text } from './ui';

/** Explains the one thing that currently prevents scanning, and how to fix it. */
export function Setup({
  status,
  onChanged,
}: {
  status: AdapterStatus;
  onChanged: () => void;
}) {
  const [outcome, setOutcome] = useState<PermissionOutcome | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!status.supported) {
    return (
      <Card>
        <Text variant="heading">Bluetooth Low Energy is not available</Text>
        <Text tone="muted">This phone cannot connect to a smartwatch.</Text>
      </Card>
    );
  }

  if (!status.permissionsGranted) {
    const blocked = outcome === 'blocked';
    return (
      <Card>
        <Text variant="heading">Permission needed</Text>
        <Text tone="muted">
          {blocked
            ? 'Android no longer shows the prompt. Allow the permission in the app settings.'
            : 'Lunar Companion needs permission to find and connect to nearby Bluetooth devices. On Android 11 and older this is part of the location permission. Your location is not used.'}
        </Text>
        <Button
          label={blocked ? 'Open app settings' : 'Allow access'}
          onPress={async () => {
            if (blocked) {
              await Linking.openSettings();
              return;
            }
            setOutcome(await requestBlePermissions());
            onChanged();
          }}
        />
      </Card>
    );
  }

  if (!status.enabled) {
    return (
      <Card>
        <Text variant="heading">Bluetooth is off</Text>
        <Button
          label="Turn on Bluetooth"
          onPress={() =>
            BleClient.requestEnableBluetooth().catch(e =>
              setError(errorMessage(e)),
            )
          }
        />
        {error && <Text tone="error">{error}</Text>}
      </Card>
    );
  }

  return (
    <Card>
      <Text variant="heading">Location is off</Text>
      <Text tone="muted">
        This Android version finds Bluetooth devices only while location is
        turned on. Your location is not used.
      </Text>
      <Button
        label="Open location settings"
        onPress={() =>
          Linking.sendIntent('android.settings.LOCATION_SOURCE_SETTINGS')
        }
      />
    </Card>
  );
}
