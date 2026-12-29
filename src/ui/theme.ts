import { Easing, useColorScheme } from 'react-native';

// Controls are ink on moonlight, and the reverse in the dark. Color belongs to the measurements, so
// that whatever is colored on a screen is data.

const light = {
  background: '#eef0f5',
  surface: '#ffffff',
  /** Fills of quiet controls, and tracks. */
  sunken: '#e3e7ef',
  border: '#d3d8e3',
  /** Outlines of controls, which must stand out from what is around them. */
  outline: '#7a8397',
  text: '#141826',
  muted: '#535c70',
  primary: '#1b2138',
  onPrimary: '#ffffff',
  error: '#b3261e',
  errorSurface: '#fbe9e7',
  good: '#006c10',
  scrim: 'rgba(12, 16, 30, 0.45)',

  steps: '#257de0',
  heartRate: '#ec4647',
  sleep: '#6a4ce2',
  bloodOxygen: '#00a386',
  hrv: '#c2478a',
  stress: '#c97a00',

  // Checked for color blindness in this order, against the surface.
  deep: '#4a30b8',
  light: '#9a88ee',
  rem: '#00a386',
  awake: '#f47230',

  grid: '#e4e7ee',
};

const dark: typeof light = {
  background: '#0e1220',
  surface: '#181d2c',
  sunken: '#252c3f',
  border: '#2d354a',
  outline: '#7f89a3',
  text: '#eceff8',
  muted: '#a5aec4',
  primary: '#e6eaf6',
  onPrimary: '#141826',
  error: '#ffb4ab',
  errorSurface: '#3a1f22',
  good: '#53c556',
  scrim: 'rgba(3, 5, 12, 0.65)',

  steps: '#338ced',
  heartRate: '#eb6263',
  sleep: '#9887ef',
  bloodOxygen: '#00a888',
  hrv: '#e24d8b',
  stress: '#d28e05',

  deep: '#6048d4',
  light: '#9887ef',
  rem: '#00a888',
  awake: '#e76624',

  grid: '#2a3145',
};

export type Theme = typeof light;
export type ThemeColor = keyof Theme;

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light;
}

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;
/** [full] makes a pill or a circle of anything up to twice as high. */
export const radius = { md: 14, lg: 24, full: 40 } as const;

/** The smallest height of anything that can be tapped. */
export const TOUCH = 48;

export const motion = {
  press: 120,
  small: 180,
  enter: 260,
  exit: 200,
  easeOut: Easing.bezier(0.23, 1, 0.32, 1),
} as const;
