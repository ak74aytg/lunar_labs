import type { Column } from '../charts/ColumnChart';
import type { IconName } from '../ui/Icon';
import type { ThemeColor } from '../ui/theme';
import { formatDuration } from './format';
import type { Day, Readings, SleepKind, Timeline } from './types';

export type Vital = 'heartRate' | 'bloodOxygen' | 'hrv' | 'stress';
export type Metric = 'steps' | 'sleep' | Vital;

type Look = {
  label: string;
  /** For where there is little room. */
  short: string;
  /** With a space in front if there is one. */
  unit: string;
  icon: IconName;
  color: ThemeColor;
};

export const METRICS: Record<Metric, Look> = {
  steps: {
    label: 'Steps',
    short: 'Steps',
    unit: ' steps',
    icon: 'steps',
    color: 'steps',
  },
  sleep: {
    label: 'Sleep',
    short: 'Sleep',
    unit: '',
    icon: 'moon',
    color: 'sleep',
  },
  heartRate: {
    label: 'Heart rate',
    short: 'Heart',
    unit: ' bpm',
    icon: 'heart',
    color: 'heartRate',
  },
  bloodOxygen: {
    label: 'Blood oxygen',
    short: 'Oxygen',
    unit: ' %',
    icon: 'drop',
    color: 'bloodOxygen',
  },
  hrv: { label: 'HRV', short: 'HRV', unit: ' ms', icon: 'pulse', color: 'hrv' },
  stress: {
    label: 'Stress',
    short: 'Stress',
    unit: '',
    icon: 'gauge',
    color: 'stress',
  },
};

export const ALL_METRICS = Object.keys(METRICS) as Metric[];
export const VITALS: Vital[] = ['heartRate', 'bloodOxygen', 'hrv', 'stress'];

export const SLEEP_KINDS: Record<
  SleepKind,
  { label: string; color: ThemeColor }
> = {
  DEEP: { label: 'Deep', color: 'deep' },
  LIGHT: { label: 'Light', color: 'light' },
  REM: { label: 'REM', color: 'rem' },
  AWAKE: { label: 'Awake', color: 'awake' },
};

const isVital = (metric: Metric): metric is Vital =>
  metric !== 'steps' && metric !== 'sleep';

/** The one number that stands for a day, or null if nothing is known. Sleep is in minutes. */
export function dayValue(metric: Metric, day: Day): number | null {
  if (metric === 'steps') {
    return day.steps ?? null;
  }
  if (metric === 'sleep') {
    return day.sleep ? day.sleep.deep + day.sleep.light + day.sleep.rem : null;
  }
  return day[metric]?.average ?? null;
}

export const formatValue = (metric: Metric, value: number): string =>
  metric === 'sleep'
    ? formatDuration(value)
    : `${value.toLocaleString()}${METRICS[metric].unit}`;

/** What a day says about a metric, in words. */
export function describeDay(metric: Metric, day: Day): string {
  const value = dayValue(metric, day);
  if (value === null) {
    return 'No measurements';
  }
  const readings = isVital(metric) ? day[metric] : null;
  return readings
    ? `${readings.min} to ${readings.max}, average ${formatValue(
        metric,
        value,
      )}`
    : formatValue(metric, value);
}

/** Sleep is drawn in hours, so that the axis has round numbers. */
export function dayColumn(metric: Metric, day: Day, label?: string): Column {
  const column = { key: day.date, label, parts: [] };
  const { color } = METRICS[metric];
  if (metric === 'steps') {
    return day.steps
      ? { ...column, parts: [{ from: 0, to: day.steps, color }] }
      : column;
  }
  if (metric === 'sleep') {
    if (!day.sleep) {
      return column;
    }
    const { deep, light, rem, awake } = day.sleep;
    let from = 0;
    const parts = (
      [
        [deep, 'deep'],
        [light, 'light'],
        [rem, 'rem'],
        [awake, 'awake'],
      ] as const
    )
      .filter(([minutes]) => minutes > 0)
      .map(([minutes, part]) => {
        const start = from;
        from += minutes / 60;
        return { from: start, to: from, color: part };
      });
    return { ...column, parts };
  }
  const readings = day[metric];
  return readings
    ? {
        ...column,
        parts: [{ from: readings.min, to: readings.max, color }],
        dot: readings.average,
      }
    : column;
}

export type Stats = {
  average: number;
  highest: number;
  lowest: number;
  /** The number of days with measurements. */
  days: number;
};

/** Days without measurements do not count. For vitals, all single measurements do. */
export function trendStats(metric: Metric, days: Day[]): Stats | null {
  if (isVital(metric)) {
    const all = days.flatMap((day): Readings[] => {
      const readings = day[metric];
      return readings ? [readings] : [];
    });
    if (all.length === 0) {
      return null;
    }
    const count = all.reduce((sum, it) => sum + it.count, 0);
    const total = all.reduce((sum, it) => sum + it.average * it.count, 0);
    return {
      average: Math.round(total / count),
      highest: Math.max(...all.map(it => it.max)),
      lowest: Math.min(...all.map(it => it.min)),
      days: all.length,
    };
  }
  const values = days
    .map(day => dayValue(metric, day))
    .filter(value => value !== null);
  return values.length === 0
    ? null
    : {
        average: Math.round(
          values.reduce((sum, it) => sum + it, 0) / values.length,
        ),
        highest: Math.max(...values),
        lowest: Math.min(...values),
        days: values.length,
      };
}

/** What happened in one hour of the day, apart from the steps. */
export function describeHour(timeline: Timeline, hour: number): string | null {
  const from = hour * 60;
  const until = from + 60;
  const beats = timeline.heartRate.filter(
    ({ minute }) => minute >= from && minute < until,
  );
  if (beats.length > 0) {
    const sum = beats.reduce((total, { value }) => total + value, 0);
    return `${Math.round(sum / beats.length)} bpm`;
  }
  const asleep = timeline.sleep
    .filter(({ kind }) => kind !== 'AWAKE')
    // The evening before is on the same face.
    .flatMap(stage => [stage, shift(stage)])
    .reduce(
      (total, { startMinute, endMinute }) =>
        total +
        Math.max(0, Math.min(endMinute, until) - Math.max(startMinute, from)),
      0,
    );
  return asleep > 0 ? `${asleep} min asleep` : null;
}

const shift = ({
  startMinute,
  endMinute,
}: {
  startMinute: number;
  endMinute: number;
}) => ({ startMinute: startMinute + 1440, endMinute: endMinute + 1440 });
