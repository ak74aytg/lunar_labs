import {
  formatDate,
  formatDays,
  formatDuration,
  formatMinute,
  formatRange,
  parseMinute,
  parseWhole,
} from '../src/watch/format';
import {
  alarmForm,
  parseAlarm,
  parseProfile,
  parseSchedule,
  profileForm,
  scheduleForm,
} from '../src/watch/forms';
import type { Alarm, Profile, Schedule } from '../src/watch/types';

test('reads times the way people type them', () => {
  expect(['07:05', '7:05', ' 705 ', '0705'].map(parseMinute)).toEqual(
    Array(4).fill(425),
  );
  expect(parseMinute('23:59')).toBe(1439);
  expect(['', '7', '24:00', '12:60', '7:5', '-1:00'].map(parseMinute)).toEqual(
    Array(6).fill(null),
  );
  expect([0, 425, 1439].map(formatMinute)).toEqual(['00:00', '07:05', '23:59']);
});

test('accepts whole numbers within limits only', () => {
  expect(parseWhole(' 30 ', 1, 120)).toBe(30);
  expect(
    ['', '0', '121', '1.5', '1e1', '-3'].map(it => parseWhole(it, 1, 120)),
  ).toEqual(Array(6).fill(null));
});

test('describes durations, days, dates and ranges', () => {
  expect([59, 60, 425].map(formatDuration)).toEqual([
    '59 min',
    '1 h 0 min',
    '7 h 5 min',
  ]);
  expect(formatDays([])).toBe('Once');
  expect(formatDays([4, 0])).toBe('Mon, Fri');
  expect(formatDays([0, 1, 2, 3, 4, 5, 6])).toBe('Every day');

  const local = new Date(2026, 11, 29).toLocaleDateString();
  expect(formatDate('2026-12-29', 0)).toBe(`Today, ${local}`);
  expect(formatDate('2026-12-29', 1)).toBe(`Yesterday, ${local}`);
  expect(formatDate('2026-12-29', 2)).toBe(local);

  const readings = { latest: 70, latestMinute: 0, min: 48, max: 131 };
  expect(formatRange({ ...readings, average: 74, count: 47 })).toBe(
    '48 to 131, average 74, from 47 measurements',
  );
  expect(formatRange({ ...readings, average: 70, count: 1 })).toBe(
    'The only measurement',
  );
});

test('forms give back what they were made from', () => {
  const schedules: Schedule[] = [
    {
      enabled: true,
      startMinute: 540,
      endMinute: 1320,
      interval: 30,
      days: [0, 6],
    },
    {
      enabled: false,
      startMinute: 0,
      endMinute: 1439,
      interval: null,
      days: null,
    },
  ];
  expect(schedules.map(it => parseSchedule(scheduleForm(it)))).toEqual(
    schedules,
  );
  const alarm: Alarm = {
    id: 0,
    enabled: true,
    minute: 390,
    days: [1],
    label: 'Up',
  };
  expect(parseAlarm(alarmForm(alarm))).toEqual(alarm);
  const profile: Profile = {
    gender: 'FEMALE',
    age: 30,
    heightCm: 170,
    weightKg: 65,
  };
  expect(parseProfile(profileForm(profile))).toEqual(profile);
});

test('forms with a field that is not valid give nothing', () => {
  const schedule = {
    enabled: true,
    start: '09:00',
    end: '22:00',
    interval: '30',
    days: null,
  };
  expect(parseSchedule({ ...schedule, start: '9' })).toBeNull();
  expect(parseSchedule({ ...schedule, end: '25:00' })).toBeNull();
  expect(parseSchedule({ ...schedule, interval: '0' })).toBeNull();
  expect(parseSchedule({ ...schedule, interval: '256' })).toBeNull();

  const alarm = { id: null, enabled: true, time: '', days: [], label: '' };
  expect(parseAlarm(alarm)).toBeNull();

  const profile = { gender: 'MALE' as const, age: '30', height: '170' };
  expect(parseProfile({ ...profile, weight: '' })).toBeNull();
  expect(parseProfile({ ...profile, weight: '19' })).toBeNull();
});
