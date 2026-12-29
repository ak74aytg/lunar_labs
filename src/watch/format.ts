import type { Alarm } from './types';

const MINUTES_PER_HOUR = 60;

/** 425 as "07:05". */
export function formatMinute(minute: number): string {
  const digits = (value: number) => String(value).padStart(2, '0');
  const hour = Math.floor(minute / MINUTES_PER_HOUR);
  return `${digits(hour)}:${digits(minute % MINUTES_PER_HOUR)}`;
}

/** Minutes after midnight, or null if this is no time. "705" is fine as well. */
export function parseMinute(text: string): number | null {
  const parts = /^(\d{1,2}):?(\d{2})$/.exec(text.trim());
  if (!parts) {
    return null;
  }
  const hour = Number(parts[1]);
  const minute = Number(parts[2]);
  return hour < 24 && minute < MINUTES_PER_HOUR
    ? hour * MINUTES_PER_HOUR + minute
    : null;
}

/** A whole number within the limits, or null. */
export function parseWhole(
  text: string,
  min: number,
  max: number,
): number | null {
  const value = /^\d+$/.test(text.trim()) ? Number(text) : NaN;
  return value >= min && value <= max ? value : null;
}

/** 425 as "7 h 5 min". */
export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / MINUTES_PER_HOUR);
  const rest = `${minutes % MINUTES_PER_HOUR} min`;
  return hours > 0 ? `${hours} h ${rest}` : rest;
}

/** The position of a day is its number. */
export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function formatDays(days: number[]): string {
  if (days.length === 0) {
    return 'Once';
  }
  return days.length === DAYS.length
    ? 'Every day'
    : DAYS.filter((_, day) => days.includes(day)).join(', ');
}

/** The date in the time zone of the phone, from "2026-12-29". */
export function parseDate(date: string): Date {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year, month - 1, day);
}

/** "Today", "Yesterday", or for example "Sat, Dec 26" in the language of the phone. */
export function formatDay(date: string, daysAgo: number): string {
  return (
    ['Today', 'Yesterday'][daysAgo] ??
    parseDate(date).toLocaleDateString(undefined, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    })
  );
}

/** The day and the time at which the first of the alarms rings, or null if all are off. */
export function nextAlarm(alarms: Alarm[], now: Date): string | null {
  const today = (now.getDay() + 6) % DAYS.length;
  const minuteNow = now.getHours() * MINUTES_PER_HOUR + now.getMinutes();
  let next: { inDays: number; minute: number } | null = null;
  for (const { enabled, days, minute } of alarms) {
    if (!enabled) {
      continue;
    }
    const passed = minute <= minuteNow ? 1 : 0;
    let inDays: number = passed;
    while (days.length > 0 && !days.includes((today + inDays) % DAYS.length)) {
      inDays++;
    }
    if (
      next === null ||
      inDays < next.inDays ||
      (inDays === next.inDays && minute < next.minute)
    ) {
      next = { inDays, minute };
    }
  }
  if (next === null) {
    return null;
  }
  const name =
    ['Today', 'Tomorrow'][next.inDays] ??
    DAYS[(today + next.inDays) % DAYS.length];
  return `${name} ${formatMinute(next.minute)}`;
}
