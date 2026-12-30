import { useRef, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { BleClient, errorMessage } from '../ble/BleClient';
import { filterDevices } from '../ble/deviceFilter';
import { askToShowConnection } from '../ble/permissions';
import type { DiscoveredDevice } from '../ble/types';
import { shortUuid, standardName } from '../ble/uuids';
import { MostConnected } from '../components/MostConnected';
import { screenContent } from '../components/Screen';
import { Setup } from '../components/Setup';
import { SignalMap } from '../components/SignalMap';
import { useAdapterStatus } from '../hooks/useAdapterStatus';
import { useScan } from '../hooks/useScan';
import { Button, IconButton } from '../ui/Button';
import { Card, Row } from '../ui/Card';
import { Chip } from '../ui/Chip';
import { Input } from '../ui/Field';
import { Header } from '../ui/Header';
import { EmptyState, ErrorNotice } from '../ui/Notice';
import { SignalBars } from '../ui/SignalBars';
import { Skeleton } from '../ui/Skeleton';
import { Text } from '../ui/Text';
import { space, useTheme } from '../ui/theme';

export function DiscoveryScreen({
  notice,
  onOpenLog,
}: {
  notice: string | null;
  onOpenLog: () => void;
}) {
  const { status, refresh } = useAdapterStatus();
  const scan = useScan();
  const [query, setQuery] = useState('');
  const [namedOnly, setNamedOnly] = useState(false);
  const [nearbyOnly, setNearbyOnly] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const list = useRef<FlatList<DiscoveredDevice>>(null);

  const usable =
    !!status?.supported &&
    status.enabled &&
    status.permissionsGranted &&
    !status.locationServicesBlocking;
  const visible = filterDevices(scan.devices, { query, namedOnly, nearbyOnly });
  const error = scan.error ?? connectError;

  const connect = async (address: string) => {
    setConnectError(null);
    try {
      await askToShowConnection();
      await BleClient.connect(address);
    } catch (e) {
      setConnectError(errorMessage(e));
    }
  };

  const choose = (address: string) => {
    setChosen(address);
    const item = visible.find(device => device.address === address);
    if (item) {
      list.current?.scrollToItem({ item, viewPosition: 0.6 });
    }
  };

  const header = (
    <View style={styles.header}>
      <Header title="Find your watch">
        <IconButton icon="list" label="Observations" onPress={onOpenLog} />
      </Header>
      {notice && <ErrorNotice message={notice} />}
      {!status && <Skeleton height={330} />}
      {status && !usable && <Setup status={status} onChanged={refresh} />}
      {usable && (
        <>
          <MostConnected onConnect={connect} />
          <Card>
            <SignalMap
              devices={visible}
              scanning={scan.scanning}
              selected={chosen}
              onSelect={choose}
            />
            <Text variant="small" tone="muted" style={styles.center}>
              {scan.scanning || scan.finished
                ? `Showing ${visible.length} of ${scan.devices.length} devices. Blue ones have a name. The closer to the middle, the stronger the signal. The direction means nothing.`
                : 'Keep the watch close and awake, then start a scan.'}
            </Text>
            <Button
              icon={scan.scanning ? 'close' : 'search'}
              label={scan.scanning ? 'Stop scanning' : 'Scan for devices'}
              look={scan.scanning ? 'quiet' : 'primary'}
              onPress={scan.scanning ? scan.stop : scan.start}
            />
          </Card>
          {error && <ErrorNotice message={error} />}
          {(scan.scanning || scan.finished) && (
            <>
              <Input
                label="Filter by name or address"
                clearable
                value={query}
                onChangeText={setQuery}
              />
              <Row>
                <Chip
                  label="Named only"
                  value={namedOnly}
                  onChange={setNamedOnly}
                />
                <Chip
                  label="Nearby only"
                  value={nearbyOnly}
                  onChange={setNearbyOnly}
                />
              </Row>
            </>
          )}
          {(scan.finished || scan.devices.length > 0) &&
            visible.length === 0 && (
              <EmptyState
                icon="search"
                title={
                  scan.devices.length > 0
                    ? 'No device matches the filter'
                    : 'No devices found'
                }
                message={
                  scan.devices.length > 0
                    ? 'Change the filter to see the others.'
                    : 'A watch that is already connected to another app or phone usually stops being visible.'
                }
              />
            )}
        </>
      )}
    </View>
  );

  return (
    <FlatList
      ref={list}
      data={usable ? visible : []}
      keyExtractor={device => device.address}
      ListHeaderComponent={header}
      contentContainerStyle={screenContent}
      keyboardShouldPersistTaps="handled"
      // The rows differ in height, so the list may not know yet where one is.
      onScrollToIndexFailed={({ averageItemLength, index }) =>
        list.current?.scrollToOffset({ offset: averageItemLength * index })
      }
      renderItem={({ item }) => (
        <DeviceCard
          device={item}
          chosen={item.address === chosen}
          onConnect={() => connect(item.address)}
        />
      )}
    />
  );
}

function DeviceCard({
  device,
  chosen,
  onConnect,
}: {
  device: DiscoveredDevice;
  chosen: boolean;
  onConnect: () => void;
}) {
  const theme = useTheme();
  const services = device.serviceUuids
    .map(uuid => standardName(uuid) ?? `${shortUuid(uuid)} (unknown)`)
    .join(', ');
  return (
    <Card
      style={[
        styles.device,
        { borderColor: chosen ? theme.text : theme.surface },
      ]}
    >
      <View style={styles.line}>
        <SignalBars dbm={device.rssi} />
        <View style={styles.grow}>
          <Text variant="heading" numberOfLines={2}>
            {device.name ?? 'Unnamed device'}
          </Text>
          <Text variant="mono" tone="muted">
            {device.address}
          </Text>
        </View>
        <Text variant="small" tone="muted">
          {device.rssi} dBm
        </Text>
      </View>
      <Text variant="small" tone="muted">
        {services ? `Advertises ${services}` : 'No services advertised'}
      </Text>
      {device.connectable ? (
        <Button
          look={device.name ? 'primary' : 'quiet'}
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
  header: { gap: space.md },
  center: { textAlign: 'center' },
  device: { borderWidth: 2 },
  line: { flexDirection: 'row', gap: space.md, alignItems: 'center' },
  grow: { flex: 1 },
});
