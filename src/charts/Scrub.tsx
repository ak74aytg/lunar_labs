import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  PanResponder,
  Pressable,
  StyleSheet,
  View,
  type GestureResponderEvent,
} from 'react-native';
import type { XY } from './geometry';

export type Selection = {
  /** The chosen position, or null while nothing is chosen. */
  selected: number | null;
  onSelect: (index: number | null) => void;
};

/**
 * The surface of a chart. A tap chooses a position, and a second one gives it up. A sideways drag
 * runs through the positions, while an upward or downward one still scrolls the page. A screen
 * reader steps through them like a slider.
 */
export function Scrub({
  width,
  height,
  count,
  indexAt,
  label,
  valueText,
  selected,
  onSelect,
  children,
}: Selection & {
  width: number;
  height: number;
  count: number;
  indexAt: (point: XY) => number | null;
  label: string;
  /** What is shown right now, in words. */
  valueText: string;
  children: ReactNode;
}) {
  const latest = useRef({ indexAt, onSelect, selected });
  useEffect(() => {
    latest.current = { indexAt, onSelect, selected };
  });

  const [responder] = useState(() => {
    const follow = ({ nativeEvent }: GestureResponderEvent) => {
      const { indexAt: find, onSelect: choose, selected: now } = latest.current;
      const index = find({
        x: nativeEvent.locationX,
        y: nativeEvent.locationY,
      });
      // Renders only when another position is reached, not for every movement.
      if (index !== null && index !== now) {
        choose(index);
      }
    };
    return PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, { dx, dy }) =>
        Math.abs(dx) > 5 && Math.abs(dx) > Math.abs(dy),
      onPanResponderGrant: follow,
      onPanResponderMove: follow,
      onPanResponderTerminationRequest: () => false,
    });
  });

  const step = (by: 1 | -1) => {
    if (count > 0) {
      const from = selected ?? (by === 1 ? -1 : count);
      onSelect(Math.min(count - 1, Math.max(0, from + by)));
    }
  };

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: valueText }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={({ nativeEvent }) =>
        step(nativeEvent.actionName === 'increment' ? 1 : -1)
      }
      style={{ width, height }}
      {...responder.panHandlers}
    >
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        {children}
      </View>
      {/* Has the size of the chart, so that touches are measured from its corner. */}
      <Pressable
        accessible={false}
        style={StyleSheet.absoluteFill}
        onPress={({ nativeEvent }) => {
          const index = indexAt({
            x: nativeEvent.locationX,
            y: nativeEvent.locationY,
          });
          onSelect(index === selected ? null : index);
        }}
      />
    </View>
  );
}
