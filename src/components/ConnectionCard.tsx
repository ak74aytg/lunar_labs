import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { BleClient } from '../ble/BleClient';
import type { ConnectionState } from '../ble/types';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Icon } from '../ui/Icon';
import { Text } from '../ui/Text';
import { space, useTheme } from '../ui/theme';

export function ConnectionCard({
  connection,
}: {
  connection: ConnectionState;
}) {
  const theme = useTheme();
  const ready = connection.phase === 'READY';
  return (
    <Card>
      <View style={styles.line}>
        <View style={styles.mark}>
          {ready ? (
            <Icon name="bluetooth" />
          ) : (
            <ActivityIndicator color={theme.text} />
          )}
        </View>
        <View style={styles.grow}>
          <Text variant="label" accessibilityLiveRegion="polite">
            {describeConnection(connection)}
          </Text>
          {connection.address && (
            <Text variant="mono" tone="muted">
              {connection.address}
            </Text>
          )}
        </View>
        <Button
          look="quiet"
          label={ready ? 'Disconnect' : 'Stop connecting'}
          disabled={connection.phase === 'DISCONNECTING'}
          onPress={() => BleClient.disconnect()}
        />
      </View>
      {connection.error && <Text tone="error">{connection.error.message}</Text>}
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

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  mark: { width: 24, alignItems: 'center' },
  grow: { flex: 1 },
});
