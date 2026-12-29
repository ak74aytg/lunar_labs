import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { LaneChart } from '../charts/LaneChart';
import { ShareBar } from '../charts/Meter';
import { Card } from '../ui/Card';
import { Icon } from '../ui/Icon';
import { Text } from '../ui/Text';
import { space } from '../ui/theme';
import { formatDuration, formatMinute } from '../watch/format';
import { SLEEP_KINDS } from '../watch/metrics';
import type { Sleep, SleepKind, SleepStage } from '../watch/types';

const LANES: SleepKind[] = ['AWAKE', 'REM', 'LIGHT', 'DEEP'];
const LANE_LOOKS = LANES.map(kind => SLEEP_KINDS[kind]);

/** The time of day at a minute that may be before midnight. */
const clock = (minute: number) => formatMinute((minute + 1440) % 1440);

export function SleepCard({
  sleep,
  stages,
}: {
  sleep: Sleep;
  stages: SleepStage[];
}) {
  const [selected, setSelected] = useState<number | null>(null);
  const { startMinute, endMinute, deep, light, rem, awake } = sleep;
  const spans = useMemo(
    () =>
      stages.map(stage => ({
        lane: LANES.indexOf(stage.kind),
        from: stage.startMinute,
        to: stage.endMinute,
      })),
    [stages],
  );
  const ticks = useMemo(
    () =>
      spans.length > 0
        ? hoursWithin(spans[0].from, spans[spans.length - 1].to)
        : [],
    [spans],
  );
  const stage = selected === null ? undefined : stages[selected];
  const value = formatDuration(
    stage ? stage.endMinute - stage.startMinute : deep + light + rem,
  );
  const detail = stage
    ? `${SLEEP_KINDS[stage.kind].label}, ${clock(stage.startMinute)} to ${clock(
        stage.endMinute,
      )}`
    : `Asleep, from ${formatMinute(startMinute)} to ${formatMinute(endMinute)}`;

  return (
    <Card>
      <View style={styles.head}>
        <Icon name="moon" />
        <Text variant="heading">Sleep</Text>
      </View>
      <View>
        <Text variant="value">{value}</Text>
        <Text variant="small" tone="muted">
          {detail}
        </Text>
      </View>
      {spans.length > 0 && (
        <LaneChart
          lanes={LANE_LOOKS}
          spans={spans}
          ticks={ticks}
          label="Stages of sleep"
          valueText={`${value}, ${detail}`}
          selected={selected}
          onSelect={setSelected}
        />
      )}
      <ShareBar
        parts={[
          { ...SLEEP_KINDS.DEEP, value: deep, text: formatDuration(deep) },
          { ...SLEEP_KINDS.LIGHT, value: light, text: formatDuration(light) },
          { ...SLEEP_KINDS.REM, value: rem, text: formatDuration(rem) },
          { ...SLEEP_KINDS.AWAKE, value: awake, text: formatDuration(awake) },
        ]}
      />
    </Card>
  );
}

/** Every second full hour, or every one of a short sleep. */
function hoursWithin(from: number, to: number) {
  const step = to - from > 300 ? 120 : 60;
  const ticks = [];
  for (let at = Math.ceil(from / step) * step; at <= to; at += step) {
    ticks.push({ at, label: clock(at) });
  }
  return ticks;
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
