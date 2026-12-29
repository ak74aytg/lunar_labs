import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { Text } from '../ui/Text';
import { space, useTheme, type ThemeColor } from '../ui/theme';
import { arcPath } from './geometry';

/** How much of something is reached, from 0 to 1. */
export function Meter({ value, color }: { value: number; color: ThemeColor }) {
  const theme = useTheme();
  return (
    <View style={[styles.track, { backgroundColor: theme.sunken }]}>
      <View
        style={[
          styles.fill,
          {
            width: `${Math.min(1, Math.max(0, value)) * 100}%`,
            backgroundColor: theme[color],
          },
        ]}
      />
    </View>
  );
}

/** The same as a ring around something. */
export function RingMeter({
  size,
  value,
  color,
  children,
}: {
  size: number;
  /** Null if it is not known. */
  value: number | null;
  color: ThemeColor;
  children: ReactNode;
}) {
  const theme = useTheme();
  const center = size / 2;
  const radius = center - 6;
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size}>
        <Circle
          cx={center}
          cy={center}
          r={radius}
          stroke={theme.sunken}
          strokeWidth={10}
          fill="none"
        />
        {value !== null && value > 0 && (
          <Path
            d={arcPath(center, radius, 0, Math.min(1, value) * 360)}
            stroke={theme[color]}
            strokeWidth={10}
            strokeLinecap="round"
            fill="none"
          />
        )}
      </Svg>
      <View style={styles.middle}>{children}</View>
    </View>
  );
}

/** How a whole splits into parts, with the name and the amount of each below. */
export function ShareBar({
  parts,
}: {
  parts: { label: string; value: number; text: string; color: ThemeColor }[];
}) {
  const theme = useTheme();
  return (
    <View style={styles.share}>
      <View style={styles.bar}>
        {parts
          .filter(part => part.value > 0)
          .map(part => (
            <View
              key={part.label}
              style={{ flex: part.value, backgroundColor: theme[part.color] }}
            />
          ))}
      </View>
      <View style={styles.parts}>
        {parts.map(part => (
          <View key={part.label} style={styles.part}>
            <View style={styles.name}>
              <View
                style={[styles.dot, { backgroundColor: theme[part.color] }]}
              />
              <Text variant="small" tone="muted">
                {part.label}
              </Text>
            </View>
            <Text variant="label">{part.text}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  middle: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  share: { gap: space.md },
  bar: {
    flexDirection: 'row',
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
    gap: 2,
  },
  parts: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  part: { flexGrow: 1, flexBasis: '40%', gap: 2 },
  name: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 9, height: 9, borderRadius: 5 },
});
