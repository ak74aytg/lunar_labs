import { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet } from 'react-native';
import { motion, radius, TOUCH, useTheme } from './theme';

const TRAVEL = 20;

export function Switch({
  label,
  value,
  onChange,
  disabled = false,
}: {
  /** Read out. What is switched must also be written next to it. */
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  const theme = useTheme();
  const [position] = useState(() => new Animated.Value(value ? 1 : 0));

  useEffect(() => {
    const move = Animated.timing(position, {
      toValue: value ? 1 : 0,
      duration: motion.small,
      easing: motion.easeOut,
      useNativeDriver: true,
    });
    move.start();
    return () => move.stop();
  }, [position, value]);

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => onChange(!value)}
      style={[styles.target, disabled && styles.disabled]}
    >
      <Animated.View
        style={[
          styles.track,
          {
            backgroundColor: value ? theme.primary : theme.sunken,
            borderColor: value ? theme.primary : theme.outline,
          },
        ]}
      >
        <Animated.View
          style={[
            styles.thumb,
            {
              backgroundColor: value ? theme.onPrimary : theme.outline,
              transform: [
                {
                  translateX: position.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, TRAVEL],
                  }),
                },
                {
                  scale: position.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.8, 1],
                  }),
                },
              ],
            },
          ]}
        />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  target: {
    minWidth: TOUCH + 4,
    minHeight: TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
  },
  track: {
    width: 52,
    height: 32,
    borderRadius: radius.full,
    borderWidth: 2,
    padding: 3,
  },
  thumb: { width: 22, height: 22, borderRadius: radius.full },
  disabled: { opacity: 0.45 },
});
