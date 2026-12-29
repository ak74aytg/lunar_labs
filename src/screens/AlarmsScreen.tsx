import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { confirm } from '../components/confirm';
import { DayPicker } from '../components/DayPicker';
import { Button, Card, Field, Row, Text, Toggle } from '../components/ui';
import { useAction } from '../hooks/useAction';
import { formatDays, formatMinute } from '../watch/format';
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

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <Button secondary label="Back" onPress={onClose} />
      <Text variant="title">Alarms</Text>
      {error && <Text tone="error">{error}</Text>}
      {form ? (
        <Editor
          form={form}
          busy={busy}
          onChange={setForm}
          onSave={save}
          onCancel={() => setForm(null)}
        />
      ) : (
        <Button
          label="Add alarm"
          disabled={busy || alarms === null}
          onPress={() => setForm(NEW_ALARM)}
        />
      )}
      {alarms === null && (
        <Text tone="muted">
          {busy ? 'Reading from the watch' : 'The alarms are not known.'}
        </Text>
      )}
      {alarms === null && !busy && (
        <Button secondary label="Read again" onPress={load} />
      )}
      {alarms?.length === 0 && (
        <Text tone="muted">The watch has no alarms.</Text>
      )}
      {alarms?.map(alarm => (
        <Card key={alarm.id}>
          <Text variant="heading">{describeAlarm(alarm)}</Text>
          <Text tone="muted">{formatDays(alarm.days)}</Text>
          <Row>
            <Toggle
              label={alarm.enabled ? 'On' : 'Off'}
              value={alarm.enabled}
              disabled={busy}
              onChange={enabled => save({ ...alarm, enabled })}
            />
            <Button
              secondary
              label="Edit"
              disabled={busy}
              onPress={() => setForm(alarmForm(alarm))}
            />
            <Button
              secondary
              label="Delete"
              disabled={busy}
              onPress={() => remove(alarm)}
            />
          </Row>
        </Card>
      ))}
    </ScrollView>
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
  return (
    <Card>
      <Text variant="heading">
        {form.id === null ? 'New alarm' : 'Change alarm'}
      </Text>
      <Field
        numeric
        label="Time, for example 07:30 or 730"
        value={form.time}
        onChangeText={time => onChange({ ...form, time })}
      />
      <DayPicker
        days={form.days}
        onChange={days => onChange({ ...form, days })}
      />
      <Text variant="small" tone="muted">
        Without a day, the alarm rings once.
      </Text>
      <Field
        label="Name (optional)"
        value={form.label}
        onChangeText={label => onChange({ ...form, label })}
      />
      <Row>
        <Button
          label="Save alarm"
          disabled={busy || alarm === null}
          onPress={() => alarm && onSave(alarm)}
        />
        <Button secondary label="Cancel" onPress={onCancel} />
      </Row>
    </Card>
  );
}

const describeAlarm = ({ minute, label }: Alarm) =>
  [formatMinute(minute), label].filter(Boolean).join(' ');

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12 },
});
