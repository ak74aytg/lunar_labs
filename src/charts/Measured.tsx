import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

/** Tells a chart how wide it can be. Its height is reserved from the start. */
export function Measured({
  height,
  children,
}: {
  height: number;
  children: (width: number) => ReactNode;
}) {
  const [width, setWidth] = useState(0);
  return (
    <View
      style={{ height }}
      onLayout={({ nativeEvent }) => {
        // A tab that is hidden has no width. It is drawn as before when it comes back.
        if (nativeEvent.layout.width > 0) {
          setWidth(Math.floor(nativeEvent.layout.width));
        }
      }}
    >
      {width > 0 && children(width)}
    </View>
  );
}
