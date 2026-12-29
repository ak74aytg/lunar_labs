import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { confirm } from '../components/confirm';
import { Button, Card, Row, Text } from '../components/ui';
import { useAction } from '../hooks/useAction';
import { useDay } from '../hooks/useDay';
import {
  formatDate,
  formatDuration,
  formatMinute,
  formatRange,
} from '../watch/format';
import type {
  CopyResult,
  Day,
  HealthType,
  Readings,
  Sleep,
  WatchState,
} from '../watch/types';
import { Watch } from '../watch/Watch';

const KINDS: Record<HealthType, string> = {
  ACTIVITY: 'steps',
  HEART_RATE: 'heart rate',
  SLEEP: 'sleep',
  BLOOD_OXYGEN: 'blood oxygen',
  HRV: 'heart rate variability',
  STRESS: 'stress',
};

export function MeasurementsScreen({
  watch,
  onClose,
}: {
  watch: WatchState;
  onClose: () => void;
}) {
  const [daysAgo, setDaysAgo] = useState(0);
  const { day, error, reload } = useDay(daysAgo);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Button secondary label="Back" onPress={onClose} />
      <Text variant="title">Measurements</Text>
      <Text variant="heading" accessibilityLiveRegion="polite">
        {day ? formatDate(day.date, daysAgo) : ''}
      </Text>
      <Row>
        <Button
          secondary
          label="Day before"
          onPress={() => setDaysAgo(daysAgo + 1)}
        />
        <Button
          secondary
          label="Day after"
          disabled={daysAgo === 0}
          onPress={() => setDaysAgo(daysAgo - 1)}
        />
      </Row>
      {error && <Text tone="error">{error}</Text>}
      {day && <DayCards day={day} />}
      {watch.phase === 'READY' ? (
        <Copy syncing={watch.syncing ?? null} onCopied={reload} />
      ) : (
        <Text tone="muted">
          Connect to your watch and log in to copy its measurements to this
          phone.
        </Text>
      )}
    </ScrollView>
  );
}

function DayCards({ day }: { day: Day }) {
  const { steps, distanceMeters, kilocalories, sleep } = day;
  const { heartRate, bloodOxygen, hrv, stress } = day;
  if (![steps, sleep, heartRate, bloodOxygen, hrv, stress].some(it => it)) {
    return (
      <Text tone="muted">This phone has no measurements of this day.</Text>
    );
  }
  return (
    <>
      {steps != null && (
        <Card>
          <Text variant="heading">Steps</Text>
          <Text>{steps.toLocaleString()}</Text>
          <Text variant="small" tone="muted">
            {((distanceMeters ?? 0) / 1000).toFixed(1)} km, {kilocalories ?? 0}{' '}
            kcal
          </Text>
        </Card>
      )}
      {sleep && <SleepCard sleep={sleep} />}
      <ReadingsCard title="Heart rate" unit=" bpm" readings={heartRate} />
      <ReadingsCard title="Blood oxygen" unit=" %" readings={bloodOxygen} />
      <ReadingsCard title="Heart rate variability" unit=" ms" readings={hrv} />
      <ReadingsCard title="Stress level" unit="" readings={stress} />
    </>
  );
}

function ReadingsCard({
  title,
  unit,
  readings,
}: {
  title: string;
  unit: string;
  readings?: Readings | null;
}) {
  return readings ? (
    <Card>
      <Text variant="heading">{title}</Text>
      <Text>
        {`${readings.latest}${unit} at ${formatMinute(readings.latestMinute)}`}
      </Text>
      <Text variant="small" tone="muted">
        {formatRange(readings)}
      </Text>
    </Card>
  ) : null;
}

function SleepCard({ sleep }: { sleep: Sleep }) {
  const { startMinute, endMinute, deep, light, rem, awake } = sleep;
  const parts = Object.entries({ Deep: deep, Light: light, REM: rem, awake });
  return (
    <Card>
      <Text variant="heading">Sleep</Text>
      <Text>
        {`${formatDuration(deep + light + rem)}, from ${formatMinute(
          startMinute,
        )} to ${formatMinute(endMinute)}`}
      </Text>
      <Text variant="small" tone="muted">
        {parts
          .filter(([, minutes]) => minutes > 0)
          .map(([name, minutes]) => `${name} ${formatDuration(minutes)}`)
          .join(', ')}
      </Text>
    </Card>
  );
}

function Copy({
  syncing,
  onCopied,
}: {
  syncing: HealthType | null;
  onCopied: () => void;
}) {
  const { busy, error, run } = useAction();
  const [result, setResult] = useState<CopyResult | null>(null);

  const copy = async (deleteFromWatch: boolean) => {
    setResult(null);
    await run(async () =>
      setResult(await Watch.copyMeasurements(deleteFromWatch)),
    );
    // An attempt that failed half way has copied something as well.
    onCopied();
  };

  const copyAll = () =>
    confirm({
      title: 'Clear the watch after copying?',
      message:
        'Every batch is stored on this phone first and then deleted from the watch. boAt Crest can no longer get these measurements from the watch. This cannot be undone.',
      action: 'Copy and clear',
      destructive: true,
      onConfirm: () => copy(true),
    });

  return (
    <Card>
      <Text variant="heading" accessibilityLiveRegion="polite">
        {syncing ? `Copying ${KINDS[syncing]}` : 'Copy from the watch'}
      </Text>
      <Text variant="small" tone="muted">
        The watch hands out its measurements in batches, and repeats a batch
        until it is deleted. So the first button copies only the oldest batch of
        each kind, and changes nothing on the watch.
      </Text>
      <Button
        secondary
        label="Copy the oldest batch"
        disabled={busy || syncing !== null}
        onPress={() => copy(false)}
      />
      <Button
        label="Copy all and clear the watch"
        disabled={busy || syncing !== null}
        onPress={copyAll}
      />
      {result && (
        <Text accessibilityLiveRegion="polite">
          {`${result.received} records received, ${result.added} of them new`}
        </Text>
      )}
      {error && <Text tone="error">{error}</Text>}
    </Card>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12 },
});
