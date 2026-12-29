import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { DayPicker } from '../components/DayPicker';
import { Screen } from '../components/Screen';
import { useSetting, type Setting } from '../hooks/useSetting';
import { Button } from '../ui/Button';
import { Card, Row } from '../ui/Card';
import { Chip } from '../ui/Chip';
import { Field } from '../ui/Field';
import { Header } from '../ui/Header';
import type { IconName } from '../ui/Icon';
import { ListRow } from '../ui/ListRow';
import { RangeSlider } from '../ui/RangeSlider';
import { Segmented } from '../ui/Segmented';
import { Switch } from '../ui/Switch';
import { Text } from '../ui/Text';
import { space } from '../ui/theme';
import { useToast } from '../ui/Toast';
import {
  formatDays,
  formatMinute,
  parseMinute,
  parseWhole,
} from '../watch/format';
import {
  parseProfile,
  parseSchedule,
  profileForm,
  scheduleForm,
  type ProfileForm,
  type ScheduleForm,
} from '../watch/forms';
import type {
  Gender,
  Profile,
  Schedule,
  ScheduleSetting,
} from '../watch/types';
import { Watch } from '../watch/Watch';

const LAST_MINUTE = 1439;

export function SettingsScreen({
  schedules,
  onClose,
}: {
  schedules: ScheduleSetting[];
  onClose: () => void;
}) {
  return (
    <Screen>
      <Header title="Watch settings" onBack={onClose} />
      <Text tone="muted">
        This page shows what is set on the watch. Nothing changes until you save
        it.
      </Text>
      <SettingCard setting={STEP_GOAL} icon="flag">
        {(form, change) => (
          <Field
            numeric
            large
            label="Steps per day"
            value={form.steps}
            onChangeText={steps => change({ steps })}
            onStep={by => change({ steps: stepped(form.steps, by * 500, 500) })}
          />
        )}
      </SettingCard>
      <SettingCard setting={TIME_FORMAT} icon="today">
        {(form, change) => (
          <Segmented
            label="Time format"
            options={TIME_FORMATS}
            value={form.hour12 ? 12 : 24}
            onChange={hours => change({ hour12: hours === 12 })}
          />
        )}
      </SettingCard>
      <SettingCard setting={PROFILE} icon="person">
        {(form, change) => (
          <>
            <Row>
              {GENDERS.map(([gender, label]) => (
                <Chip
                  key={gender}
                  role="radio"
                  label={label}
                  value={form.gender === gender}
                  onChange={() => change({ gender })}
                />
              ))}
            </Row>
            <Field
              numeric
              label="Age"
              suffix="years"
              value={form.age}
              onChangeText={age => change({ age })}
              onStep={by => change({ age: stepped(form.age, by, 1) })}
            />
            <Field
              numeric
              label="Height"
              suffix="cm"
              value={form.height}
              onChangeText={height => change({ height })}
              onStep={by => change({ height: stepped(form.height, by, 50) })}
            />
            <Field
              numeric
              label="Weight"
              suffix="kg"
              value={form.weight}
              onChangeText={weight => change({ weight })}
              onStep={by => change({ weight: stepped(form.weight, by, 20) })}
            />
          </>
        )}
      </SettingCard>
      {schedules.map(schedule => (
        <ScheduleCard key={schedule} schedule={schedule} />
      ))}
    </Screen>
  );
}

/** What a tap on plus or minus makes of a field. */
const stepped = (text: string, by: number, min: number): string =>
  String(Math.max(min, (Number(text) || 0) + by));

function ScheduleCard({ schedule }: { schedule: ScheduleSetting }) {
  const setting = useMemo(() => scheduleSetting(schedule), [schedule]);
  return (
    <SettingCard setting={setting} icon={SCHEDULES[schedule].icon}>
      {(form, change) => (
        <>
          <View style={styles.line}>
            <Text variant="label" style={styles.grow}>
              {form.enabled ? 'On' : 'Off'}
            </Text>
            <Switch
              label={setting.title}
              value={form.enabled}
              onChange={enabled => change({ enabled })}
            />
          </View>
          <RangeSlider
            start={parseMinute(form.start) ?? 0}
            end={parseMinute(form.end) ?? LAST_MINUTE}
            max={LAST_MINUTE}
            step={15}
            onChange={({ start, end }) =>
              change({
                ...(start !== undefined && { start: formatMinute(start) }),
                ...(end !== undefined && { end: formatMinute(end) }),
              })
            }
          />
          <View style={styles.line}>
            <View style={styles.grow}>
              <Field
                numeric
                label="From"
                value={form.start}
                onChangeText={start => change({ start })}
              />
            </View>
            <View style={styles.grow}>
              <Field
                numeric
                label="To"
                value={form.end}
                onChangeText={end => change({ end })}
              />
            </View>
          </View>
          {form.interval !== null && (
            <Field
              numeric
              label="Every"
              suffix="minutes"
              value={form.interval}
              onChangeText={interval => change({ interval })}
              onStep={by =>
                change({ interval: stepped(form.interval ?? '', by * 5, 5) })
              }
            />
          )}
          {form.days !== null && (
            <DayPicker days={form.days} onChange={days => change({ days })} />
          )}
        </>
      )}
    </SettingCard>
  );
}

