import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { BleClient } from '../ble/BleClient';
import type { ConnectedDevice } from '../ble/types';
import { useAction } from '../hooks/useAction';
import { useLoaded } from '../hooks/useLoaded';
import { IconButton } from '../ui/Button';
import { Card } from '../ui/Card';
import { ListRow } from '../ui/ListRow';
import { Text } from '../ui/Text';
import { space } from '../ui/theme';
import { confirm } from './confirm';

const SHOWN = 5;

/** Watches used before, to connect to without a scan. Shows nothing if there are none. */
export function MostConnected({
  onConnect,
}: {
  onConnect: (address: string) => void;
}) {
  const [version, setVersion] = useState(0);
  // A new version makes a new function, which loads the list again.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const load = useCallback(() => BleClient.connectedDevices(), [version]);
  const { value } = useLoaded(load);
  const { error, run } = useAction();

  if (!value?.length) {
    return null;
  }

  const remove = (device: ConnectedDevice) =>
    confirm({
      title: `Remove ${nameOf(device)} from this list?`,
      message:
        'Its pairing and measurements are kept. It comes back the next time you connect to it.',
      action: 'Remove',
      destructive: true,
      onConfirm: async () => {
        if (await run(() => BleClient.forgetConnections(device.address))) {
          setVersion(previous => previous + 1);
        }
      },
    });

  return (
    <Card>
      <Text variant="heading">Most connected</Text>
      <Text variant="small" tone="muted">
        Tap a watch to connect. No scan needed, just keep it close.
      </Text>
      {value.slice(0, SHOWN).map(device => (
        <View key={device.address} style={styles.line}>
          <View style={styles.grow}>
            <ListRow
              icon="watch"
              label={nameOf(device)}
              detail={`${device.address}\n${describeUse(device)}`}
              onPress={() => onConnect(device.address)}
            />
          </View>
          <IconButton
            icon="trash"
            label={`Remove ${nameOf(device)} from the list`}
            onPress={() => remove(device)}
          />
        </View>
      ))}
      {error && <Text tone="error">{error}</Text>}
    </Card>
  );
}

const nameOf = (device: ConnectedDevice) => device.name ?? 'Unnamed device';

function describeUse({ connections, lastConnectedMs }: ConnectedDevice) {
  if (lastConnectedMs == null) {
    return 'Paired before';
  }
  const times = connections === 1 ? 'once' : `${connections} times`;
  const last = new Date(lastConnectedMs).toLocaleDateString();
  return `Connected ${times}, last on ${last}`;
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  grow: { flex: 1 },
});
