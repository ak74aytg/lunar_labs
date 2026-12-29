import { StyleSheet, Text as RNText, type TextProps } from 'react-native';
import { useTheme } from './theme';

type Tone = 'text' | 'muted' | 'error' | 'good' | 'onPrimary';
type Variant = keyof typeof styles;

export function Text({
  tone = 'text',
  variant = 'body',
  style,
  ...props
}: TextProps & { tone?: Tone; variant?: Variant }) {
  const theme = useTheme();
  return (
    <RNText
      accessibilityRole={
        variant === 'title' || variant === 'heading' ? 'header' : undefined
      }
      {...props}
      style={[styles[variant], { color: theme[tone] }, style]}
    />
  );
}

const styles = StyleSheet.create({
  /** The one number a screen is about. */
  hero: {
    fontSize: 52,
    lineHeight: 58,
    fontWeight: '300',
    letterSpacing: -1.5,
  },
  value: {
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '400',
    letterSpacing: -0.5,
  },
  title: {
    fontSize: 26,
    lineHeight: 32,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  heading: { fontSize: 17, lineHeight: 23, fontWeight: '600' },
  body: { fontSize: 15, lineHeight: 22 },
  label: { fontSize: 15, lineHeight: 20, fontWeight: '600' },
  small: { fontSize: 13, lineHeight: 18 },
  mono: { fontSize: 13, lineHeight: 19, fontFamily: 'monospace' },
});
