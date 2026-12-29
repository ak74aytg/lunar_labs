import { StyleSheet, View } from 'react-native';
import { useTheme } from './theme';

const LEVELS = [-90, -80, -70, -60];

/** The strength of a signal in four steps. Write the number next to it. */
export function SignalBars({ dbm }: { dbm: number }) {
  const theme = useTheme();
  return (
    <View style={styles.bars}>
      {LEVELS.map((level, index) => (
        <View
          key={level}
          style={[
            styles.bar,
            {
              height: 6 + index * 4,
              backgroundColor: dbm >= level ? theme.text : theme.border,
            },
          ]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 2 },
  bar: { width: 4, borderRadius: 2 },
});
