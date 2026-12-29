import { StyleSheet, View } from 'react-native';
import { radius, useTheme } from './theme';

/** Keeps the place of something that is still being loaded, in its final size. */
export function Skeleton({
  height,
  width = '100%',
}: {
  height: number;
  width?: number | `${number}%`;
}) {
  const theme = useTheme();
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      style={[styles.box, { height, width, backgroundColor: theme.sunken }]}
    />
  );
}

const styles = StyleSheet.create({ box: { borderRadius: radius.md } });
