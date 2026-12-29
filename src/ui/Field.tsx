import type { ReactNode } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { IconButton } from './Button';
import { Text } from './Text';
import { radius, space, TOUCH, useTheme } from './theme';

type InputProps = {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  numeric?: boolean;
  placeholder?: string;
  /** Written next to the input, such as a unit. */
  suffix?: string;
  large?: boolean;
  onSubmit?: () => void;
  /** Adds a button that empties the input. */
  clearable?: boolean;
};

export function Input({
  label,
  value,
  onChangeText,
  numeric = false,
  placeholder = label,
  suffix,
  large = false,
  onSubmit,
  clearable = false,
}: InputProps) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.box,
        { borderColor: theme.outline, backgroundColor: theme.surface },
      ]}
    >
      <TextInput
        accessibilityLabel={suffix ? `${label}, ${suffix}` : label}
        placeholder={placeholder}
        placeholderTextColor={theme.muted}
        value={value}
        onChangeText={onChangeText}
        onSubmitEditing={onSubmit}
        autoCapitalize="none"
        autoCorrect={false}
        selectTextOnFocus={numeric}
        keyboardType={numeric ? 'number-pad' : 'default'}
        style={[styles.input, large && styles.large, { color: theme.text }]}
      />
      {suffix && <Text tone="muted">{suffix}</Text>}
      {clearable && value !== '' && (
        <IconButton
          icon="close"
          label={`Clear: ${label}`}
          onPress={() => onChangeText('')}
        />
      )}
    </View>
  );
}

/** An input whose label stays visible once something is entered. */
export function Field({
  hint,
  onStep,
  ...input
}: InputProps & {
  hint?: string | null;
  /** Adds a button on either side that change the value by one step. */
  onStep?: (direction: 1 | -1) => void;
}) {
  const step = (direction: 1 | -1): ReactNode =>
    onStep && (
      <IconButton
        filled
        icon={direction === 1 ? 'plus' : 'minus'}
        label={`${direction === 1 ? 'Increase' : 'Decrease'}: ${input.label}`}
        onPress={() => onStep(direction)}
      />
    );
  return (
    <View style={styles.field}>
      <Text variant="small" tone="muted" importantForAccessibility="no">
        {input.label}
      </Text>
      <View style={styles.steps}>
        {step(-1)}
        <View style={styles.grow}>
          <Input {...input} placeholder="" />
        </View>
        {step(1)}
      </View>
      {hint && (
        <Text variant="small" tone="muted">
          {hint}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    minHeight: TOUCH,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: space.md + 2,
  },
  input: { flex: 1, minHeight: TOUCH - 2, fontSize: 16, padding: 0 },
  large: {
    fontSize: 34,
    fontWeight: '300',
    textAlign: 'center',
    minHeight: 60,
  },
  field: { gap: space.xs },
  steps: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  grow: { flex: 1 },
});
