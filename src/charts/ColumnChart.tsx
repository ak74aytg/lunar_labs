import { memo, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect } from 'react-native-svg';
import { useTheme, type ThemeColor } from '../ui/theme';
import { BottomAxis, MARGIN, ValueAxis } from './Axes';
import { columnPath, niceTicks, scale, type Scale } from './geometry';
import { Measured } from './Measured';
import { Scrub, type Selection } from './Scrub';

export type Column = {
  key: string;
  /** Written below, if there is something to write. */
  label?: string;
  /** From bottom to top. Empty if nothing is known. */
  parts: { from: number; to: number; color: ThemeColor }[];
  /** A single value within the column, such as an average. */
  dot?: number;
};

const WIDEST = 24;
const GAP = 2;

/** One column per day. They start at zero, or float between two values if [floating] is set. */
export function ColumnChart({
  columns,
  floating = false,
  reference,
  height = 220,
  label,
  valueText,
  selected,
  onSelect,
}: Selection & {
  columns: Column[];
  floating?: boolean;
  /** A dashed line across the chart, such as a goal. What it is must be said in words nearby. */
  reference?: number | null;
  height?: number;
  label: string;
  valueText: string;
}) {
  return (
    <Measured height={height}>
      {width => (
        <Plot
          {...{ columns, floating, height, width, label, valueText }}
          {...{ selected, onSelect }}
          reference={reference ?? null}
        />
      )}
    </Measured>
  );
}

function Plot({
  columns,
  floating,
  reference,
  height,
  width,
  label,
  valueText,
  selected,
  onSelect,
}: Required<Parameters<typeof ColumnChart>[0]> & { width: number }) {
  const theme = useTheme();
  const bottom = height - MARGIN.bottom;
  const band =
    (width - MARGIN.start - MARGIN.end) / Math.max(1, columns.length);

  const { marks, y } = useMemo(() => {
    const values = columns.flatMap(column =>
      column.parts.flatMap(part => [part.from, part.to]),
    );
    if (reference !== null) {
      values.push(reference);
    }
    const top = values.length > 0 ? Math.max(...values) : 1;
    const low = floating && values.length > 0 ? Math.min(...values) : 0;
    const found = niceTicks(low, top, 4);
    return {
      marks: found,
      y: scale([found[0], found[found.length - 1]], [bottom, MARGIN.top]),
    };
  }, [columns, floating, reference, bottom]);

  return (
    <Scrub
      {...{ width, height, label, valueText, selected, onSelect }}
      count={columns.length}
      indexAt={({ x }) =>
        Math.min(
          columns.length - 1,
          Math.max(0, Math.floor((x - MARGIN.start) / band)),
        )
      }
    >
      {selected !== null && (
        <View
          style={[
            styles.band,
            {
              start: MARGIN.start + band * selected,
              width: band,
              height: bottom - MARGIN.top + 6,
              backgroundColor: theme.sunken,
            },
          ]}
        />
      )}
      <Axes {...{ marks, y, columns, band, height, width }} />
      <View
        style={[StyleSheet.absoluteFill, selected !== null && styles.dimmed]}
      >
        <Columns {...{ columns, floating, y, band, height, width }} />
      </View>
      {/* Only this small part is drawn again when another column is chosen. */}
      {selected !== null && (
        <View
          style={[styles.chosen, { start: MARGIN.start + band * selected }]}
        >
          <Svg width={band} height={height}>
            <ColumnShape
              column={columns[selected]}
              center={band / 2}
              {...{ band, floating, y }}
            />
          </Svg>
        </View>
      )}
      {reference !== null && (
        <Reference at={y(reference)} width={width - MARGIN.end} />
      )}
    </Scrub>
  );
}

type Drawn = {
  columns: Column[];
  y: Scale;
  /** The width of the place of one column. */
  band: number;
  height: number;
  width: number;
};

const centerOf = (index: number, band: number) =>
  MARGIN.start + band * (index + 0.5);

function AxesShape({
  marks,
  columns,
  y,
  band,
  height,
  width,
}: Drawn & { marks: number[] }) {
  return (
    <View style={StyleSheet.absoluteFill}>
      <Svg width={width} height={height}>
        <ValueAxis ticks={marks} y={y} width={width} />
        <BottomAxis
          ticks={columns.flatMap((column, index) =>
            column.label
              ? [{ at: centerOf(index, band), label: column.label }]
              : [],
          )}
          height={height}
          width={width}
        />
      </Svg>
    </View>
  );
}

function ColumnsShape({
  columns,
  floating,
  y,
  band,
  height,
  width,
}: Drawn & { floating: boolean }) {
  return (
    <Svg width={width} height={height}>
      {columns.map((column, index) => (
        <ColumnShape
          key={column.key}
          center={centerOf(index, band)}
          {...{ column, band, floating, y }}
        />
      ))}
    </Svg>
  );
}

function ReferenceShape({ at, width }: { at: number; width: number }) {
  const theme = useTheme();
  return (
    <View style={[styles.reference, { top: at - 1 }]}>
      <Svg width={width} height={2}>
        <Line
          x1={MARGIN.start}
          x2={width}
          y1={1}
          y2={1}
          stroke={theme.muted}
          strokeWidth={1.5}
          strokeDasharray="6 4"
        />
      </Svg>
    </View>
  );
}

const Axes = memo(AxesShape);
const Columns = memo(ColumnsShape);
const Reference = memo(ReferenceShape);

function ColumnShape({
  column,
  center,
  band,
  floating,
  y,
}: {
  column: Column;
  center: number;
  band: number;
  floating: boolean;
  y: Scale;
}) {
  const theme = useTheme();
  const thick = Math.min(WIDEST, Math.max(3, band * 0.62));
  const x = center - thick / 2;
  return (
    <G>
      {column.parts.map((part, position) => {
        const top = y(part.to);
        const end = y(part.from) - (position > 0 ? GAP : 0);
        const last = position === column.parts.length - 1;
        return floating ? (
          <Rect
            key={part.color}
            x={x}
            // A day with a single value is still something to see.
            y={Math.min(top, (top + end) / 2 - thick / 2)}
            width={thick}
            height={Math.max(thick, end - top)}
            rx={thick / 2}
            fill={theme[part.color]}
            fillOpacity={column.dot === undefined ? 1 : 0.4}
          />
        ) : (
          end > top && (
            <Path
              key={part.color}
              d={columnPath(x, top, thick, end, last ? 4 : 0)}
              fill={theme[part.color]}
            />
          )
        );
      })}
      {column.dot !== undefined && column.parts.length > 0 && (
        <Circle
          cx={center}
          cy={y(column.dot)}
          r={Math.min(5, thick / 2)}
          fill={theme[column.parts[0].color]}
          stroke={theme.surface}
          strokeWidth={thick > 8 ? 2 : 0}
        />
      )}
    </G>
  );
}

const styles = StyleSheet.create({
  band: { position: 'absolute', top: MARGIN.top - 6, borderRadius: 6 },
  dimmed: { opacity: 0.45 },
  chosen: { position: 'absolute', top: 0 },
  reference: { position: 'absolute', start: 0 },
});
