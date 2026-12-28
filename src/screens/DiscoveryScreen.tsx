import { useState } from 'react';
import { FlatList, StyleSheet, TextInput, View } from 'react-native';
import { BleClient, errorMessage } from '../ble/BleClient';
import { filterDevices } from '../ble/deviceFilter';
import type { DiscoveredDevice } from '../ble/types';
import { shortUuid, standardName } from '../ble/uuids';
import { Setup } from '../components/Setup';
import { Button, Card, Text, Toggle } from '../components/ui';
import { useAdapterStatus } from '../hooks/useAdapterStatus';
import { useScan } from '../hooks/useScan';
import { useTheme } from '../theme';

export function DiscoveryScreen({ notice }: { notice: string | null }) {
  const theme = useTheme();
  const { status, refresh } = useAdapterStatus();
  const scan = useScan();
  const [query, setQuery] = useState('');
  const [namedOnly, setNamedOnly] = useState(false);
  const [nearbyOnly, setNearbyOnly] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);

  const usable =
    !!status?.supported &&
    status.enabled &&
    status.permissionsGranted &&
    !status.locationServicesBlocking;
  const visible = filterDevices(scan.devices, { query, namedOnly, nearbyOnly });

  const connect = async (device: DiscoveredDevice) => {
    setConnectError(null);
    try {
      await BleClient.connect(device.address);
    } catch (e) {
      setConnectError(errorMessage(e));
    }
  };

  const header = (
    <View style={styles.header}>
      <Text variant="title">Find your watch</Text>
      {notice && <Text tone="error">{notice}</Text>}
      {status && !usable && <Setup status={status} onChanged={refresh} />}
      {usable && (
        <>
          <Button
            label={scan.scanning ? 'Stop scanning' : 'Scan for devices'}
            secondary={scan.scanning}
            onPress={scan.scanning ? scan.stop : scan.start}
          />
          <TextInput
            accessibilityLabel="Filter by name or address"
            placeholder="Filter by name or address"
            placeholderTextColor={theme.muted}
            value={query}
            onChangeText={setQuery}
            autoCapitalize="none"
            autoCorrect={false}
            style={[
              styles.input,
              {
                color: theme.text,
                borderColor: theme.border,
                backgroundColor: theme.surface,
              },
            ]}
          />
          <View style={styles.row}>
            <Toggle
              label="Named only"
              value={namedOnly}
              onChange={setNamedOnly}
            />
            <Toggle
              label="Nearby only"
              value={nearbyOnly}
              onChange={setNearbyOnly}
            />
          </View>
          {(scan.error ?? connectError) && (
            <Text tone="error">{scan.error ?? connectError}</Text>
          )}
          {(scan.scanning || scan.finished) && (
            <Text tone="muted" variant="small">
              Showing {visible.length} of {scan.devices.length} devices
            </Text>
          )}
          {scan.finished && visible.length === 0 && (
            <Text tone="muted">
              {scan.devices.length > 0
                ? 'No device matches the filter.'
                : 'No devices found. A watch that is already connected to another app or phone usually stops being visible.'}
            </Text>
          )}
        </>
      )}
    </View>
  );

  return (
    <FlatList
      data={usable ? visible : []}
      keyExtractor={device => device.address}
      ListHeaderComponent={header}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      renderItem={({ item }) => (
        <DeviceCard device={item} onConnect={() => connect(item)} />
      )}
    />
  );
}

function DeviceCard({
  device,
  onConnect,
}: {
  device: DiscoveredDevice;
  onConnect: () => void;
}) {
  return (
    <Card>
      <View style={styles.spread}>
        <Text variant="heading" style={styles.grow}>
          {device.name ?? 'Unnamed device'}
        </Text>
        <Text variant="small" tone="muted">
          {device.rssi} dBm
        </Text>
      </View>
      <Text variant="mono" tone="muted">
        {device.address}
      </Text>
      <Text variant="small" tone="muted">
        {device.serviceUuids.length === 0
          ? 'No services advertised'
          : 'Advertised services'}
      </Text>
      {device.serviceUuids.map(uuid => (
        <Text key={uuid} variant="mono">
          {shortUuid(uuid)} {standardName(uuid) ?? '(unknown)'}
        </Text>
      ))}
      {device.connectable ? (
        <Button
          secondary
          label={`Connect to ${device.name ?? device.address}`}
          onPress={onConnect}
        />
      ) : (
        <Text variant="small" tone="muted">
          Does not accept connections
        </Text>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12 },
  header: { gap: 12 },
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  spread: { flexDirection: 'row', gap: 8, alignItems: 'baseline' },
  grow: { flex: 1 },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    fontSize: 15,
  },
});
