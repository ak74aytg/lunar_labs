import { memo, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { useTheme, type ThemeColor } from '../ui/theme';
import { BottomAxis, MARGIN, ValueAxis, type Tick } from './Axes';
import {
  areaPath,
  linePath,
  nearest,
  niceTicks,
  runs,
  scale,
  type Scale,
  type XY,
} from './geometry';
import { Measured } from './Measured';
import { Scrub, type Selection } from './Scrub';

/** Values over time. The line breaks where nothing was measured for longer than [gap]. */
export function LineChart({
  points,
  domain,
  ticks,
  gap,
  color,
  height = 190,
  label,
  valueText,
  selected,
  onSelect,
}: Selection & {
  /** In ascending order of x. */
  points: XY[];
  domain: readonly [number, number];
  /** Labels below, at values of x. */
  ticks: Tick[];
  gap: number;
  color: ThemeColor;
  height?: number;
  label: string;
  valueText: string;
}) {
  return (
    <Measured height={height}>
      {width => (
        <Plot
          {...{ points, domain, ticks, gap, color, height, width }}
          {...{ label, valueText, selected, onSelect }}
        />
      )}
    </Measured>
  );
}

function Plot({
  points,
  domain,
  ticks,
  gap,
  color,
  height,
  width,
  label,
  valueText,
  selected,
  onSelect,
}: Required<Parameters<typeof LineChart>[0]> & { width: number }) {
  const theme = useTheme();
  const bottom = height - MARGIN.bottom;
  const plot = useMemo(() => {
    const x = scale(domain, [MARGIN.start + 4, width - MARGIN.end - 4]);
    const values = points.map(point => point.y);
    const marks = niceTicks(Math.min(...values), Math.max(...values), 3);
    const y = scale([marks[0], marks[marks.length - 1]], [bottom, MARGIN.top]);
    const placed = points.map(point => ({ x: x(point.x), y: y(point.y) }));
    const lines = runs(points, gap).map(run =>
      run.map(point => ({ x: x(point.x), y: y(point.y) })),
    );
    return { x, y, marks, placed, lines };
  }, [points, domain, gap, width, bottom]);

  const at = selected === null ? null : plot.placed[selected];
  return (
    <Scrub
      {...{ width, height, label, valueText, selected, onSelect }}
      count={points.length}
      indexAt={touch =>
        nearest(
          plot.placed.map(point => point.x),
          touch.x,
        )
      }
    >
      <Lines {...{ plot, ticks, color, height, width }} />
      {/* Moved instead of drawn again, so that it keeps up with the finger. */}
      {at && (
        <>
          <View
            style={[
              styles.cursor,
              {
                start: at.x - 0.5,
                height: bottom - MARGIN.top,
                backgroundColor: theme.outline,
              },
            ]}
          />
          <View
            style={[
              styles.dot,
              {
                start: at.x - DOT / 2,
                top: at.y - DOT / 2,
                backgroundColor: theme[color],
                borderColor: theme.surface,
              },
            ]}
          />
        </>
      )}
    </Scrub>
  );
}

function LinesShape({
  plot,
  ticks,
  color,
  height,
  width,
}: {
  plot: { x: Scale; y: Scale; marks: number[]; lines: XY[][] };
  ticks: Tick[];
  color: ThemeColor;
  height: number;
  width: number;
}) {
  const theme = useTheme();
  const bottom = height - MARGIN.bottom;
  return (
    <Svg width={width} height={height}>
      <ValueAxis ticks={plot.marks} y={plot.y} width={width} />
      <BottomAxis
        ticks={ticks.map(tick => ({ ...tick, at: plot.x(tick.at) }))}
        height={height}
        width={width}
      />
      {plot.lines.map(line =>
        line.length === 1 ? (
          <Circle
            key={line[0].x}
            cx={line[0].x}
            cy={line[0].y}
            r={3}
            fill={theme[color]}
          />
        ) : (
          <Path
            key={`area${line[0].x}`}
            d={areaPath(line, bottom)}
            fill={theme[color]}
            fillOpacity={0.12}
          />
        ),
      )}
      {plot.lines
        .filter(line => line.length > 1)
        .map(line => (
          <Path
            key={line[0].x}
            d={linePath(line)}
            stroke={theme[color]}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
            fill="none"
          />
        ))}
    </Svg>
  );
}

const Lines = memo(LinesShape);

const DOT = 14;

const styles = StyleSheet.create({
  cursor: { position: 'absolute', top: MARGIN.top, width: 1 },
  dot: {
    position: 'absolute',
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
    borderWidth: 2,
  },
});
