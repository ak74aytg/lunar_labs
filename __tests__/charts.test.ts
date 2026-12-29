import {
  columnPath,
  hourAt,
  minuteToAngle,
  nearest,
  niceTicks,
  polar,
  runs,
  scale,
} from '../src/charts/geometry';
import {
  dayColumn,
  dayValue,
  describeDay,
  describeHour,
  trendStats,
} from '../src/watch/metrics';
import type { Day, Readings } from '../src/watch/types';

test('axes have round numbers around the values', () => {
  expect(niceTicks(0, 8213)).toEqual([0, 2500, 5000, 7500, 10000]);
  expect(niceTicks(48, 131, 3)).toEqual([0, 50, 100, 150]);
  expect(niceTicks(95, 99)).toEqual([95, 96, 97, 98, 99]);
  // A single value still needs a scale.
  expect(niceTicks(97, 97).length).toBeGreaterThan(1);
  expect(niceTicks(0, 0).length).toBeGreaterThan(1);
});

test('scales go both ways, and cope with a single value', () => {
  const y = scale([0, 10], [100, 0]);
  expect([0, 5, 10].map(y)).toEqual([100, 50, 0]);
  expect(scale([3, 3], [0, 10])(3)).toBe(0);
});

test('a line breaks where nothing was measured', () => {
  const at = (x: number) => ({ x, y: 1 });
  expect(runs([at(0), at(60), at(300), at(301)], 120)).toEqual([
    [at(0), at(60)],
    [at(300), at(301)],
  ]);
  expect(runs([], 120)).toEqual([]);
});

test('the face of the day has midnight at the top', () => {
  expect([0, 360, 720, 1440, -60].map(minuteToAngle)).toEqual([
    0, 90, 180, 0, 345,
  ]);
  expect(polar(100, 50, 0)).toEqual({ x: 100, y: 50 });
  expect(polar(100, 50, 90)).toEqual({ x: 150, y: 100 });
  expect(hourAt({ x: 101, y: 20 }, 100, 30)).toBe(0);
  expect(hourAt({ x: 99, y: 20 }, 100, 30)).toBe(23);
  expect(hourAt({ x: 180, y: 101 }, 100, 30)).toBe(6);
  expect(hourAt({ x: 105, y: 100 }, 100, 30)).toBeNull();
});

test('finds the closest position', () => {
  expect(nearest([10, 20, 40], 29)).toBe(1);
  expect(nearest([10, 20, 40], 31)).toBe(2);
  expect(nearest([], 5)).toBeNull();
});

test('a tiny bar is not rounded more than it is high', () => {
  expect(columnPath(0, 99, 20, 100)).toContain('Q0 99 1 99');
});

const readings = (min: number, max: number, average: number, count: number) =>
  ({ latest: max, latestMinute: 0, min, max, average, count } as Readings);
const day = (fields: Partial<Day>): Day => ({ date: '2026-12-29', ...fields });
const sleep = {
  startMinute: 1380,
  endMinute: 420,
  deep: 90,
  light: 240,
  rem: 60,
  awake: 30,
};

test('time awake is drawn, but is no sleep', () => {
  expect(dayValue('sleep', day({ sleep }))).toBe(390);
  const { parts } = dayColumn('sleep', day({ sleep }));
  expect(parts.map(({ from, to }) => [from, to])).toEqual([
    [0, 1.5],
    [1.5, 5.5],
    [5.5, 6.5],
    [6.5, 7],
  ]);
});

test('days without measurements do not lower an average', () => {
  const steps = [day({ steps: 4000 }), day({}), day({ steps: 8000 })];
  expect(trendStats('steps', steps)).toEqual({
    average: 6000,
    highest: 8000,
    lowest: 4000,
    days: 2,
  });
  expect(trendStats('sleep', steps)).toBeNull();
  expect(dayColumn('steps', day({})).parts).toEqual([]);
  expect(describeDay('steps', day({}))).toBe('No measurements');
});

test('every single reading counts the same', () => {
  const days = [
    day({ heartRate: readings(50, 90, 60, 30) }),
    day({ heartRate: readings(60, 140, 100, 10) }),
  ];
  expect(trendStats('heartRate', days)).toEqual({
    average: 70,
    highest: 140,
    lowest: 50,
    days: 2,
  });
});

test('the evening before is on the same face', () => {
  const timeline = {
    heartRate: [],
    bloodOxygen: [],
    hrv: [],
    stress: [],
    sleep: [
      { kind: 'LIGHT' as const, startMinute: -40, endMinute: 10 },
      { kind: 'AWAKE' as const, startMinute: 10, endMinute: 60 },
    ],
  };
  expect(describeHour(timeline, 23)).toBe('40 min asleep');
  expect(describeHour(timeline, 0)).toBe('10 min asleep');
  expect(describeHour(timeline, 1)).toBeNull();
});
