import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Icon } from './Icon';
import { Text } from './Text';
import { motion, radius, space, useTheme } from './theme';

const SHOWN_MS = 4000;

const ToastContext = createContext<(message: string) => void>(() => {});

/** Tells that something the user did has worked. */
export const useToast = () => useContext(ToastContext);

/** Shows one message at a time over [children], [bottom] above the lower edge. */
export function ToastProvider({
  bottom,
  children,
}: {
  bottom: number;
  children: ReactNode;
}) {
  const [toast, setToast] = useState<{ message: string; id: number } | null>(
    null,
  );
  const show = useCallback(
    (message: string) =>
      setToast(previous => ({ message, id: (previous?.id ?? 0) + 1 })),
    [],
  );

  useEffect(() => {
    if (!toast) {
      return;
    }
    const timer = setTimeout(() => setToast(null), SHOWN_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  return (
    <ToastContext.Provider value={show}>
      {children}
      {/* A screen reader only announces changes within a region it already knows. */}
      <View
        pointerEvents="none"
        accessibilityLiveRegion="polite"
        style={[styles.area, { bottom }]}
      >
        {toast && <Message key={toast.id} message={toast.message} />}
      </View>
    </ToastContext.Provider>
  );
}

function Message({ message }: { message: string }) {
  const theme = useTheme();
  const [shown] = useState(() => new Animated.Value(0));

  useEffect(() => {
    Animated.timing(shown, {
      toValue: 1,
      duration: motion.small,
      easing: motion.easeOut,
      useNativeDriver: true,
    }).start();
  }, [shown]);

  return (
    <Animated.View
      style={[styles.toast, { backgroundColor: theme.primary, opacity: shown }]}
    >
      <Icon name="check" size={18} color="onPrimary" />
      <Text tone="onPrimary" style={styles.text}>
        {message}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  area: {
    position: 'absolute',
    start: space.lg,
    end: space.lg,
    alignItems: 'center',
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderRadius: radius.md,
  },
  text: { flexShrink: 1 },
});
