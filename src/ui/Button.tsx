import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { radius, space, TOUCH, useTheme, type ThemeColor } from './theme';

type Look = 'primary' | 'quiet' | 'plain' | 'destructive';

const INK: Record<Look, ThemeColor> = {
  primary: 'onPrimary',
  quiet: 'text',
  plain: 'text',
  destructive: 'error',
};

export function Button({
  label,
  onPress,
  look = 'primary',
  icon,
  disabled = false,
  busy = false,
}: {
  label: string;
  onPress: () => void;
  look?: Look;
  icon?: IconName;
  disabled?: boolean;
  /** Something this button started is still running. */
  busy?: boolean;
}) {
  const theme = useTheme();
  const fill = {
    primary: theme.primary,
    quiet: theme.sunken,
    plain: 'transparent',
    destructive: theme.errorSurface,
  }[look];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled, busy }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: fill },
        disabled && styles.disabled,
        pressed && styles.pressed,
      ]}
    >
      {busy ? (
        <ActivityIndicator size="small" color={theme[INK[look]]} />
      ) : (
        icon && <Icon name={icon} size={20} color={INK[look]} />
      )}
      <Text variant="label" style={[styles.label, { color: theme[INK[look]] }]}>
        {label}
      </Text>
    </Pressable>
  );
}

export function IconButton({
  icon,
  label,
  onPress,
  disabled = false,
  filled = false,
}: {
  icon: IconName;
  /** Read out, as the icon is all there is to see. */
  label: string;
  onPress: () => void;
  disabled?: boolean;
  filled?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.icon,
        filled && { backgroundColor: theme.sunken },
        disabled && styles.disabled,
        pressed && styles.pressed,
      ]}
    >
      <Icon name={icon} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: TOUCH,
    flexDirection: 'row',
    gap: space.sm,
    paddingHorizontal: space.lg + 2,
    paddingVertical: space.sm,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { flexShrink: 1, textAlign: 'center' },
  icon: {
    width: TOUCH,
    height: TOUCH,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: { opacity: 0.45 },
  pressed: { transform: [{ scale: 0.97 }], opacity: 0.85 },
});
