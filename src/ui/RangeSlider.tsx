import { useEffect, useRef, useState } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';
import { radius, useTheme } from './theme';

const THUMB = 28;

/**
 * Two ends of a range to drag. The start can be after the end, and the range then continues at the
 * other side. Hidden from screen readers, so it needs fields for the same values next to it.
 */
export function RangeSlider({
  start,
  end,
  max,
  step,
  onChange,
}: {
  start: number;
  end: number;
  max: number;
  step: number;
  onChange: (change: { start?: number; end?: number }) => void;
}) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const travel = Math.max(1, width - THUMB);
  const x = (value: number) => (Math.min(max, value) / max) * travel;

  const latest = useRef({ start, end, travel, onChange });
  useEffect(() => {
    latest.current = { start, end, travel, onChange };
  });

  const [responder] = useState(() => {
    let held: 'start' | 'end' = 'start';
    let origin = 0;
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, { dx, dy }) =>
        Math.abs(dx) > 3 && Math.abs(dx) > Math.abs(dy),
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: ({ nativeEvent }) => {
        const now = latest.current;
        const touched =
          ((nativeEvent.locationX - THUMB / 2) / now.travel) * max;
        held =
          Math.abs(touched - now.start) <= Math.abs(touched - now.end)
            ? 'start'
            : 'end';
        origin = now[held];
      },
      onPanResponderMove: (_, { dx }) => {
        const now = latest.current;
        const moved = origin + (dx / now.travel) * max;
        const value = Math.min(
          max,
          Math.max(0, Math.round(moved / step) * step),
        );
        if (value !== now[held]) {
          now.onChange({ [held]: value });
        }
      },
    });
  });

  const line = (from: number, to: number) => (
    <View
      style={[
        styles.line,
        { start: from, width: to - from, backgroundColor: theme.primary },
      ]}
    />
  );
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      style={styles.area}
      onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
      {...responder.panHandlers}
    >
      {/* Touches are measured from the area, not from what is drawn in it. */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <View style={[styles.line, { width, backgroundColor: theme.sunken }]} />
        {start <= end ? (
          line(x(start) + THUMB / 2, x(end) + THUMB / 2)
        ) : (
          <>
            {line(0, x(end) + THUMB / 2)}
            {line(x(start) + THUMB / 2, width)}
          </>
        )}
        {[x(start), x(end)].map((place, index) => (
          <View
            key={index}
            style={[
              styles.thumb,
              {
                start: place,
                backgroundColor: theme.surface,
                borderColor: theme.primary,
              },
            ]}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  area: { height: 48 },
  line: { position: 'absolute', top: 20, height: 8, borderRadius: 4 },
  thumb: {
    position: 'absolute',
    top: (48 - THUMB) / 2,
    width: THUMB,
    height: THUMB,
    borderRadius: radius.full,
    borderWidth: 3,
  },
});
