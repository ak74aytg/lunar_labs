import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { radius, space, useTheme } from './theme';

export function Card({
  children,
  tone = 'plain',
  style,
}: {
  children: ReactNode;
  tone?: 'plain' | 'error';
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor:
            tone === 'error' ? theme.errorSurface : theme.surface,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/** Things side by side, which continue on the next line where the screen is narrow. */
export function Row({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[styles.row, style]}>{children}</View>;
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, padding: space.lg, gap: space.md },
  row: { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' },
});
