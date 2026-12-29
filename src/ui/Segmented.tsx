import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './Text';
import { radius, space, TOUCH, useTheme } from './theme';

/** A choice between a few things of the same kind, all of them visible. */
export function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  const theme = useTheme();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={[styles.group, { backgroundColor: theme.sunken }]}
    >
      {options.map(option => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            onPress={() => onChange(option.value)}
            style={[
              styles.option,
              { backgroundColor: selected ? theme.surface : theme.sunken },
            ]}
          >
            <Text variant="label" tone={selected ? 'text' : 'muted'}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { flexDirection: 'row', borderRadius: radius.full, padding: 3 },
  option: {
    flex: 1,
    minHeight: TOUCH - 6,
    paddingHorizontal: space.sm,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
  },
});
