import { useEffect, useState, type ReactNode } from 'react';
import { Animated, StyleSheet } from 'react-native';
import { motion } from '../ui/theme';
import { useReducedMotion } from '../ui/useMotion';

const OFFSET = 24;

/** A page that opens on top of what was there. */
export function PageLayer({
  covered,
  bottomInset,
  children,
}: {
  covered: boolean;
  bottomInset: number;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const [shown] = useState(() => new Animated.Value(0));

  useEffect(() => {
    Animated.timing(shown, {
      toValue: 1,
      duration: motion.enter,
      easing: motion.easeOut,
      useNativeDriver: true,
    }).start();
  }, [shown]);

  const translateX = shown.interpolate({
    inputRange: [0, 1],
    outputRange: [reduced ? 0 : OFFSET, 0],
  });
  return (
    <Animated.View
      style={[
        styles.page,
        { paddingBottom: bottomInset, opacity: shown },
        { transform: [{ translateX }] },
        covered && styles.covered,
      ]}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  covered: { display: 'none' },
});
