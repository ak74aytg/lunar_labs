import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../ui/Text';
import { radius, TOUCH, useTheme } from '../ui/theme';
import { DAYS } from '../watch/format';

/** [days] are numbers from 0 for Monday to 6 for Sunday. */
export function DayPicker({
  days,
  onChange,
}: {
  days: number[];
  onChange: (days: number[]) => void;
}) {
  return (
    <View style={styles.week}>
      {DAYS.map((label, day) => (
        <DayButton
          key={label}
          label={label}
          value={days.includes(day)}
          onChange={on =>
            onChange(on ? [...days, day] : days.filter(other => other !== day))
          }
        />
      ))}
    </View>
  );
}

function DayButton({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      style={[
        styles.day,
        { backgroundColor: value ? theme.primary : theme.sunken },
      ]}
    >
      <Text
        variant="small"
        tone={value ? 'onPrimary' : 'text'}
        style={styles.name}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  week: { flexDirection: 'row', gap: 4 },
  day: {
    flex: 1,
    minHeight: TOUCH,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
  },
  name: { fontWeight: '600' },
});
