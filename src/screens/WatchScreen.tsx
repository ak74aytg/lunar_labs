import { StyleSheet, View } from 'react-native';
import type { ConnectionState } from '../ble/types';
import { RingMeter } from '../charts/Meter';
import { confirm } from '../components/confirm';
import { ConnectionCard } from '../components/ConnectionCard';
import { Screen } from '../components/Screen';
import { useAction } from '../hooks/useAction';
import type { Page } from '../hooks/usePages';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Header } from '../ui/Header';
import { Icon } from '../ui/Icon';
import { ListRow } from '../ui/ListRow';
import { ErrorNotice } from '../ui/Notice';
import { Text } from '../ui/Text';
import { space } from '../ui/theme';
import { useToast } from '../ui/Toast';
import type { WatchState } from '../watch/types';
import { Watch } from '../watch/Watch';

/** From here on, the battery level is a warning. */
const LOW_BATTERY = 20;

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
    <Screen>
      <Header title={connection.name ?? 'Unnamed device'} />
      <Card>
        <Status watch={watch} />
        {!watch.paired && <Unpaired watch={watch} />}
        {/* A new phase starts without the error of an earlier one. */}
        {watch.paired && <Paired key={watch.phase} watch={watch} />}
      </Card>
      {watch.error != null && <ErrorNotice message={watch.error} />}
      {ready && !watch.hasRecordsAndSettings && (
        <Text tone="muted">
          This app knows only the basics of this kind of watch so far: battery,
          clock, clock face and finding the watch. Measurements, alarms and
          settings are not available yet.
        </Text>
      )}
      <Card>
        {ready && (
          <ListRow
            icon="face"
            label="Clock face"
            detail="Choose one that is on the watch"
            onPress={() => onOpen('faces')}
          />
        )}
        {ready && watch.hasRecordsAndSettings && (
          <>
            <ListRow
              icon="alarm"
              label="Alarms"
              detail="See, add and change them"
              onPress={() => onOpen('alarms')}
            />
            <ListRow
              icon="settings"
              label="Watch settings"
              detail="Goal, profile, reminders, measuring"
              onPress={() => onOpen('settings')}
            />
          </>
        )}
        <ListRow
          icon="bluetooth"
          label="Bluetooth services"
          detail="What the watch openly offers"
          onPress={() => onOpen('services')}
        />
        <ListRow
          icon="list"
          label="Observations"
          detail="Record what the watch and the app exchange"
          onPress={() => onOpen('log')}
        />
      </Card>
      <ConnectionCard connection={connection} />
      {watch.paired && <Forget />}
    </Screen>
  );
}

function Status({ watch }: { watch: WatchState }) {
  const { battery = null, firmware } = watch;
  const low = battery !== null && battery <= LOW_BATTERY;
  return (
    <View style={styles.status}>
      <RingMeter
        size={124}
        value={battery === null ? null : battery / 100}
        color={low ? 'error' : 'good'}
      >
        <Icon name="watch" size={26} />
        <Text variant="heading">{battery === null ? '–' : `${battery} %`}</Text>
      </RingMeter>
      <View style={styles.grow}>
        <Text variant="heading" accessibilityLiveRegion="polite">
          {describeWatch(watch)}
        </Text>
        {battery !== null && (
          <Text tone={low ? 'error' : 'muted'}>
            {low ? `Battery low, ${battery} %` : `Battery ${battery} %`}
          </Text>
        )}
        {firmware != null && <Text tone="muted">Firmware {firmware}</Text>}
      </View>
    </View>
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
      <Button
        label="Pair"
        busy={watch.phase === 'PAIRING'}
        disabled={watch.phase !== 'IDLE'}
        onPress={pair}
      />
    </>
  );
}

function Paired({ watch }: { watch: WatchState }) {
  const find = useAction();
  const update = useAction();
  const toast = useToast();
  const ready = watch.phase === 'READY';
  const error = find.error ?? update.error;

  if (watch.phase === 'IDLE') {
    return <Button label="Log in" onPress={() => find.run(Watch.logIn)} />;
  }
  return ready ? (
    <>
      {watch.canBeFound && (
        <Button
          icon="find"
          label="Find watch"
          busy={find.busy}
          disabled={find.busy}
          onPress={async () => {
            if (await find.run(Watch.findWatch)) {
              toast('The watch was told to make itself noticed');
            }
          }}
        />
      )}
      <Button
        look="quiet"
        icon="sync"
        label="Update battery and clock"
        busy={update.busy}
        disabled={update.busy}
        onPress={async () => {
          if (await update.run(Watch.refresh)) {
            toast('Battery level and clock are up to date');
          }
        }}
      />
      {error && <Text tone="error">{error}</Text>}
    </>
  ) : null;
}

function Forget() {
  const { error, run } = useAction();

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
      <Button look="destructive" label="Forget pairing" onPress={forget} />
      {error && <ErrorNotice message={error} />}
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
  status: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
  grow: { flex: 1, gap: 2 },
});
