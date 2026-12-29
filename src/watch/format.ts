import type { Readings } from './types';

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

/** "Today, 12/29/2026" from "2026-12-29", in the language of the phone. */
export function formatDate(date: string, daysAgo: number): string {
  const [year, month, day] = date.split('-').map(Number);
  const local = new Date(year, month - 1, day).toLocaleDateString();
  return [['Today', 'Yesterday'][daysAgo], local].filter(Boolean).join(', ');
}

/** "48 to 131, average 74, from 47 measurements" */
export function formatRange(readings: Readings): string {
  const { min, max, average, count } = readings;
  return count === 1
    ? 'The only measurement'
    : `${min} to ${max}, average ${average}, from ${count} measurements`;
}
