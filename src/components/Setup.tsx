import { useState } from 'react';
import { Linking } from 'react-native';
import { BleClient, errorMessage } from '../ble/BleClient';
import {
  requestBlePermissions,
  type PermissionOutcome,
} from '../ble/permissions';
import type { AdapterStatus } from '../ble/types';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { EmptyState } from '../ui/Notice';
import { Text } from '../ui/Text';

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
        <EmptyState
          icon="bluetooth"
          title="Bluetooth Low Energy is not available"
          message="This phone cannot connect to a smartwatch."
        />
      </Card>
    );
  }

  if (!status.permissionsGranted) {
    const blocked = outcome === 'blocked';
    return (
      <Card>
        <EmptyState
          icon="bluetooth"
          title="Permission needed"
          message={
            blocked
              ? 'Android no longer shows the prompt. Allow the permission in the app settings.'
              : 'Lunar Companion needs permission to find and connect to nearby Bluetooth devices. On Android 11 and older this is part of the location permission. Your location is not used.'
          }
        />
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
        <EmptyState
          icon="bluetooth"
          title="Bluetooth is off"
          message="The app needs it to find your watch. Measurements on this phone are available without it."
        />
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
      <EmptyState
        icon="find"
        title="Location is off"
        message="This Android version finds Bluetooth devices only while location is turned on. Your location is not used."
      />
      <Button
        label="Open location settings"
        onPress={() =>
          Linking.sendIntent('android.settings.LOCATION_SOURCE_SETTINGS')
        }
      />
    </Card>
  );
}
