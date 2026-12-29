import { memo, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { G, Line, Rect, Text as SvgText } from 'react-native-svg';
import { useTheme, type ThemeColor } from '../ui/theme';
import { BottomAxis, LABEL_SIZE, type Tick } from './Axes';
import { scale, type Scale } from './geometry';
import { Measured } from './Measured';
import { Scrub, type Selection } from './Scrub';

export type Lane = { label: string; color: ThemeColor };
export type Span = { lane: number; from: number; to: number };

const LANE = 34;
const BOTTOM = 22;
const NAMES = 46;
const THICK = 18;

const middleOf = (lane: number) => lane * LANE + LANE / 2;

/** Which of a few states something was in over time, each on its own line. */
export function LaneChart({
  lanes,
  spans,
  ticks,
  label,
  valueText,
  selected,
  onSelect,
}: Selection & {
  /** From top to bottom. */
  lanes: Lane[];
  /** In ascending order, each starting where the one before ends or later. */
  spans: Span[];
  ticks: Tick[];
  label: string;
  valueText: string;
}) {
  return (
    <Measured height={lanes.length * LANE + BOTTOM}>
      {width => (
        <Plot
          {...{ lanes, spans, ticks, width }}
          {...{ label, valueText, selected, onSelect }}
        />
      )}
    </Measured>
  );
}

function Plot({
  lanes,
  spans,
  ticks,
  width,
  label,
  valueText,
  selected,
  onSelect,
}: Parameters<typeof LaneChart>[0] & { width: number }) {
  const theme = useTheme();
  const height = lanes.length * LANE + BOTTOM;
  const x = useMemo(
    () =>
      scale([spans[0].from, spans[spans.length - 1].to], [NAMES, width - 2]),
    [spans, width],
  );
  const chosen = selected === null ? null : spans[selected];
  return (
    <Scrub
      {...{ width, height, label, valueText, selected, onSelect }}
      count={spans.length}
      indexAt={touch => {
        const found = spans.findIndex(span => touch.x < x(span.to));
        return found === -1 ? spans.length - 1 : found;
      }}
    >
      <Grid {...{ lanes, spans, ticks, x, width, height }} />
      <View style={[StyleSheet.absoluteFill, chosen && styles.dimmed]}>
        <Spans {...{ lanes, spans, x, width, height }} />
      </View>
      {chosen && (
        <View
          style={[
            styles.placed,
            {
              start: x(chosen.from),
              top: middleOf(chosen.lane) - THICK / 2,
              width: Math.max(2, x(chosen.to) - x(chosen.from)),
              height: THICK,
              borderRadius: roundness(chosen, x),
              backgroundColor: theme[lanes[chosen.lane].color],
            },
          ]}
        />
      )}
    </Scrub>
  );
}

const roundness = (span: Span, x: Scale) =>
  Math.min(5, (x(span.to) - x(span.from)) / 2);

type Drawn = {
  lanes: Lane[];
  spans: Span[];
  x: Scale;
  width: number;
  height: number;
};

function GridShape({
  lanes,
  spans,
  ticks,
  x,
  width,
  height,
}: Drawn & { ticks: Tick[] }) {
  const theme = useTheme();
  return (
    <Svg width={width} height={height}>
      {lanes.map((lane, index) => (
        <G key={lane.label}>
          <Line
            x1={NAMES}
            x2={width}
            y1={middleOf(index)}
            y2={middleOf(index)}
            stroke={theme.grid}
            strokeWidth={1}
          />
          <SvgText
            x={0}
            y={middleOf(index) + 4}
            fontSize={LABEL_SIZE}
            fill={theme.muted}
          >
            {lane.label}
          </SvgText>
        </G>
      ))}
      {spans.slice(1).map((span, index) => (
        <Line
          key={span.from}
          x1={x(span.from)}
          x2={x(span.from)}
          y1={middleOf(spans[index].lane)}
          y2={middleOf(span.lane)}
          stroke={theme.border}
          strokeWidth={1.5}
        />
      ))}
      <BottomAxis
        ticks={ticks.map(tick => ({ ...tick, at: x(tick.at) }))}
        height={height}
        width={width}
      />
    </Svg>
  );
}

function SpansShape({ lanes, spans, x, width, height }: Drawn) {
  const theme = useTheme();
  return (
    <Svg width={width} height={height}>
      {spans.map(span => (
        <Rect
          key={span.from}
          x={x(span.from)}
          y={middleOf(span.lane) - THICK / 2}
          width={Math.max(2, x(span.to) - x(span.from))}
          height={THICK}
          rx={roundness(span, x)}
          fill={theme[lanes[span.lane].color]}
        />
      ))}
    </Svg>
  );
}

// Drawn once, and not again while a finger moves.
const Grid = memo(GridShape);
const Spans = memo(SpansShape);

const styles = StyleSheet.create({
  dimmed: { opacity: 0.4 },
  placed: { position: 'absolute' },
});
