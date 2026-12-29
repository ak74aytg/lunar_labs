import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Card } from './Card';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { radius, space, useTheme } from './theme';

/** Says what went wrong. [children] can offer what to do next. */
export function ErrorNotice({
  message,
  children,
}: {
  message: string;
  children?: ReactNode;
}) {
  return (
    <Card tone="error">
      <View style={styles.line} accessibilityLiveRegion="polite">
        <Icon name="warning" color="error" />
        <Text tone="error" style={styles.grow}>
          {message}
        </Text>
      </View>
      {children}
    </Card>
  );
}

/** Says what a place is for as long as there is nothing in it. */
export function EmptyState({
  icon,
  title,
  message,
  children,
}: {
  icon: IconName;
  title: string;
  message: string;
  children?: ReactNode;
}) {
  const theme = useTheme();
  return (
    <View style={styles.empty}>
      <View style={[styles.badge, { backgroundColor: theme.sunken }]}>
        <Icon name={icon} size={28} color="muted" />
      </View>
      <Text variant="heading" style={styles.center}>
        {title}
      </Text>
      <Text tone="muted" style={styles.center}>
        {message}
      </Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', gap: space.md, alignItems: 'center' },
  grow: { flex: 1 },
  empty: { alignItems: 'center', gap: space.sm, paddingVertical: space.lg },
  badge: { padding: space.lg, borderRadius: radius.full },
  center: { textAlign: 'center' },
});
