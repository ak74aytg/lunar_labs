import { Pressable, StyleSheet, View } from 'react-native';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { space, useTheme } from './theme';

export function TabBar<T extends string>({
  tabs,
  value,
  onChange,
  bottomInset,
}: {
  tabs: readonly { value: T; label: string; icon: IconName }[];
  value: T;
  onChange: (value: T) => void;
  /** The height of what the system draws over the lower edge. */
  bottomInset: number;
}) {
  const theme = useTheme();
  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.bar,
        {
          backgroundColor: theme.surface,
          borderTopColor: theme.border,
          paddingBottom: bottomInset + space.sm,
        },
      ]}
    >
      {tabs.map(tab => {
        const selected = tab.value === value;
        return (
          <Pressable
            key={tab.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={tab.label}
            onPress={() => onChange(tab.value)}
            style={styles.tab}
          >
            <View
              style={[
                styles.pill,
                { backgroundColor: selected ? theme.primary : theme.surface },
              ]}
            >
              <Icon name={tab.icon} color={selected ? 'onPrimary' : 'muted'} />
            </View>
            <Text
              variant="small"
              tone={selected ? 'text' : 'muted'}
              style={selected && styles.selected}
            >
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: space.sm,
  },
  tab: { flex: 1, alignItems: 'center', gap: 2 },
  pill: {
    paddingHorizontal: 20,
    paddingVertical: 5,
    borderRadius: 16,
  },
  selected: { fontWeight: '600' },
});
