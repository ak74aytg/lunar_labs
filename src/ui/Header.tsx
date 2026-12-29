import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { IconButton } from './Button';
import { Text } from './Text';
import { space, TOUCH } from './theme';

export function Header({
  title,
  onBack,
  children,
}: {
  title: string;
  /** Set for a page that was opened from another one. */
  onBack?: () => void;
  /** What can be done from here, at the far end. */
  children?: ReactNode;
}) {
  return (
    <View style={styles.header}>
      {onBack && <IconButton icon="back" label="Back" onPress={onBack} />}
      <Text variant="title" numberOfLines={1} style={styles.title}>
        {title}
      </Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  title: { flex: 1 },
});
