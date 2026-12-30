import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { CopySheet } from '../components/CopySheet';
import { DialCard } from '../components/DialCard';
import { Screen } from '../components/Screen';
import { SleepCard } from '../components/SleepCard';
import { VitalsCard } from '../components/VitalsCard';
import { WeekStrip } from '../components/WeekStrip';
import { useDay } from '../hooks/useDay';
import { Button, IconButton } from '../ui/Button';
import { Card } from '../ui/Card';
import { Header } from '../ui/Header';
import { EmptyState, ErrorNotice } from '../ui/Notice';
import { Skeleton } from '../ui/Skeleton';
import { formatDay } from '../watch/format';
import type { WatchState } from '../watch/types';

/** The measurements of a day that are stored on this phone. Works without a connection. */
export function TodayScreen({
  watch,
  daysAgo,
  version,
  onChangeDay,
  onCopied,
  onOpenWatch,
}: {
  watch: WatchState;
  daysAgo: number;
  version: number;
  onChangeDay: (daysAgo: number) => void;
  onCopied: () => void;
  onOpenWatch: () => void;
}) {
  const { value, error, loading } = useDay(daysAgo, version);
  const [copying, setCopying] = useState(false);
  const connected = watch.phase === 'READY';
  const ready = connected && watch.hasRecordsAndSettings;

  return (
    <>
      <Screen>
        <Header
          title={value ? formatDay(value.day.date, value.daysAgo) : 'Today'}
        >
          {daysAgo > 0 && (
            <Button
              look="quiet"
              label="Go to today"
              onPress={() => onChangeDay(0)}
            />
          )}
          {ready ? (
            <IconButton
              filled
              icon="sync"
              label="Copy measurements"
              onPress={() => setCopying(true)}
            />
          ) : connected ? null : (
            <IconButton
              filled
              icon="bluetooth"
              label="Connect your watch"
              onPress={onOpenWatch}
            />
          )}
        </Header>
        <WeekStrip daysAgo={daysAgo} version={version} onChange={onChangeDay} />
        {error && <ErrorNotice message={error} />}
        {value === null && !error && (
          <>
            <Skeleton height={400} />
            <Skeleton height={340} />
          </>
        )}
        {value && (
          <View style={[styles.day, loading && styles.old]}>
            <DayContent
              // Nothing that was chosen on one day makes sense on another.
              key={value.day.date}
              value={value}
              ready={ready}
              connected={connected}
              onCopy={() => setCopying(true)}
              onOpenWatch={onOpenWatch}
            />
          </View>
        )}
      </Screen>
      <CopySheet
        open={copying}
        syncing={watch.syncing ?? null}
        onClose={() => setCopying(false)}
        onCopied={onCopied}
      />
    </>
  );
}

function DayContent({
  value: { day, timeline, daysAgo },
  ready,
  connected,
  onCopy,
  onOpenWatch,
}: {
  value: NonNullable<ReturnType<typeof useDay>['value']>;
  /** Measurements can be copied now. */
  ready: boolean;
  connected: boolean;
  onCopy: () => void;
  onOpenWatch: () => void;
}) {
  const { steps, sleep, heartRate, bloodOxygen, hrv, stress } = day;
  if (![steps, sleep, heartRate, bloodOxygen, hrv, stress].some(it => it)) {
    return (
      <Card>
        <EmptyState
          icon="moon"
          title="Nothing here yet"
          message={`This phone has no measurements of this day. ${
            ready
              ? 'They appear once you copy them from the watch.'
              : connected
              ? 'This app cannot copy them from this kind of watch yet.'
              : 'Connect to your watch to copy them.'
          }`}
        >
          {ready ? (
            <Button icon="sync" label="Copy from the watch" onPress={onCopy} />
          ) : (
            <Button icon="watch" label="Go to watch" onPress={onOpenWatch} />
          )}
        </EmptyState>
      </Card>
    );
  }
  return (
    <>
      <DialCard
        day={day}
        timeline={timeline}
        today={daysAgo === 0}
        canAsk={ready}
      />
      <VitalsCard day={day} timeline={timeline} />
      {sleep && <SleepCard sleep={sleep} stages={timeline.sleep} />}
    </>
  );
}

const styles = StyleSheet.create({
  day: { gap: 12 },
  old: { opacity: 0.6 },
});
