import { ScrollView, StyleSheet } from 'react-native';
import type { ConnectionState } from '../ble/types';
import { confirm } from '../components/confirm';
import { ConnectionCard } from '../components/ConnectionCard';
import { Button, Card, Row, Text } from '../components/ui';
import { useAction } from '../hooks/useAction';
import type { Page } from '../hooks/usePages';
import type { WatchState } from '../watch/types';
import { Watch } from '../watch/Watch';

export function WatchScreen({
  connection,
  watch,
  onOpen,
}: {
  connection: ConnectionState;
  watch: WatchState;
  onOpen: (page: Page) => void;
}) {
  const ready = watch.phase === 'READY';
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text variant="title">{connection.name ?? 'Unnamed device'}</Text>
      <Text variant="mono" tone="muted">
        {connection.address}
      </Text>
      <ConnectionCard connection={connection} />
      <Card>
        <Text variant="heading" accessibilityLiveRegion="polite">
          {describeWatch(watch)}
        </Text>
        {watch.battery != null && <Text>Battery {watch.battery} %</Text>}
        {watch.firmware != null && <Text>Firmware {watch.firmware}</Text>}
        {watch.error != null && <Text tone="error">{watch.error}</Text>}
        {!watch.paired && <Unpaired watch={watch} />}
        {/* A new phase starts without the error of an earlier one. */}
        {watch.paired && <Paired key={watch.phase} watch={watch} />}
      </Card>
      <Button label="Measurements" onPress={() => onOpen('measurements')} />
      {ready && (
        <>
          <Button label="Alarms" onPress={() => onOpen('alarms')} />
          <Button label="Watch settings" onPress={() => onOpen('settings')} />
        </>
      )}
      <Button
        secondary
        label="Bluetooth services"
        onPress={() => onOpen('services')}
      />
      <Button secondary label="Observations" onPress={() => onOpen('log')} />
    </ScrollView>
  );
}

function Unpaired({ watch }: { watch: WatchState }) {
  const { run } = useAction();

  const pair = () =>
    confirm({
      title: 'Pair the watch with this app?',
      message:
        'The watch may ask you to confirm. It may then no longer work with boAt Crest until you pair it there again. It is not known whether the watch keeps measurements that Crest has not copied yet, so let Crest sync first.',
      action: 'Pair',
      onConfirm: () => run(Watch.pair),
    });

  return (
    <>
      <Text tone="muted">
        Pair the watch with this app to use its functions.
      </Text>
      <Button label="Pair" disabled={watch.phase !== 'IDLE'} onPress={pair} />
    </>
  );
}

function Paired({ watch }: { watch: WatchState }) {
  const { busy, error, run } = useAction();
  const ready = watch.phase === 'READY';

  const forget = () =>
    confirm({
      title: 'Forget the pairing?',
      message:
        'This app will no longer log in to the watch by itself. The watch is not told. Measurements on this phone are kept.',
      action: 'Forget',
      destructive: true,
      onConfirm: () => run(Watch.forget),
    });

  return (
    <>
      <Row>
        {ready && watch.canBeFound && (
          <Button
            label="Find watch"
            disabled={busy}
            onPress={() => run(Watch.findWatch)}
          />
        )}
        {ready && (
          <Button
            secondary
            label="Update battery and clock"
            disabled={busy}
            onPress={() => run(Watch.refresh)}
          />
        )}
        {watch.phase === 'IDLE' && (
          <Button label="Log in" onPress={() => run(Watch.logIn)} />
        )}
        <Button secondary label="Forget pairing" onPress={forget} />
      </Row>
      {ready && error && <Text tone="error">{error}</Text>}
    </>
  );
}

function describeWatch({ phase, paired }: WatchState): string {
  switch (phase) {
    case 'OFFLINE':
      return 'Waiting for the connection';
    case 'IDLE':
      return paired ? 'Not logged in' : 'Not paired with this app';
    case 'PAIRING':
      return 'Pairing. Look at your watch, it may ask you to confirm.';
    case 'LOGGING_IN':
      return 'Logging in';
    case 'READY':
      return 'Logged in';
  }
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12 },
});
