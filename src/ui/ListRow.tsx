import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { radius, space, TOUCH, useTheme } from './theme';

/** A line that opens something, or unfolds what is below it if [expanded] is set. */
export function ListRow({
  icon,
  label,
  detail,
  expanded,
  trailing,
  disabled = false,
  onPress,
}: {
  icon?: IconName;
  label: string;
  detail?: string | null;
  expanded?: boolean;
  trailing?: ReactNode;
  disabled?: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const arrow = expanded === undefined ? 'right' : expanded ? 'up' : 'down';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={detail ? `${label}, ${detail}` : label}
      accessibilityState={{ expanded, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      {icon && (
        <View style={[styles.icon, { backgroundColor: theme.sunken }]}>
          <Icon name={icon} size={20} />
        </View>
      )}
      <View style={styles.grow}>
        <Text variant="label">{label}</Text>
        {detail && (
          <Text variant="small" tone="muted" numberOfLines={2}>
            {detail}
          </Text>
        )}
      </View>
      {trailing}
      <Icon name={arrow} size={20} color="muted" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: TOUCH + 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grow: { flex: 1 },
  pressed: { opacity: 0.6 },
  disabled: { opacity: 0.45 },
});
