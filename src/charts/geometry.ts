// Pure calculations behind the charts. Angles are in degrees, clockwise from the top.

export type Scale = (value: number) => number;

export function scale(
  [from, to]: readonly [number, number],
  [start, end]: readonly [number, number],
): Scale {
  const span = to - from || 1;
  return value => start + ((value - from) / span) * (end - start);
}

const NICE = [1, 2, 2.5, 5, 10];
/** Everything measured here comes in whole numbers, so small steps are whole as well. */
const NICE_SMALL = [1, 2, 3, 5, 10];

/** Round numbers that enclose the values, at most [count] steps apart. */
export function niceTicks(min: number, max: number, count = 4): number[] {
  const span = max - min || Math.max(1, Math.abs(max));
  const rough = span / count;
  const power = Math.pow(10, Math.floor(Math.log10(rough)));
  const nice = power > 1 ? NICE : NICE_SMALL;
  const step = Math.max(
    1,
    power * (nice.find(it => it * power >= rough) ?? 10),
  );
  const ticks = [];
  const first = Math.floor(min / step) * step;
  for (let tick = first; ; tick += step) {
    ticks.push(tick);
    if (tick >= max && ticks.length > 1) {
      return ticks;
    }
  }
}

export type XY = { x: number; y: number };

/** Splits points wherever nothing was measured for longer than [gap]. */
export function runs(points: XY[], gap: number): XY[][] {
  const found: XY[][] = [];
  points.forEach((point, index) => {
    if (index === 0 || point.x - points[index - 1].x > gap) {
      found.push([]);
    }
    found[found.length - 1].push(point);
  });
  return found;
}

const round = (value: number) => Math.round(value * 100) / 100;

export const linePath = (points: XY[]): string =>
  points
    .map(({ x, y }, index) => `${index ? 'L' : 'M'}${round(x)} ${round(y)}`)
    .join('');

/** The area between the line and [baseline]. */
export const areaPath = (points: XY[], baseline: number): string =>
  points.length < 2
    ? ''
    : `${linePath(points)}L${round(points[points.length - 1].x)} ${round(
        baseline,
      )}L${round(points[0].x)} ${round(baseline)}Z`;

/** A bar that is round at the top only, where its value is. */
export function columnPath(
  x: number,
  top: number,
  width: number,
  bottom: number,
  corner = 4,
): string {
  const r = Math.min(corner, width / 2, Math.max(0, bottom - top));
  const [l, t, w, b, q] = [x, top, width, bottom, r].map(round);
  return `M${l} ${b}V${round(t + q)}Q${l} ${t} ${round(l + q)} ${t}H${round(
    l + w - q,
  )}Q${round(l + w)} ${t} ${round(l + w)} ${round(t + q)}V${b}Z`;
}

/** The position of the item closest to [value]. The items are in ascending order. */
export function nearest(sorted: number[], value: number): number | null {
  let best: number | null = null;
  sorted.forEach((item, index) => {
    if (
      best === null ||
      Math.abs(item - value) < Math.abs(sorted[best] - value)
    ) {
      best = index;
    }
  });
  return best;
}

export const MINUTES_PER_DAY = 1440;

/** The place of a minute on a face that shows a whole day, with midnight at the top. */
export const minuteToAngle = (minute: number): number =>
  (((minute % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY) / 4;

export function polar(center: number, radius: number, angle: number): XY {
  const radians = ((angle - 90) * Math.PI) / 180;
  return {
    x: round(center + radius * Math.cos(radians)),
    y: round(center + radius * Math.sin(radians)),
  };
}

/** An arc of [sweep] degrees, drawn clockwise. */
export function arcPath(
  center: number,
  radius: number,
  from: number,
  sweep: number,
): string {
  // The two ends of a full circle would coincide, and nothing would be drawn.
  const covered = Math.min(sweep, 359.9);
  const start = polar(center, radius, from);
  const end = polar(center, radius, from + covered);
  const large = covered > 180 ? 1 : 0;
  return `M${start.x} ${start.y}A${radius} ${radius} 0 ${large} 1 ${end.x} ${end.y}`;
}

/** The part of a ring between two radii and two angles. */
export function wedgePath(
  center: number,
  inner: number,
  outer: number,
  from: number,
  to: number,
): string {
  const [a, b] = [polar(center, outer, from), polar(center, outer, to)];
  const [c, d] = [polar(center, inner, to), polar(center, inner, from)];
  return `M${a.x} ${a.y}A${outer} ${outer} 0 0 1 ${b.x} ${b.y}L${c.x} ${c.y}A${inner} ${inner} 0 0 0 ${d.x} ${d.y}Z`;
}

/** The hour from 0 to 23 at a point of the face, or null within [inner] of the center. */
export function hourAt(
  { x, y }: XY,
  center: number,
  inner: number,
): number | null {
  const dx = x - center;
  const dy = y - center;
  if (Math.hypot(dx, dy) < inner) {
    return null;
  }
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
  return Math.floor(((angle + 360) % 360) / 15) % 24;
}
