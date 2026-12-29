import type { ComponentProps, ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  Text as RNText,
  TextInput,
  View,
  type TextProps,
} from 'react-native';
import { useTheme } from '../theme';

type Tone = 'text' | 'muted' | 'error';
type Variant = 'title' | 'heading' | 'body' | 'small' | 'mono';

export function Text({
  tone = 'text',
  variant = 'body',
  style,
  ...props
}: TextProps & { tone?: Tone; variant?: Variant }) {
  const theme = useTheme();
  return (
    <RNText
      {...props}
      accessibilityRole={variant === 'title' ? 'header' : undefined}
      style={[styles[variant], { color: theme[tone] }, style]}
    />
  );
}

export function Button({
  label,
  onPress,
  disabled = false,
  secondary = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  secondary?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { borderColor: theme.accent },
        !secondary && { backgroundColor: theme.accent },
        (pressed || disabled) && styles.dimmed,
      ]}
    >
      <RNText
        style={[
          styles.buttonLabel,
          { color: secondary ? theme.accent : theme.onAccent },
        ]}
      >
        {label}
      </RNText>
    </Pressable>
  );
}

export function Toggle({
  label,
  value,
  onChange,
  disabled = false,
}: {
  label: string;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      disabled={disabled}
      onPress={() => onChange(!value)}
      style={[
        styles.toggle,
        { borderColor: value ? theme.accent : theme.border },
        value && { backgroundColor: theme.accent },
        disabled && styles.dimmed,
      ]}
    >
      <RNText style={{ color: value ? theme.onAccent : theme.muted }}>
        {label}
      </RNText>
    </Pressable>
  );
}

export function Input({
  label,
  value,
  onChangeText,
  numeric = false,
  placeholder = label,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  numeric?: boolean;
  placeholder?: string;
}) {
  const theme = useTheme();
  return (
    <TextInput
      accessibilityLabel={label}
      placeholder={placeholder}
      placeholderTextColor={theme.muted}
      value={value}
      onChangeText={onChangeText}
      autoCapitalize="none"
      autoCorrect={false}
      keyboardType={numeric ? 'number-pad' : 'default'}
      style={[
        styles.input,
        {
          color: theme.text,
          borderColor: theme.border,
          backgroundColor: theme.surface,
        },
      ]}
    />
  );
}

/** An input whose label stays visible once something is entered. */
export function Field(props: ComponentProps<typeof Input>) {
  return (
    <View style={styles.field}>
      <Text variant="small" tone="muted" importantForAccessibility="no">
        {props.label}
      </Text>
      <Input {...props} placeholder="" />
    </View>
  );
}

export function Row({ children }: { children: ReactNode }) {
  return <View style={styles.row}>{children}</View>;
}

export function Card({ children }: { children: ReactNode }) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: theme.surface, borderColor: theme.border },
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 24, fontWeight: '700' },
  heading: { fontSize: 16, fontWeight: '600' },
  body: { fontSize: 15, lineHeight: 21 },
  small: { fontSize: 13, lineHeight: 18 },
  mono: { fontSize: 13, lineHeight: 19, fontFamily: 'monospace' },
  button: {
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonLabel: { fontSize: 15, fontWeight: '600' },
  dimmed: { opacity: 0.5 },
  toggle: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: 24,
    borderWidth: 1,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    fontSize: 15,
  },
  field: { gap: 4 },
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  card: { borderWidth: 1, borderRadius: 12, padding: 14, gap: 8 },
});
