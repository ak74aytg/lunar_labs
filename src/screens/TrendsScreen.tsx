import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { ColumnChart } from '../charts/ColumnChart';
import { Key } from '../components/DialCard';
import { Screen } from '../components/Screen';
import { Stat } from '../components/VitalsCard';
import { useDays } from '../hooks/useDay';
import { useStepGoal } from '../hooks/useStepGoal';
import { Button, IconButton } from '../ui/Button';
import { Card, Row } from '../ui/Card';
import { Chip } from '../ui/Chip';
import { Header } from '../ui/Header';
import { EmptyState, ErrorNotice } from '../ui/Notice';
import { Segmented } from '../ui/Segmented';
import { Skeleton } from '../ui/Skeleton';
import { Text } from '../ui/Text';
import { space, useTheme } from '../ui/theme';
import { formatDay, parseDate } from '../watch/format';
import {
  ALL_METRICS,
  dayColumn,
  dayValue,
  describeDay,
  formatValue,
  METRICS,
  SLEEP_KINDS,
  trendStats,
  type Metric,
} from '../watch/metrics';
import type { Day } from '../watch/types';

const RANGES = [
  { value: 7, label: '7 days' },
  { value: 30, label: '30 days' },
] as const;

/** How the days compare. Works without a connection. */
export function TrendsScreen({
  version,
  onOpenDay,
}: {
  version: number;
  onOpenDay: (daysAgo: number) => void;
}) {
  const [metric, setMetric] = useState<Metric>('steps');
  const [range, setRange] = useState<number>(7);
  const [until, setUntil] = useState(0);
  const { value, error, loading } = useDays(range, until, version);

  return (
    <Screen>
      <Header title="Trends" />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.bleed}
        contentContainerStyle={styles.metrics}
      >
        {ALL_METRICS.map(it => (
          <Chip
            key={it}
            role="radio"
            label={METRICS[it].label}
            dot={METRICS[it].color}
            value={it === metric}
            onChange={() => setMetric(it)}
          />
        ))}
      </ScrollView>
      <Segmented
        label="Period"
        options={RANGES}
        value={range}
        onChange={next => {
          setRange(next);
          setUntil(0);
        }}
      />
      {error && <ErrorNotice message={error} />}
      {value === null && !error && <Skeleton height={420} />}
      {value && (
        <View style={loading && styles.old}>
          <Trend
            key={`${metric} ${value.days.length} ${value.until}`}
            metric={metric}
            days={value.days}
            until={value.until}
            onMove={by => setUntil(Math.max(0, until + by * range))}
            onOpenDay={onOpenDay}
          />
        </View>
      )}
    </Screen>
  );
}

