import { BleClient } from '../ble/BleClient';
import type { ConnectionState } from '../ble/types';
import { Button, Card, Text } from './ui';

export function ConnectionCard({
  connection,
}: {
  connection: ConnectionState;
}) {
  return (
    <Card>
      <Text variant="heading" accessibilityLiveRegion="polite">
        {describeConnection(connection)}
      </Text>
      {connection.error && <Text tone="error">{connection.error.message}</Text>}
      <Button
        secondary
        label={connection.phase === 'READY' ? 'Disconnect' : 'Stop connecting'}
        disabled={connection.phase === 'DISCONNECTING'}
        onPress={() => BleClient.disconnect()}
      />
    </Card>
  );
}

function describeConnection({
  phase,
  attempt,
  retryInMs,
}: ConnectionState): string {
  const retry =
    retryInMs != null
      ? `, retry ${attempt} in ${Math.round(retryInMs / 1000)} s`
      : '';
  switch (phase) {
    case 'DISCONNECTED':
      return 'Disconnected';
    case 'CONNECTING':
      return `Connecting${retry}`;
    case 'DISCOVERING_SERVICES':
      return 'Reading the list of services';
    case 'READY':
      return 'Connected';
    case 'RECONNECTING':
      return `Reconnecting${retry}`;
    case 'WAITING_FOR_BLUETOOTH':
      return 'Waiting for Bluetooth to be turned on';
    case 'DISCONNECTING':
      return 'Disconnecting';
  }
}