/** One line that says what is set, and unfolds to change it. */
function SettingCard<T, F>({
  setting,
  icon,
  children,
}: {
  setting: Setting<T, F>;
  icon: IconName;
  children: (form: F, change: (fields: Partial<F>) => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const toast = useToast();
  const current = useSetting(setting);
  const { form, valid, unknown, changed, busy, error, saved } = current;
  const name = setting.title.toLowerCase();

  useEffect(() => {
    if (saved) {
      toast(`Saved on the watch: ${name}`);
    }
  }, [saved, toast, name]);

  const detail = () => {
    if (form === null) {
      return 'Reading from the watch';
    }
    if (unknown) {
      return 'Not known';
    }
    return changed ? 'Changed, but not saved yet' : setting.summary(form);
  };

  return (
    <Card>
      <ListRow
        icon={icon}
        label={setting.title}
        detail={detail()}
        expanded={open}
        disabled={form === null}
        onPress={() => setOpen(!open)}
      />
      {error && <Text tone="error">{error}</Text>}
      {open && form !== null && (
        <>
          {setting.help && (
            <Text variant="small" tone="muted">
              {setting.help}
            </Text>
          )}
          {children(form, current.change)}
          {unknown && (
            <>
              <Text tone="muted">
                The values above are not the ones on the watch. Saving replaces
                those.
              </Text>
              <Button
                look="quiet"
                label="Read again"
                disabled={busy}
                onPress={current.read}
              />
            </>
          )}
          <Button
            label={`Save ${name}`}
            busy={busy}
            disabled={busy || !valid || !(changed || unknown)}
            onPress={current.save}
          />
        </>
      )}
    </Card>
  );
}

const TIME_FORMATS = [
  { value: 24, label: '24 hours' },
  { value: 12, label: 'AM and PM' },
] as const;

const STEP_GOAL: Setting<number, { steps: string }> = {
  title: 'Step goal',
  read: Watch.stepGoal,
  write: Watch.setStepGoal,
  toForm: steps => ({ steps: String(steps) }),
  summary: ({ steps }) => `${Number(steps).toLocaleString()} steps per day`,
  parse: ({ steps }) => parseWhole(steps, 1, 100_000),
  blank: { steps: '' },
};

const TIME_FORMAT: Setting<boolean, { hour12: boolean }> = {
  title: 'Time format',
  read: Watch.hour12,
  write: Watch.setHour12,
  toForm: hour12 => ({ hour12 }),
  summary: ({ hour12 }) => (hour12 ? 'AM and PM' : '24 hours'),
  parse: ({ hour12 }) => hour12,
  blank: { hour12: false },
};

const GENDERS: [Gender, string][] = [
  ['FEMALE', 'Female'],
  ['MALE', 'Male'],
  ['UNSPECIFIED', 'Not specified'],
];

const PROFILE: Setting<Profile, ProfileForm> = {
  title: 'Your profile',
  help: 'The watch uses this to estimate distance and calories.',
  read: Watch.profile,
  write: Watch.setProfile,
  toForm: profileForm,
  summary: ({ age, height, weight }) =>
    `${age} years, ${height} cm, ${weight} kg`,
  parse: parseProfile,
  blank: { gender: 'UNSPECIFIED', age: '', height: '', weight: '' },
};

const WHOLE_DAY = { enabled: false, start: '00:00', end: '23:59' };
const MEASUREMENT = { ...WHOLE_DAY, interval: '30', days: null };
const REMINDER = {
  enabled: false,
  start: '09:00',
  end: '21:00',
  interval: '60',
  days: [0, 1, 2, 3, 4, 5, 6],
};
const SWITCH = { ...WHOLE_DAY, interval: null, days: null };

const SCHEDULES: Record<
  ScheduleSetting,
  { title: string; icon: IconName; blank: ScheduleForm }
> = {
  HEART_RATE: {
    title: 'Heart rate measurement',
    icon: 'heart',
    blank: MEASUREMENT,
  },
  STRESS: { title: 'Stress measurement', icon: 'gauge', blank: MEASUREMENT },
  HRV: {
    title: 'Heart rate variability measurement',
    icon: 'pulse',
    blank: MEASUREMENT,
  },
  RAISE_TO_WAKE: { title: 'Raise to wake', icon: 'hand', blank: SWITCH },
  QUIET_HOURS: { title: 'Do not disturb', icon: 'quiet', blank: SWITCH },
  MOVE_REMINDER: { title: 'Reminder to move', icon: 'walk', blank: REMINDER },
  WATER_REMINDER: { title: 'Reminder to drink', icon: 'drop', blank: REMINDER },
};

/** The watch reports a reminder that was never set up as all zeros. */
const neverSet = ({ enabled, startMinute, endMinute, days }: Schedule) =>
  !enabled && startMinute === endMinute && days?.length === 0;

const scheduleSetting = (
  schedule: ScheduleSetting,
): Setting<Schedule, ScheduleForm> => ({
  ...SCHEDULES[schedule],
  read: () => Watch.schedule(schedule),
  write: value => Watch.setSchedule(schedule, value),
  toForm: value =>
    neverSet(value) ? SCHEDULES[schedule].blank : scheduleForm(value),
  summary: summarize,
  parse: parseSchedule,
});

function summarize({ enabled, start, end, interval, days }: ScheduleForm) {
  if (!enabled) {
    return 'Off';
  }
  return [
    `${start} to ${end}`,
    interval !== null && `every ${interval} min`,
    days !== null && (days.length > 0 ? formatDays(days) : 'on no day'),
  ]
    .filter(Boolean)
    .join(', ');
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  grow: { flex: 1 },
});
