import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { BleClient } from '../ble/BleClient';
import type { ConnectionState, GattCharacteristic } from '../ble/types';
import { shortUuid, standardName } from '../ble/uuids';
import { Button, Card, Text } from '../components/ui';
import { useGatt, type ValueEntry } from '../hooks/useGatt';

export function DeviceScreen({
  connection,
  onOpenLog,
}: {
  connection: ConnectionState;
  onOpenLog: () => void;
}) {
  const gatt = useGatt(connection.phase);
  const ready = connection.phase === 'READY';
  const deviceName = connection.name ?? 'Unnamed device';

  const confirmSubscribe = (characteristic: GattCharacteristic) =>
    Alert.alert(
      'Receive notifications?',
      `${deviceName} will send data to this phone whenever ${label(
        characteristic.uuid,
      )} changes. This changes a standard notification setting on the device. It is restored after a reconnection, until you stop it or disconnect.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Receive',
          onPress: () => gatt.subscribe(characteristic.id),
        },
      ],
    );

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text variant="title">{deviceName}</Text>
      <Text variant="mono" tone="muted">
        {connection.address}
      </Text>
      <Card>
        <Text variant="heading" accessibilityLiveRegion="polite">
          {describeConnection(connection)}
        </Text>
        {connection.error && (
          <Text tone="error">{connection.error.message}</Text>
        )}
        <Button
          secondary
          label={ready ? 'Disconnect' : 'Stop connecting'}
          disabled={connection.phase === 'DISCONNECTING'}
          onPress={() => BleClient.disconnect()}
        />
      </Card>
      <Button secondary label="Observations" onPress={onOpenLog} />
      {gatt.servicesError && <Text tone="error">{gatt.servicesError}</Text>}
      {gatt.services.map(service => (
        <Card key={service.id}>
          <Text variant="heading">
            {standardName(service.uuid) ?? 'Unknown service'}
          </Text>
          <Text variant="mono" tone="muted">
            {shortUuid(service.uuid)}
            {service.primary ? '' : ' (secondary)'}
          </Text>
          {service.characteristics.length === 0 && (
            <Text tone="muted">No characteristics</Text>
          )}
          {service.characteristics.map(characteristic => (
            <Characteristic
              key={characteristic.id}
              characteristic={characteristic}
              values={gatt.values[characteristic.id] ?? []}
              error={gatt.errors[characteristic.id]}
              disabled={!ready || !!gatt.busy[characteristic.id]}
              onRead={() => gatt.read(characteristic.id)}
              onSubscribe={() => confirmSubscribe(characteristic)}
              onUnsubscribe={() => gatt.unsubscribe(characteristic.id)}
            />
          ))}
        </Card>
      ))}
    </ScrollView>
  );
}

function Characteristic({
  characteristic,
  values,
  error,
  disabled,
  onRead,
  onSubscribe,
  onUnsubscribe,
}: {
  characteristic: GattCharacteristic;
  values: ValueEntry[];
  error?: string;
  disabled: boolean;
  onRead: () => void;
  onSubscribe: () => void;
  onUnsubscribe: () => void;
}) {
  return (
    <View style={styles.characteristic}>
      <Text>
        {standardName(characteristic.uuid) ?? 'Unknown characteristic'}
      </Text>
      <Text variant="mono" tone="muted">
        {shortUuid(characteristic.uuid)}
      </Text>
      <Text variant="small" tone="muted">
        Properties: {characteristic.properties.join(', ') || 'none'}
      </Text>
      {(characteristic.readable || characteristic.subscribable) && (
        <View style={styles.row}>
          {characteristic.readable && (
            <Button
              secondary
              label="Read"
              disabled={disabled}
              onPress={onRead}
            />
          )}
          {characteristic.subscribable && (
            <Button
              secondary
              label={
                characteristic.subscribed
                  ? 'Stop notifications'
                  : 'Receive notifications'
              }
              disabled={disabled}
              onPress={characteristic.subscribed ? onUnsubscribe : onSubscribe}
            />
          )}
        </View>
      )}
      {error && <Text tone="error">{error}</Text>}
      {characteristic.subscribed && values.length === 0 && (
        <Text variant="small" tone="muted">
          Listening. The device has not sent anything yet.
        </Text>
      )}
      {values.map((value, index) => (
        <Text key={`${value.atMs}-${values.length - index}`} variant="mono">
          {new Date(value.atMs).toLocaleTimeString()} {value.source}:{' '}
          {value.hex || '(empty)'}
        </Text>
      ))}
    </View>
  );
}

function label(uuid: string): string {
  return standardName(uuid) ?? `characteristic ${shortUuid(uuid)}`;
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
  content: { padding: 16, gap: 12 },
  characteristic: { gap: 6, paddingTop: 12 },
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
});
