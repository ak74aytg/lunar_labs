import { G, Line, Text as SvgText } from 'react-native-svg';
import { useTheme } from '../ui/theme';
import type { Scale } from './geometry';

/** The room for the numbers at the side and the labels below. */
export const MARGIN = { top: 10, end: 34, bottom: 22, start: 2 };
export const LABEL_SIZE = 11;

export type Tick = { at: number; label: string };

/** Hairlines with their numbers at the end, where the latest values are. */
export function ValueAxis({
  ticks,
  y,
  width,
}: {
  ticks: number[];
  y: Scale;
  width: number;
}) {
  const theme = useTheme();
  const inThousands = ticks[ticks.length - 1] >= 10_000;
  return (
    <G>
      {ticks.map(tick => (
        <G key={tick}>
          <Line
            x1={MARGIN.start}
            x2={width - MARGIN.end}
            y1={y(tick)}
            y2={y(tick)}
            stroke={theme.grid}
            strokeWidth={1}
          />
          <SvgText
            x={width - MARGIN.end + 6}
            y={y(tick) + 4}
            fontSize={LABEL_SIZE}
            fill={theme.muted}
          >
            {inThousands && tick > 0
              ? `${tick / 1000}K`
              : tick.toLocaleString()}
          </SvgText>
        </G>
      ))}
    </G>
  );
}

/** [ticks] are positions in the chart. The outer labels stay inside it. */
export function BottomAxis({
  ticks,
  height,
  width,
}: {
  ticks: Tick[];
  height: number;
  width: number;
}) {
  const theme = useTheme();
  return (
    <G>
      {ticks.map(({ at, label }) => (
        <SvgText
          key={at}
          x={at}
          y={height - 5}
          fontSize={LABEL_SIZE}
          fill={theme.muted}
          textAnchor={
            at < 14 ? 'start' : at > width - MARGIN.end - 4 ? 'end' : 'middle'
          }
        >
          {label}
        </SvgText>
      ))}
    </G>
  );
}
