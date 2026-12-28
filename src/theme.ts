import { useColorScheme } from 'react-native';

const light = {
  background: '#f4f5f8',
  surface: '#ffffff',
  border: '#d9dce4',
  text: '#171a21',
  muted: '#5b6272',
  accent: '#3549c4',
  onAccent: '#ffffff',
  error: '#b3261e',
};

const dark: typeof light = {
  background: '#101218',
  surface: '#1a1d26',
  border: '#313644',
  text: '#eceef4',
  muted: '#a2a9b9',
  accent: '#aab6ff',
  onAccent: '#121a4d',
  error: '#ffb4ab',
};

export type Theme = typeof light;

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light;
}
