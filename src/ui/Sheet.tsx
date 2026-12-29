import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  Modal,
  PanResponder,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconButton } from './Button';
import { Text } from './Text';
import { motion, radius, space, useTheme } from './theme';
import { useReducedMotion } from './useMotion';

const FAR = 120;
const FAST = 0.8;

/** A panel from the lower edge. Closes with a tap beside it, a drag down, or the back button. */
export function Sheet({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  // Stays until it has left the screen.
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) {
    setMounted(true);
  }
  return (
    <Modal
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      visible={mounted}
      animationType="none"
      onRequestClose={onClose}
    >
      <Panel
        open={open}
        title={title}
        onClose={onClose}
        onGone={() => setMounted(false)}
      >
        {children}
      </Panel>
    </Modal>
  );
}

function Panel({
  open,
  title,
  onClose,
  onGone,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  onGone: () => void;
  children: ReactNode;
}) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [shown] = useState(() => new Animated.Value(0));
  // Follows the finger, which only a script can do.
  const [drag] = useState(() => new Animated.Value(0));

  const latest = useRef({ onClose, onGone });
  useEffect(() => {
    latest.current = { onClose, onGone };
  });

  useEffect(() => {
    const move = Animated.timing(shown, {
      toValue: open ? 1 : 0,
      duration: open ? motion.enter : motion.exit,
      easing: motion.easeOut,
      useNativeDriver: true,
    });
    move.start(({ finished }) => {
      if (finished && !open) {
        latest.current.onGone();
      }
    });
    return () => move.stop();
  }, [open, shown]);

  const [responder] = useState(() =>
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, { dx, dy }) =>
        dy > 6 && dy > Math.abs(dx),
      onPanResponderMove: (_, { dy }) => drag.setValue(Math.max(0, dy)),
      onPanResponderRelease: (_, { dy, vy }) => {
        if (dy > FAR || vy > FAST) {
          latest.current.onClose();
        } else {
          Animated.spring(drag, {
            toValue: 0,
            velocity: vy,
            bounciness: 0,
            useNativeDriver: true,
          }).start();
        }
      },
      onPanResponderTerminate: () => drag.setValue(0),
    }),
  );

  const opacity = reduced ? shown : 1;
  const slide = shown.interpolate({
    inputRange: [0, 1],
    outputRange: [reduced ? 0 : height * 0.6, 0],
  });
  return (
    <View style={styles.fill}>
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: theme.scrim, opacity: shown },
        ]}
      >
        <Pressable
          accessible={false}
          importantForAccessibility="no"
          style={styles.fill}
          onPress={onClose}
        />
      </Animated.View>
      <Animated.View
        accessibilityViewIsModal
        style={[
          styles.panel,
          {
            backgroundColor: theme.surface,
            paddingBottom: insets.bottom + space.lg,
            opacity,
            transform: [{ translateY: Animated.add(slide, drag) }],
          },
        ]}
      >
        <View {...responder.panHandlers} style={styles.grip}>
          <View style={[styles.handle, { backgroundColor: theme.outline }]} />
          <View style={styles.head}>
            <Text variant="title" style={styles.title}>
              {title}
            </Text>
            <IconButton filled icon="close" label="Close" onPress={onClose} />
          </View>
        </View>
        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  panel: {
    position: 'absolute',
    start: 0,
    end: 0,
    bottom: 0,
    borderTopStartRadius: radius.lg + 4,
    borderTopEndRadius: radius.lg + 4,
    paddingHorizontal: space.lg + 4,
    gap: space.md,
  },
  grip: { paddingTop: space.md, gap: space.sm },
  handle: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2 },
  head: { flexDirection: 'row', alignItems: 'center' },
  title: { flex: 1 },
});
