import { formatMinute, parseMinute, parseWhole } from './format';
import type { Alarm, Gender, Profile, Schedule } from './types';

// Forms keep what the user typed until it is saved. The parse functions return null as long as a
// field is not valid. The native side checks the values again.

export type ScheduleForm = {
  enabled: boolean;
  start: string;
  end: string;
  /** Null if the setting has none. */
  interval: string | null;
  /** Null if the setting has none. */
  days: number[] | null;
};

export function scheduleForm(schedule: Schedule): ScheduleForm {
  return {
    enabled: schedule.enabled,
    start: formatMinute(schedule.startMinute),
    end: formatMinute(schedule.endMinute),
    interval: schedule.interval == null ? null : String(schedule.interval),
    days: schedule.days ?? null,
  };
}

export function parseSchedule(form: ScheduleForm): Schedule | null {
  const { enabled, days } = form;
  const startMinute = parseMinute(form.start);
  const endMinute = parseMinute(form.end);
  if (startMinute === null || endMinute === null) {
    return null;
  }
  if (form.interval === null) {
    return { enabled, startMinute, endMinute, interval: null, days };
  }
  const interval = parseWhole(form.interval, 1, 255);
  return interval === null
    ? null
    : { enabled, startMinute, endMinute, interval, days };
}

export type AlarmForm = {
  id: number | null;
  enabled: boolean;
  time: string;
  days: number[];
  label: string;
};

export function alarmForm(alarm: Alarm): AlarmForm {
  const { id = null, enabled, minute, days, label } = alarm;
  return { id, enabled, time: formatMinute(minute), days, label };
}

export function parseAlarm(form: AlarmForm): Alarm | null {
  const { id, enabled, days } = form;
  const minute = parseMinute(form.time);
  return minute === null
    ? null
    : { id, enabled, minute, days, label: form.label.trim() };
}

export type ProfileForm = {
  gender: Gender;
  age: string;
  height: string;
  weight: string;
};

export function profileForm(profile: Profile): ProfileForm {
  return {
    gender: profile.gender,
    age: String(profile.age),
    height: String(profile.heightCm),
    weight: String(profile.weightKg),
  };
}

export function parseProfile(form: ProfileForm): Profile | null {
  const age = parseWhole(form.age, 1, 120);
  const heightCm = parseWhole(form.height, 50, 250);
  const weightKg = parseWhole(form.weight, 20, 300);
  return age && heightCm && weightKg
    ? { gender: form.gender, age, heightCm, weightKg }
    : null;
}