function Trend({
  metric,
  days,
  until,
  onMove,
  onOpenDay,
}: {
  metric: Metric;
  /** The oldest first. */
  days: Day[];
  until: number;
  onMove: (by: 1 | -1) => void;
  onOpenDay: (daysAgo: number) => void;
}) {
  const [selected, setSelected] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const goal = useStepGoal();
  const theme = useTheme();
  const stats = useMemo(() => trendStats(metric, days), [metric, days]);
  const columns = useMemo(
    () =>
      days.map((day, index) => {
        const week = days.length <= 7;
        const labelled = week || (days.length - 1 - index) % 7 === 0;
        return dayColumn(
          metric,
          day,
          labelled
            ? parseDate(day.date).toLocaleDateString(
                undefined,
                week
                  ? { weekday: 'short' }
                  : { day: 'numeric', month: 'short' },
              )
            : undefined,
        );
      }),
    [metric, days],
  );
  const ago = (index: number) => until + days.length - 1 - index;
  const name = (index: number) => formatDay(days[index].date, ago(index));
  const reference = metric === 'steps' ? goal : null;

  const chosen = selected === null ? null : days[selected];
  const chosenValue = chosen && dayValue(metric, chosen);
  const headline = chosen
    ? chosenValue === null
      ? 'No measurements'
      : formatValue(metric, chosenValue)
    : stats
    ? formatValue(metric, stats.average)
    : 'No measurements';
  const detail = chosen
    ? `${name(selected!)}${
        metric === 'steps' || metric === 'sleep' ? '' : ', average'
      }`
    : stats
    ? `Average of ${stats.days} ${stats.days === 1 ? 'day' : 'days'}`
    : 'In this period';

  return (
    <Card>
      <View style={styles.head}>
        <View style={styles.grow}>
          <Text variant="value" numberOfLines={1} adjustsFontSizeToFit>
            {headline}
          </Text>
          <Text variant="small" tone="muted">
            {detail}
          </Text>
        </View>
        <IconButton
          icon="left"
          label="Earlier period"
          onPress={() => onMove(1)}
        />
        <IconButton
          icon="right"
          label="Later period"
          disabled={until === 0}
          onPress={() => onMove(-1)}
        />
      </View>
      {stats === null ? (
        <EmptyState
          icon={METRICS[metric].icon}
          title="Nothing in this period"
          message={`This phone has no measurements of ${METRICS[
            metric
          ].label.toLowerCase()} for these days.`}
        />
      ) : (
        <>
          <ColumnChart
            columns={columns}
            floating={metric !== 'steps' && metric !== 'sleep'}
            reference={reference}
            label={`${METRICS[metric].label} by day`}
            valueText={`${detail}: ${
              chosen ? describeDay(metric, chosen) : headline
            }`}
            selected={selected}
            onSelect={setSelected}
          />
          {metric === 'sleep' && (
            <Row style={styles.keys}>
              {Object.values(SLEEP_KINDS).map(kind => (
                <Key key={kind.label} {...kind} />
              ))}
            </Row>
          )}
          {metric === 'sleep' && (
            <Text variant="small" tone="muted">
              Hours by stage. The value above leaves out the time awake.
            </Text>
          )}
          {reference !== null && (
            <Text variant="small" tone="muted">
              {`Dashed line: your goal of ${reference.toLocaleString()} steps`}
            </Text>
          )}
          {metric !== 'steps' && metric !== 'sleep' && (
            <Text variant="small" tone="muted">
              Bars go from the lowest to the highest value of a day. The dot is
              the average.
            </Text>
          )}
          <View style={styles.stats}>
            <Stat label="Lowest" value={formatValue(metric, stats.lowest)} />
            <Stat label="Average" value={formatValue(metric, stats.average)} />
            <Stat label="Highest" value={formatValue(metric, stats.highest)} />
          </View>
          {selected !== null && (
            <Button
              icon="today"
              label="Show this day"
              onPress={() => onOpenDay(ago(selected))}
            />
          )}
          <Button
            look="quiet"
            icon="list"
            label={table ? 'Hide the table' : 'Show as a table'}
            onPress={() => setTable(!table)}
          />
          {table && (
            <View>
              {days
                .map((day, index) => (
                  <View
                    key={day.date}
                    accessible
                    style={[styles.line, { borderTopColor: theme.border }]}
                  >
                    <Text variant="small" tone="muted">
                      {name(index)}
                    </Text>
                    <Text variant="small" style={styles.cell}>
                      {describeDay(metric, day)}
                    </Text>
                  </View>
                ))
                .reverse()}
            </View>
          )}
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  bleed: { marginHorizontal: -space.lg, flexGrow: 0 },
  metrics: { paddingHorizontal: space.lg, gap: space.sm },
  old: { opacity: 0.6 },
  head: { flexDirection: 'row', alignItems: 'center' },
  grow: { flex: 1 },
  keys: { gap: space.md },
  stats: { flexDirection: 'row', gap: space.md },
  line: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: space.md,
    paddingVertical: space.sm + 2,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  cell: { flexShrink: 1, textAlign: 'right', fontVariant: ['tabular-nums'] },
});
