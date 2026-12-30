import { StyleSheet, View } from 'react-native';
import type { ConnectionState, GattCharacteristic } from '../ble/types';
import { shortUuid, standardName } from '../ble/uuids';
import { confirm } from '../components/confirm';
import { ConnectionCard } from '../components/ConnectionCard';
import { Screen } from '../components/Screen';
import { useGatt, type ValueEntry } from '../hooks/useGatt';
import { Button } from '../ui/Button';
import { Card, Row } from '../ui/Card';
import { Header } from '../ui/Header';
import { ListRow } from '../ui/ListRow';
import { ErrorNotice } from '../ui/Notice';
import { Skeleton } from '../ui/Skeleton';
import { Text } from '../ui/Text';
import { radius, space, useTheme } from '../ui/theme';

export function DeviceScreen({
  connection,
  onOpenLog,
  onClose,
}: {
  connection: ConnectionState;
  onOpenLog: () => void;
  /** Set if this is not the main screen. */
  onClose?: () => void;
}) {
  const gatt = useGatt(connection.phase);
  const ready = connection.phase === 'READY';
  const deviceName = connection.name ?? 'Unnamed device';

  const confirmSubscribe = (characteristic: GattCharacteristic) =>
    confirm({
      title: 'Receive notifications?',
      message: `${deviceName} will send data to this phone whenever ${label(
        characteristic.uuid,
      )} changes. This changes a standard notification setting on the device. It is restored after a reconnection, until you stop it or disconnect.`,
      action: 'Receive',
      onConfirm: () => gatt.subscribe(characteristic.id),
    });

  return (
    <Screen>
      <Header title={deviceName} onBack={onClose} />
      <ConnectionCard connection={connection} />
      {ready && !onClose && (
        <Card>
          <Text variant="heading">Watch functions not available</Text>
          <Text tone="muted">
            {deviceName} is connected, but it does not offer the data channel
            this app knows. So the app can show its services, but not its
            battery, alarms or measurements. If it is a boAt watch, start a
            recording under Observations, connect again and share the file. It
            shows what the app would have to learn.
          </Text>
        </Card>
      )}
      <Card>
        <ListRow
          icon="list"
          label="Observations"
          detail="Record what the device and the app exchange"
          onPress={onOpenLog}
        />
      </Card>
      {gatt.servicesError && <ErrorNotice message={gatt.servicesError} />}
      {gatt.services.length === 0 && !gatt.servicesError && (
        <Skeleton height={180} />
      )}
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
    </Screen>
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
  const theme = useTheme();
  return (
    <View style={[styles.characteristic, { borderTopColor: theme.border }]}>
      <Text variant="label">
        {standardName(characteristic.uuid) ?? 'Unknown characteristic'}
      </Text>
      <Text variant="mono" tone="muted">
        {shortUuid(characteristic.uuid)}
      </Text>
      <Text variant="small" tone="muted">
        Properties: {characteristic.properties.join(', ') || 'none'}
      </Text>
      {(characteristic.readable || characteristic.subscribable) && (
        <Row>
          {characteristic.readable && (
            <Button
              look="quiet"
              label="Read"
              disabled={disabled}
              onPress={onRead}
            />
          )}
          {characteristic.subscribable && (
            <Button
              look="quiet"
              label={
                characteristic.subscribed
                  ? 'Stop notifications'
                  : 'Receive notifications'
              }
              disabled={disabled}
              onPress={characteristic.subscribed ? onUnsubscribe : onSubscribe}
            />
          )}
        </Row>
      )}
      {error && <Text tone="error">{error}</Text>}
      {characteristic.subscribed && values.length === 0 && (
        <Text variant="small" tone="muted">
          Listening. The device has not sent anything yet.
        </Text>
      )}
      {values.length > 0 && (
        <View style={[styles.values, { backgroundColor: theme.sunken }]}>
          {values.map((value, index) => (
            <Text key={`${value.atMs}-${values.length - index}`} variant="mono">
              {new Date(value.atMs).toLocaleTimeString()} {value.source}:{' '}
              {value.hex || '(empty)'}
            </Text>
          ))}
        </View>
      )}
    </View>
  );
}

function label(uuid: string): string {
  return standardName(uuid) ?? `characteristic ${shortUuid(uuid)}`;
}

const styles = StyleSheet.create({
  characteristic: {
    gap: space.sm - 2,
    paddingTop: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  values: { padding: space.md, borderRadius: radius.md },
});
