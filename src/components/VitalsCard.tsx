import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { LineChart } from '../charts/LineChart';
import { Card, Row } from '../ui/Card';
import { Chip } from '../ui/Chip';
import { Text } from '../ui/Text';
import { space } from '../ui/theme';
import { formatMinute } from '../watch/format';
import { formatValue, METRICS, VITALS, type Vital } from '../watch/metrics';
import type { Day, Point, Readings, Timeline } from '../watch/types';

const WHOLE_DAY = [0, 1440] as const;
const HOURS = [0, 6, 12, 18, 24].map(hour => ({
  at: hour * 60,
  label: `${hour}:00`,
}));
/** Without a measurement for this long, the line would only be a guess. */
const GAP_MINUTES = 120;

/** The readings of a day, one kind at a time. */
export function VitalsCard({
  day,
  timeline,
}: {
  day: Day;
  timeline: Timeline;
}) {
  const [wanted, setWanted] = useState<Vital>('heartRate');
  const available = VITALS.filter(vital => day[vital]);
  if (available.length === 0) {
    return null;
  }
  const vital = available.includes(wanted) ? wanted : available[0];
  return (
    <Card>
      <Row>
        {available.map(it => (
          <Chip
            key={it}
            role="radio"
            label={METRICS[it].short}
            dot={METRICS[it].color}
            value={it === vital}
            onChange={() => setWanted(it)}
          />
        ))}
      </Row>
      <Readout
        key={`${day.date} ${vital}`}
        vital={vital}
        readings={day[vital]!}
        points={timeline[vital]}
      />
    </Card>
  );
}

function Readout({
  vital,
  readings,
  points,
}: {
  vital: Vital;
  readings: Readings;
  points: Point[];
}) {
  const [selected, setSelected] = useState<number | null>(null);
  const line = useMemo(
    () => points.map(({ minute, value }) => ({ x: minute, y: value })),
    [points],
  );
  const point =
    selected !== null && selected < points.length
      ? points[selected]
      : { minute: readings.latestMinute, value: readings.latest };
  const shown = `${formatValue(vital, point.value)} at ${formatMinute(
    point.minute,
  )}`;
  return (
    <>
      <View>
        <Text variant="value">{formatValue(vital, point.value)}</Text>
        <Text variant="small" tone="muted">
          {`${selected === null ? 'Latest, ' : ''}at ${formatMinute(
            point.minute,
          )}`}
        </Text>
      </View>
      {points.length > 0 && (
        <LineChart
          points={line}
          domain={WHOLE_DAY}
          ticks={HOURS}
          gap={GAP_MINUTES}
          color={METRICS[vital].color}
          label={`${METRICS[vital].label} over the day`}
          valueText={shown}
          selected={selected}
          onSelect={setSelected}
        />
      )}
      <View style={styles.stats}>
        <Stat label="Lowest" value={formatValue(vital, readings.min)} />
        <Stat label="Average" value={formatValue(vital, readings.average)} />
        <Stat label="Highest" value={formatValue(vital, readings.max)} />
      </View>
      <Text variant="small" tone="muted">
        {readings.count === 1
          ? 'The only measurement'
          : `From ${readings.count} measurements`}
      </Text>
    </>
  );
}

export function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text variant="small" tone="muted">
        {label}
      </Text>
      <Text variant="label">{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', gap: space.md },
  stat: { flex: 1, gap: 2 },
});
