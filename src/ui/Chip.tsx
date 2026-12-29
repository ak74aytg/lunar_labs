import { Pressable, StyleSheet, View } from 'react-native';
import { Icon } from './Icon';
import { Text } from './Text';
import { radius, space, TOUCH, useTheme, type ThemeColor } from './theme';

/** One of several choices, or a filter that is on or off. */
export function Chip({
  label,
  value,
  onChange,
  disabled = false,
  role = 'checkbox',
  dot,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
  /** What it is to a screen reader: 'radio' if only one of several can be on. */
  role?: 'checkbox' | 'radio';
  /** Links the choice to the color of its data. */
  dot?: ThemeColor;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => onChange(!value)}
      style={({ pressed }) => [
        styles.chip,
        { backgroundColor: value ? theme.primary : theme.sunken },
        disabled && styles.disabled,
        pressed && styles.pressed,
      ]}
    >
      {dot && <View style={[styles.dot, { backgroundColor: theme[dot] }]} />}
      {!dot && value && role === 'checkbox' && (
        <Icon name="check" size={16} color="onPrimary" />
      )}
      <Text variant="label" tone={value ? 'onPrimary' : 'text'}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: TOUCH - 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm - 2,
    paddingHorizontal: space.md,
    borderRadius: radius.full,
  },
  dot: { width: 9, height: 9, borderRadius: 5 },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.8 },
});
