import type { ReactNode } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { space } from '../ui/theme';

/** The scrolling content of a tab or a page. */
export function Screen({ children }: { children: ReactNode }) {
  return (
    <ScrollView
      contentContainerStyle={screenContent}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: space.lg,
    paddingTop: space.sm,
    paddingBottom: space.xl,
    gap: space.md,
  },
});

/** The same for lists, which scroll by themselves. */
export const screenContent = styles.content;
