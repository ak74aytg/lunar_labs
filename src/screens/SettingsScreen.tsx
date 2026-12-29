import { useMemo, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { DayPicker } from '../components/DayPicker';
import { Button, Card, Field, Row, Text, Toggle } from '../components/ui';
import { useSetting, type Setting } from '../hooks/useSetting';
import { parseWhole } from '../watch/format';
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

export function SettingsScreen({
  schedules,
  onClose,
}: {
  schedules: ScheduleSetting[];
  onClose: () => void;
}) {
  return (
    <ScrollView
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <Button secondary label="Back" onPress={onClose} />
      <Text variant="title">Watch settings</Text>
      <Text tone="muted">
        This page shows what is set on the watch. Nothing changes until you save
        it. You can type a time without the colon, for example 2230.
      </Text>
      <SettingCard setting={STEP_GOAL}>
        {(form, change) => (
          <Field
            numeric
            label="Steps per day"
            value={form.steps}
            onChangeText={steps => change({ steps })}
          />
        )}
      </SettingCard>
      <SettingCard setting={TIME_FORMAT}>
        {(form, change) => (
          <Row>
            <Toggle
              label="24 hours"
              value={!form.hour12}
              onChange={() => change({ hour12: false })}
            />
            <Toggle
              label="AM and PM"
              value={form.hour12}
              onChange={() => change({ hour12: true })}
            />
          </Row>
        )}
      </SettingCard>
      <SettingCard setting={PROFILE}>
        {(form, change) => (
          <>
            <Row>
              {GENDERS.map(([gender, label]) => (
                <Toggle
                  key={gender}
                  label={label}
                  value={form.gender === gender}
                  onChange={() => change({ gender })}
                />
              ))}
            </Row>
            <Field
              numeric
              label="Age"
              value={form.age}
              onChangeText={age => change({ age })}
            />
            <Field
              numeric
              label="Height in cm"
              value={form.height}
              onChangeText={height => change({ height })}
            />
            <Field
              numeric
              label="Weight in kg"
              value={form.weight}
              onChangeText={weight => change({ weight })}
            />
          </>
        )}
      </SettingCard>
      {schedules.map(schedule => (
        <ScheduleCard key={schedule} schedule={schedule} />
      ))}
    </ScrollView>
  );
}

function ScheduleCard({ schedule }: { schedule: ScheduleSetting }) {
  const setting = useMemo(() => scheduleSetting(schedule), [schedule]);
  return (
    <SettingCard setting={setting}>
      {(form, change) => (
        <>
          <Row>
            <Toggle
              label={form.enabled ? 'On' : 'Off'}
              value={form.enabled}
              onChange={enabled => change({ enabled })}
            />
          </Row>
          <Row>
            <View style={styles.half}>
              <Field
                numeric
                label="From"
                value={form.start}
                onChangeText={start => change({ start })}
              />
            </View>
            <View style={styles.half}>
              <Field
                numeric
                label="To"
                value={form.end}
                onChangeText={end => change({ end })}
              />
            </View>
          </Row>
          {form.interval !== null && (
            <Field
              numeric
              label="Every ... minutes"
              value={form.interval}
              onChangeText={interval => change({ interval })}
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

function SettingCard<T, F>({
  setting,
  children,
}: {
  setting: Setting<T, F>;
  children: (form: F, change: (fields: Partial<F>) => void) => ReactNode;
}) {
  const current = useSetting(setting);
  const { form, valid, unknown, busy, error, saved } = current;
  return (
    <Card>
      <Text variant="heading">{setting.title}</Text>
      {setting.help && (
        <Text variant="small" tone="muted">
          {setting.help}
        </Text>
      )}
      {form === null ? (
        <Text tone="muted">Reading from the watch</Text>
      ) : (
        children(form, current.change)
      )}
      {error && <Text tone="error">{error}</Text>}
      {unknown && (
        <>
          <Text tone="muted">
            The values above are not the ones on the watch. Saving replaces
            those.
          </Text>
          <Button
            secondary
            label="Read again"
            disabled={busy}
            onPress={current.read}
          />
        </>
      )}
      {form !== null && (
        <Button
          secondary
          label={`Save ${setting.title.toLowerCase()}`}
          disabled={busy || !valid}
          onPress={current.save}
        />
      )}
      {saved && (
        <Text tone="muted" accessibilityLiveRegion="polite">
          Saved on the watch
        </Text>
      )}
    </Card>
  );
}

const STEP_GOAL: Setting<number, { steps: string }> = {
  title: 'Step goal',
  read: Watch.stepGoal,
  write: Watch.setStepGoal,
  toForm: steps => ({ steps: String(steps) }),
  parse: ({ steps }) => parseWhole(steps, 1, 100_000),
  blank: { steps: '' },
};

const TIME_FORMAT: Setting<boolean, { hour12: boolean }> = {
  title: 'Time format',
  read: Watch.hour12,
  write: Watch.setHour12,
  toForm: hour12 => ({ hour12 }),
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
  { title: string; blank: ScheduleForm }
> = {
  HEART_RATE: { title: 'Heart rate measurement', blank: MEASUREMENT },
  STRESS: { title: 'Stress measurement', blank: MEASUREMENT },
  HRV: { title: 'Heart rate variability measurement', blank: MEASUREMENT },
  RAISE_TO_WAKE: { title: 'Raise to wake', blank: SWITCH },
  QUIET_HOURS: { title: 'Do not disturb', blank: SWITCH },
  MOVE_REMINDER: { title: 'Reminder to move', blank: REMINDER },
  WATER_REMINDER: { title: 'Reminder to drink', blank: REMINDER },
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
  parse: parseSchedule,
});

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12 },
  half: { flex: 1 },
});
