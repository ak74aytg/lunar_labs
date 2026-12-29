import { memo, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Text as SvgText } from 'react-native-svg';
import { useTheme, type ThemeColor } from '../ui/theme';
import { LABEL_SIZE } from './Axes';
import { arcPath, hourAt, minuteToAngle, polar, wedgePath } from './geometry';
import { Scrub, type Selection } from './Scrub';

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const DEGREES = 15;
/** Of the bars, as a share of the size. */
const THICKNESS = 0.028;

/**
 * A whole day on the face of a watch, with midnight at the top. Hours grow outwards from the
 * middle, and the ring around them shows longer periods.
 */
export function DayDial({
  size,
  hours,
  color,
  arcs,
  now,
  label,
  valueText,
  selected,
  onSelect,
  children,
}: Selection & {
  size: number;
  /** 24 values, or null if there are none. */
  hours: number[] | null;
  color: ThemeColor;
  /**
   * Minutes after midnight. Those of the evening before are negative. Must stay the same array for
   * as long as nothing changes.
   */
  arcs: Arc[];
  /** Marks a minute of the day. */
  now?: number | null;
  label: string;
  valueText: string;
  /** What is in the middle. */
  children: ReactNode;
}) {
  const theme = useTheme();
  const { center, inner, outer } = measure(size);
  const highest = Math.max(1, ...(hours ?? []));
  const value = selected === null ? 0 : hours?.[selected] ?? 0;
  const thick = size * THICKNESS;

  return (
    <View style={{ width: size, height: size }}>
      <Scrub
        {...{ label, valueText, selected, onSelect }}
        width={size}
        height={size}
        count={24}
        indexAt={touch => hourAt(touch, center, inner)}
      >
        <Face size={size} arcs={arcs} now={now ?? null} />
        {/* Turned instead of drawn again, so that it keeps up with the finger. */}
        {selected !== null && (
          <View
            style={[
              StyleSheet.absoluteFill,
              { transform: [{ rotate: `${selected * DEGREES}deg` }] },
            ]}
          >
            <Wedge size={size} />
          </View>
        )}
        <View
          style={[StyleSheet.absoluteFill, selected !== null && styles.dimmed]}
        >
          <Hours size={size} hours={hours} color={color} highest={highest} />
        </View>
        {selected !== null && value > 0 && (
          <View
            style={[
              StyleSheet.absoluteFill,
              { transform: [{ rotate: `${(selected + 0.5) * DEGREES}deg` }] },
            ]}
          >
            <View
              style={[
                styles.placed,
                {
                  start: center - thick / 2,
                  top:
                    center -
                    inner -
                    5 -
                    (value / highest) * (outer - inner - 5) -
                    thick / 2,
                  width: thick,
                  height: (value / highest) * (outer - inner - 5) + thick,
                  borderRadius: thick / 2,
                  backgroundColor: theme[color],
                },
              ]}
            />
          </View>
        )}
        <View style={[styles.middle, { padding: center - inner + 4 }]}>
          {children}
        </View>
      </Scrub>
    </View>
  );
}

/** The radii of the parts of the face. */
function measure(size: number) {
  const center = size / 2;
  const ring = center - 7;
  return { center, ring, outer: ring - 27, inner: size * 0.245 };
}

type Arc = { from: number; to: number; color: ThemeColor };

function FaceShape({
  size,
  arcs,
  now,
}: {
  size: number;
  arcs: Arc[];
  now: number | null;
}) {
  const theme = useTheme();
  const { center, ring } = measure(size);
  return (
    <Svg width={size} height={size}>
      <Circle
        cx={center}
        cy={center}
        r={ring}
        stroke={theme.sunken}
        strokeWidth={12}
        fill="none"
      />
      {arcs.map(arc => (
        <Path
          key={arc.from}
          d={arcPath(
            center,
            ring,
            minuteToAngle(arc.from),
            // Leaves a small gap to the next one.
            Math.max(0.6, (arc.to - arc.from) / 4 - 0.5),
          )}
          stroke={theme[arc.color]}
          strokeWidth={12}
          fill="none"
        />
      ))}
      {[0, 6, 12, 18].map(hour => {
        const place = polar(center, ring - 16, hour * DEGREES);
        return (
          <SvgText
            key={hour}
            x={place.x}
            y={place.y + 4}
            fontSize={LABEL_SIZE}
            fontWeight="600"
            fill={theme.muted}
            textAnchor="middle"
          >
            {hour}
          </SvgText>
        );
      })}
      {now !== null && (
        <Circle
          {...at(polar(center, ring, minuteToAngle(now)))}
          r={6}
          fill={theme.text}
          stroke={theme.background}
          strokeWidth={2.5}
        />
      )}
    </Svg>
  );
}

function HoursShape({
  size,
  hours,
  color,
  highest,
}: {
  size: number;
  hours: number[] | null;
  color: ThemeColor;
  highest: number;
}) {
  const theme = useTheme();
  const { center, inner, outer } = measure(size);
  return (
    <Svg width={size} height={size}>
      {HOURS.map(hour => {
        const value = hours?.[hour] ?? 0;
        const middle = (hour + 0.5) * DEGREES;
        const from = polar(center, inner + 5, middle);
        const to = polar(
          center,
          inner + 5 + (value / highest) * (outer - inner - 5),
          middle,
        );
        return value > 0 ? (
          <Path
            key={hour}
            d={`M${from.x} ${from.y}L${to.x} ${to.y}`}
            stroke={theme[color]}
            strokeWidth={size * THICKNESS}
            strokeLinecap="round"
          />
        ) : (
          <Circle
            key={hour}
            cx={from.x}
            cy={from.y}
            r={1.5}
            fill={theme.outline}
          />
        );
      })}
    </Svg>
  );
}

/** The first hour. The others are the same, but turned. */
function WedgeShape({ size }: { size: number }) {
  const theme = useTheme();
  const { center, ring, inner } = measure(size);
  return (
    <Svg width={size} height={size}>
      <Path
        d={wedgePath(center, inner, ring - 8, 0, DEGREES)}
        fill={theme.sunken}
      />
    </Svg>
  );
}

// Drawing takes much longer than a frame, so it must not happen while a finger moves.
const Face = memo(FaceShape);
const Hours = memo(HoursShape);
const Wedge = memo(WedgeShape);

const at = ({ x, y }: { x: number; y: number }) => ({ cx: x, cy: y });

const styles = StyleSheet.create({
  dimmed: { opacity: 0.4 },
  placed: { position: 'absolute' },
  middle: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
