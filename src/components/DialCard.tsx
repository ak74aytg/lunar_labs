import { useMemo, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { DayDial } from '../charts/DayDial';
import { Meter } from '../charts/Meter';
import { useAction } from '../hooks/useAction';
import { useStepGoal } from '../hooks/useStepGoal';
import { Button } from '../ui/Button';
import { Text } from '../ui/Text';
import { space, useTheme, type ThemeColor } from '../ui/theme';
import { formatMinute } from '../watch/format';
import { describeHour, SLEEP_KINDS } from '../watch/metrics';
import type { Day, Timeline } from '../watch/types';
import { Watch } from '../watch/Watch';

const LARGEST = 360;
/** The middle of the dial does not grow with the text size of the phone. */
const LIMITED = { maxFontSizeMultiplier: 1.15 };

/** The day on the face of a watch: steps by hour, with the night around them. */
export function DialCard({
  day,
  timeline,
  today,
  canAsk,
}: {
  day: Day;
  timeline: Timeline;
  today: boolean;
  /** The watch can be asked for its step goal. */
  canAsk: boolean;
}) {
  const { width } = useWindowDimensions();
  const [hour, setHour] = useState<number | null>(null);
  const size = Math.min(LARGEST, width - 2 * space.lg);
  const now = new Date();
  const arcs = useMemo(
    () =>
      timeline.sleep.map(({ kind, startMinute, endMinute }) => ({
        from: startMinute,
        to: endMinute,
        color: SLEEP_KINDS[kind].color,
      })),
    [timeline],
  );

  const total = day.steps ?? 0;
  const inHour = hour === null ? 0 : timeline.steps?.[hour] ?? 0;
  const title =
    hour === null
      ? 'Whole day'
      : `${formatMinute(hour * 60)} to ${formatMinute(hour * 60 + 59)}`;
  const steps = hour === null ? total : inHour;
  const detail =
    hour === null
      ? `${((day.distanceMeters ?? 0) / 1000).toFixed(1)} km, ${
          day.kilocalories ?? 0
        } kcal`
      : describeHour(timeline, hour) ?? '';
  const kinds = Object.entries(SLEEP_KINDS).filter(([kind]) =>
    timeline.sleep.some(stage => stage.kind === kind),
  );

  return (
    <View style={styles.card}>
      <DayDial
        size={size}
        hours={timeline.steps ?? null}
        color="steps"
        arcs={arcs}
        now={today ? now.getHours() * 60 + now.getMinutes() : null}
        label="Steps and sleep by hour"
        valueText={[title, `${steps.toLocaleString()} steps`, detail]
          .filter(Boolean)
          .join(', ')}
        selected={hour}
        onSelect={setHour}
      >
        <Text variant="small" tone="muted" {...LIMITED}>
          {title}
        </Text>
        <Text
          variant="hero"
          numberOfLines={1}
          adjustsFontSizeToFit
          style={styles.steps}
          {...LIMITED}
        >
          {steps.toLocaleString()}
        </Text>
        <Text variant="small" {...LIMITED}>
          steps
        </Text>
        <Text variant="small" tone="muted" numberOfLines={1} {...LIMITED}>
          {detail}
        </Text>
      </DayDial>
      <View style={styles.legend}>
        <Key color="steps" label="Steps by hour" />
        {kinds.map(([kind, { color, label }]) => (
          <Key key={kind} color={color} label={label} />
        ))}
      </View>
      <Goal steps={total} canAsk={canAsk} />
    </View>
  );
}

function Goal({ steps, canAsk }: { steps: number; canAsk: boolean }) {
  const goal = useStepGoal();
  const { busy, error, run } = useAction();
  if (goal === null) {
    return canAsk ? (
      <>
        <Button
          look="quiet"
          icon="flag"
          label="Show my step goal"
          busy={busy}
          disabled={busy}
          onPress={() =>
            run(async () => {
              await Watch.stepGoal();
            })
          }
        />
        {error && <Text tone="error">{error}</Text>}
      </>
    ) : null;
  }
  return (
    <View style={styles.goal}>
      <Meter value={steps / goal} color="steps" />
      <Text variant="small" tone="muted" style={styles.center}>
        {steps >= goal
          ? `Goal of ${goal.toLocaleString()} steps reached`
          : `${Math.floor(
              (steps / goal) * 100,
            )} % of your goal of ${goal.toLocaleString()} steps`}
      </Text>
    </View>
  );
}

export function Key({ color, label }: { color: ThemeColor; label: string }) {
  const theme = useTheme();
  return (
    <View style={styles.key}>
      <View style={[styles.dot, { backgroundColor: theme[color] }]} />
      <Text variant="small" tone="muted">
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { alignItems: 'center', gap: space.md, paddingVertical: space.sm },
  steps: { fontSize: 44, lineHeight: 50 },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: space.md,
  },
  key: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  goal: { alignSelf: 'stretch', gap: space.sm },
  center: { textAlign: 'center' },
});
