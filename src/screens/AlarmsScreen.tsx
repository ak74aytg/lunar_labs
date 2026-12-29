import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { confirm } from '../components/confirm';
import { DayPicker } from '../components/DayPicker';
import { Screen } from '../components/Screen';
import { useAction } from '../hooks/useAction';
import { Button, IconButton } from '../ui/Button';
import { Card, Row } from '../ui/Card';
import { Field } from '../ui/Field';
import { Header } from '../ui/Header';
import { EmptyState, ErrorNotice } from '../ui/Notice';
import { Skeleton } from '../ui/Skeleton';
import { Switch } from '../ui/Switch';
import { Text } from '../ui/Text';
import { space } from '../ui/theme';
import {
  formatDays,
  formatMinute,
  nextAlarm,
  parseMinute,
} from '../watch/format';
import { alarmForm, parseAlarm, type AlarmForm } from '../watch/forms';
import type { Alarm } from '../watch/types';
import { Watch } from '../watch/Watch';

const NEW_ALARM: AlarmForm = {
  id: null,
  enabled: true,
  time: '07:00',
  days: [],
  label: '',
};
const STEP_MINUTES = 5;
const MINUTES_PER_DAY = 1440;

export function AlarmsScreen({ onClose }: { onClose: () => void }) {
  const { busy, error, run } = useAction();
  const [alarms, setAlarms] = useState<Alarm[] | null>(null);
  const [form, setForm] = useState<AlarmForm | null>(null);

  // Always shows what the watch has, not what this app believes it sent.
  const load = useCallback(
    () => run(async () => setAlarms(await Watch.alarms())),
    [run],
  );
  useEffect(() => {
    load();
  }, [load]);

  const changeThenLoad = async (change: () => Promise<void>) => {
    if (await run(change)) {
      setForm(null);
      await load();
    }
  };
  const save = (alarm: Alarm) => changeThenLoad(() => Watch.saveAlarm(alarm));
  const remove = (alarm: Alarm) =>
    confirm({
      title: 'Delete this alarm?',
      message: `${describeAlarm(alarm)} will be deleted from the watch.`,
      action: 'Delete',
      destructive: true,
      onConfirm: () => changeThenLoad(() => Watch.deleteAlarm(alarm.id!)),
    });

  const next = alarms && nextAlarm(alarms, new Date());
  const editor = form && (
    <Editor
      form={form}
      busy={busy}
      onChange={setForm}
      onSave={save}
      onCancel={() => setForm(null)}
    />
  );
  return (
    <Screen>
      <Header title="Alarms" onBack={onClose} />
      {error && <ErrorNotice message={error} />}
      {next && (
        <Text tone="muted" accessibilityLiveRegion="polite">
          {`Rings next: ${next}`}
        </Text>
      )}
      {form?.id === null ? (
        editor
      ) : (
        <Button
          icon="plus"
          label="Add alarm"
          disabled={busy || alarms === null}
          onPress={() => setForm(NEW_ALARM)}
        />
      )}
      {alarms === null && busy && (
        <View accessible accessibilityLabel="Reading from the watch">
          <Skeleton height={112} />
        </View>
      )}
      {alarms === null && !busy && (
        <>
          <Text tone="muted">The alarms are not known.</Text>
          <Button look="quiet" label="Read again" onPress={load} />
        </>
      )}
      {alarms?.length === 0 && !form && (
        <EmptyState
          icon="alarm"
          title="The watch has no alarms"
          message="An alarm you add here is stored on the watch, and rings without the phone."
        />
      )}
      {alarms?.map(alarm =>
        // The editor takes the place of what it changes.
        form && form.id === alarm.id ? (
          <View key={alarm.id}>{editor}</View>
        ) : (
          <AlarmCard
            key={alarm.id}
            alarm={alarm}
            busy={busy}
            onToggle={enabled => save({ ...alarm, enabled })}
            onEdit={() => setForm(alarmForm(alarm))}
            onDelete={() => remove(alarm)}
          />
        ),
      )}
    </Screen>
  );
}

function AlarmCard({
  alarm,
  busy,
  onToggle,
  onEdit,
  onDelete,
}: {
  alarm: Alarm;
  busy: boolean;
  onToggle: (enabled: boolean) => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const name = describeAlarm(alarm);
  return (
    <Card>
      <View style={styles.line}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${name}, ${formatDays(alarm.days)}`}
          accessibilityHint="Changes the alarm"
          disabled={busy}
          onPress={onEdit}
          style={styles.grow}
        >
          <Text variant="hero" tone={alarm.enabled ? 'text' : 'muted'}>
            {formatMinute(alarm.minute)}
          </Text>
          <Text tone="muted">
            {[alarm.label, formatDays(alarm.days)].filter(Boolean).join(' · ')}
          </Text>
        </Pressable>
        <Switch
          label={`Alarm ${name}`}
          value={alarm.enabled}
          disabled={busy}
          onChange={onToggle}
        />
        <IconButton
          icon="trash"
          label={`Delete ${name}`}
          disabled={busy}
          onPress={onDelete}
        />
      </View>
    </Card>
  );
}

function Editor({
  form,
  busy,
  onChange,
  onSave,
  onCancel,
}: {
  form: AlarmForm;
  busy: boolean;
  onChange: (form: AlarmForm) => void;
  onSave: (alarm: Alarm) => void;
  onCancel: () => void;
}) {
  const alarm = parseAlarm(form);
  const minute = parseMinute(form.time);
  return (
    <Card>
      <Text variant="heading">
        {form.id === null ? 'New alarm' : 'Change alarm'}
      </Text>
      <Field
        numeric
        large
        label="Time"
        hint="You can type 0730 or 07:30."
        value={form.time}
        onChangeText={time => onChange({ ...form, time })}
        onStep={direction =>
          onChange({
            ...form,
            time: formatMinute(
              ((minute ?? 0) + direction * STEP_MINUTES + MINUTES_PER_DAY) %
                MINUTES_PER_DAY,
            ),
          })
        }
      />
      <DayPicker
        days={form.days}
        onChange={days => onChange({ ...form, days })}
      />
      <Text variant="small" tone="muted">
        {form.days.length === 0
          ? 'Without a day, the alarm rings once.'
          : `Rings ${formatDays(form.days)}`}
      </Text>
      <Field
        label="Name (optional)"
        value={form.label}
        onChangeText={label => onChange({ ...form, label })}
      />
      <Row>
        <Button
          label="Save alarm"
          busy={busy}
          disabled={busy || alarm === null}
          onPress={() => alarm && onSave(alarm)}
        />
        <Button look="quiet" label="Cancel" onPress={onCancel} />
      </Row>
    </Card>
  );
}

const describeAlarm = ({ minute, label }: Alarm) =>
  [formatMinute(minute), label].filter(Boolean).join(' ');

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  grow: { flex: 1 },
});
