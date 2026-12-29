import { Pressable, StyleSheet, View } from 'react-native';
import { useDays } from '../hooks/useDay';
import { IconButton } from '../ui/Button';
import { Row } from '../ui/Card';
import { Text } from '../ui/Text';
import { radius, space, useTheme } from '../ui/theme';
import { formatDay, parseDate } from '../watch/format';
import { describeDay } from '../watch/metrics';
import type { Day } from '../watch/types';

const WEEK = 7;
const BAR = 34;

/** Seven days to choose from, each with a bar for its steps. */
export function WeekStrip({
  daysAgo,
  version,
  onChange,
}: {
  daysAgo: number;
  version: number;
  onChange: (daysAgo: number) => void;
}) {
  const until = Math.floor(daysAgo / WEEK) * WEEK;
  const { value } = useDays(WEEK, until, version);
  const days = value?.days ?? [];
  const shownUntil = value?.until ?? until;
  const highest = Math.max(1, ...days.map(day => day.steps ?? 0));
  const first = days[0];
  const last = days[days.length - 1];

  return (
    <View>
      <Row style={styles.head}>
        <Text variant="small" tone="muted" style={styles.grow}>
          {first && last
            ? `${short(first.date)} to ${short(last.date)}, steps`
            : ''}
        </Text>
        <IconButton
          icon="left"
          label="Week before"
          onPress={() => onChange(daysAgo + WEEK)}
        />
        <IconButton
          icon="right"
          label="Week after"
          disabled={until === 0}
          onPress={() => onChange(daysAgo - WEEK)}
        />
      </Row>
      <View style={styles.week}>
        {days.map((day, index) => {
          const ago = shownUntil + WEEK - 1 - index;
          return (
            <DayCell
              key={day.date}
              day={day}
              daysAgo={ago}
              share={(day.steps ?? 0) / highest}
              selected={ago === daysAgo}
              onPress={() => onChange(ago)}
            />
          );
        })}
      </View>
    </View>
  );
}

function DayCell({
  day,
  daysAgo,
  share,
  selected,
  onPress,
}: {
  day: Day;
  daysAgo: number;
  share: number;
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const date = parseDate(day.date);
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={`${formatDay(day.date, daysAgo)}, ${describeDay(
        'steps',
        day,
      )}`}
      onPress={onPress}
      style={[
        styles.day,
        { backgroundColor: selected ? theme.surface : theme.background },
      ]}
    >
      <View style={styles.bar}>
        <View
          style={[
            styles.fill,
            {
              height: Math.max(3, share * BAR),
              backgroundColor: share > 0 ? theme.steps : theme.border,
            },
          ]}
        />
      </View>
      <Text variant="small" tone="muted">
        {date.toLocaleDateString(undefined, { weekday: 'narrow' })}
      </Text>
      <Text variant="label" tone={selected ? 'text' : 'muted'}>
        {date.getDate()}
      </Text>
    </Pressable>
  );
}

const short = (date: string) =>
  parseDate(date).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
  });

const styles = StyleSheet.create({
  head: { alignItems: 'center', flexWrap: 'nowrap', gap: 0 },
  grow: { flex: 1 },
  week: { flexDirection: 'row', gap: 2, minHeight: BAR + 58 },
  day: {
    flex: 1,
    alignItems: 'center',
    borderRadius: radius.md,
    paddingVertical: space.sm,
  },
  bar: { height: BAR, justifyContent: 'flex-end', marginBottom: space.xs },
  fill: { width: 10, borderTopStartRadius: 4, borderTopEndRadius: 4 },
});
