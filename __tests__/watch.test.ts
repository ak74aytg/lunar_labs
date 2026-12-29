import {
  formatDay,
  formatDays,
  formatDuration,
  formatMinute,
  nextAlarm,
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

test('describes durations, days and dates', () => {
  expect([59, 60, 425].map(formatDuration)).toEqual([
    '59 min',
    '1 h 0 min',
    '7 h 5 min',
  ]);
  expect(formatDays([])).toBe('Once');
  expect(formatDays([4, 0])).toBe('Mon, Fri');
  expect(formatDays([0, 1, 2, 3, 4, 5, 6])).toBe('Every day');

  expect(formatDay('2026-12-29', 0)).toBe('Today');
  expect(formatDay('2026-12-28', 1)).toBe('Yesterday');
  expect(formatDay('2026-12-27', 2)).toMatch(/Sun.*27/);
});

test('finds the alarm that rings next', () => {
  // A Tuesday.
  const now = new Date(2026, 11, 29, 12, 0);
  const alarm = (minute: number, days: number[], enabled = true): Alarm => ({
    enabled,
    minute,
    days,
    label: '',
  });
  expect(nextAlarm([], now)).toBeNull();
  expect(nextAlarm([alarm(800, [], false)], now)).toBeNull();
  expect(nextAlarm([alarm(800, [])], now)).toBe('Today 13:20');
  expect(nextAlarm([alarm(390, [])], now)).toBe('Tomorrow 06:30');
  // Tuesdays only, and already over today.
  expect(nextAlarm([alarm(390, [1])], now)).toBe('Tue 06:30');
  expect(nextAlarm([alarm(390, [4]), alarm(400, [3])], now)).toBe('Thu 06:40');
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
