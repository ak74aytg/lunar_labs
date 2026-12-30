import { memo } from 'react';
import Svg, { Path } from 'react-native-svg';
import { useTheme, type ThemeColor } from './theme';

// Drawn on a grid of 24, with lines 1.8 wide.
const PATHS = {
  today: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18M12 7v5l3 2',
  trends: 'M4 20V11M10 20V4M16 20v-7M21 20H3',
  watch:
    'M12 6a6 6 0 1 0 0 12a6 6 0 0 0 0-12M9 6.5L9.6 3h4.8l.6 3.5M9 17.5l.6 3.5h4.8l.6-3.5M20 11v2',
  face: 'M7 3h10a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3M12 8v4l3 2',
  steps:
    'M7.5 4c1.8 0 2.8 2 2.8 4.200c0 1.600-.8 2.300-.8 3.800h-4c0-1.500-1-2.700-1-4.500c0-2 1.300-3.500 3-3.500M5.600 15h3.800c0 1.500-.6 2.500-1.900 2.500S5.600 16.500 5.600 15M16.500 7c-1.800 0-2.800 2-2.800 4.200c0 1.600.8 2.300.8 3.800h4c0-1.500 1-2.700 1-4.500c0-2-1.300-3.500-3-3.500M14.600 18h3.800c0 1.500-.6 2.500-1.900 2.500s-1.900-1-1.900-2.500',
  heart:
    'M12 20S4 15 4 9.300C4 6.700 6 5 8.100 5c1.700 0 3 .9 3.900 2.300C12.900 5.900 14.200 5 15.900 5C18 5 20 6.700 20 9.300C20 15 12 20 12 20',
  moon: 'M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500',
  drop: 'M12 3.500s6 6.300 6 10.800a6 6 0 0 1-12 0C6 9.800 12 3.500 12 3.500',
  pulse: 'M3 12h4l2.500-7l5 14l2.500-7h4',
  gauge: 'M5.600 18a9 9 0 1 1 12.800 0M12 13l4-4.500',
  alarm:
    'M12 6a7 7 0 1 0 0 14a7 7 0 0 0 0-14M12 9.500V13l2.300 1.500M3.500 6.500L6.500 4M20.500 6.500L17.500 4',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
  bluetooth: 'M7 7.500l10 9L12 21V3l5 4.500l-10 9',
  list: 'M9 6h11M9 12h11M9 18h11M4.500 6h.01M4.500 12h.01M4.500 18h.01',
  back: 'M19 12H5M11 6l-6 6l6 6',
  left: 'M14.500 6l-6 6l6 6',
  right: 'M9.500 6l6 6l-6 6',
  down: 'M6 9.500l6 6l6-6',
  up: 'M6 14.500l6-6l6 6',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  close: 'M6 6l12 12M18 6L6 18',
  check: 'M5 12.500l4.500 4.500L19 7.500',
  sync: 'M20 11a8 8 0 0 0-14.500-3.500L4 9.500M4 4.500v5h5M4 13a8 8 0 0 0 14.500 3.500l1.500-2M20 19.500v-5h-5',
  find: 'M12 10a2 2 0 1 0 0 4a2 2 0 0 0 0-4M8 16a5.700 5.700 0 0 1 0-8M16 8a5.700 5.700 0 0 1 0 8M5 19a9.900 9.900 0 0 1 0-14M19 5a9.900 9.900 0 0 1 0 14',
  trash:
    'M4.500 7h15M9.500 7V4.500h5V7M6.500 7l.8 12.500h9.400L17.500 7M10.300 11v5M13.700 11v5',
  share: 'M12 15V4M8 7.500L12 3.500l4 4M5 12v8h14v-8',
  search:
    'M10.500 4a6.500 6.500 0 1 0 0 13a6.500 6.500 0 0 0 0-13M15.300 15.300L20 20',
  person:
    'M12 4a4 4 0 1 0 0 8a4 4 0 0 0 0-8M4.500 20.500c.7-3.600 3.700-5.500 7.500-5.500s6.800 1.900 7.500 5.500',
  flag: 'M6 21V4M6 4.500h11.500l-2.500 4l2.500 4H6',
  quiet: 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18M8 12h8',
  hand: 'M12 20V8M8.500 11.500L12 8l3.500 3.500M5 4h14',
  walk: 'M13 3.500a1.500 1.500 0 1 0 0 3a1.500 1.500 0 0 0 0-3M7 12l2-3.500l4-1l2 3.500l3 1M12.500 8l-1.500 6l3 3v4M10.500 15.500L8 21',
  warning: 'M12 4L2.800 20h18.400L12 4M12 10v4.500M12 17.300v.01',
  record: 'M12 7a5 5 0 1 0 0 10a5 5 0 0 0 0-10',
} as const;

export type IconName = keyof typeof PATHS;

function IconShape({
  name,
  size = 22,
  color = 'text',
}: {
  name: IconName;
  size?: number;
  color?: ThemeColor;
}) {
  const theme = useTheme();
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d={PATHS[name]}
        stroke={theme[color]}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  );
}

/** Decoration: what it stands for is always said in words next to it, or as a label. */
export const Icon = memo(IconShape);
