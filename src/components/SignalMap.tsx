import { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Text as SvgText } from 'react-native-svg';
import type { DiscoveredDevice } from '../ble/types';
import { Measured } from '../charts/Measured';
import { polar } from '../charts/geometry';
import { Icon } from '../ui/Icon';
import { radius, useTheme } from '../ui/theme';
import { useReducedMotion } from '../ui/useMotion';

const HEIGHT = 250;
/** More would cover each other. The list has them all. */
const MOST = 24;
const [STRONG, WEAK] = [-40, -100];
/** How far from a device a tap still counts. */
const REACH = 28;

/** Where a device is drawn, from the middle (0) to the edge (1). */
const distance = (rssi: number) =>
  0.28 + 0.68 * Math.min(1, Math.max(0, (STRONG - rssi) / (STRONG - WEAK)));

/** Always the same for a device, so that it only moves towards the middle or away from it. */
function angleOf(address: string): number {
  let hash = 7;
  for (let index = 0; index < address.length; index++) {
    hash = (hash * 31 + address.charCodeAt(index)) % 3600;
  }
  return hash / 10;
}

/**
 * The devices around the phone. The stronger the signal, the closer to the middle. The list below
 * it says the same in words, so a screen reader skips the map.
 */
export function SignalMap({
  devices,
  scanning,
  selected,
  onSelect,
}: {
  devices: DiscoveredDevice[];
  scanning: boolean;
  /** An address. */
  selected: string | null;
  onSelect: (address: string) => void;
}) {
  const theme = useTheme();
  const shown = [...devices].sort((a, b) => b.rssi - a.rssi).slice(0, MOST);
  const center = HEIGHT / 2;
  const reach = center - 8;
  const places = shown.map(device => ({
    device,
    ...polar(center, reach * distance(device.rssi), angleOf(device.address)),
  }));

  return (
    <View importantForAccessibility="no-hide-descendants">
      <Measured height={HEIGHT}>
        {width => {
          const left = (width - HEIGHT) / 2;
          return (
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={({ nativeEvent: { locationX, locationY } }) => {
                const near = places
                  .map(({ device, x, y }) => ({
                    device,
                    away: Math.hypot(x + left - locationX, y - locationY),
                  }))
                  .sort((a, b) => a.away - b.away)[0];
                if (near && near.away < REACH) {
                  onSelect(near.device.address);
                }
              }}
            >
              <View pointerEvents="none" style={[styles.map, { start: left }]}>
                {scanning && <Pulse />}
                <Svg width={HEIGHT} height={HEIGHT}>
                  {[0.34, 0.67, 1].map(part => (
                    <Circle
                      key={part}
                      cx={center}
                      cy={center}
                      r={reach * part}
                      stroke={theme.border}
                      strokeWidth={1}
                      fill="none"
                    />
                  ))}
                  {places.map(({ device, x, y }) => {
                    const chosen = device.address === selected;
                    return (
                      <Circle
                        key={device.address}
                        cx={x}
                        cy={y}
                        r={chosen ? 9 : 6}
                        fill={device.name ? theme.steps : theme.outline}
                        stroke={chosen ? theme.text : theme.surface}
                        strokeWidth={2}
                      />
                    );
                  })}
                  {places
                    .filter(({ device }) => device.address === selected)
                    .map(({ device, x, y }) => (
                      <SvgText
                        key={device.address}
                        x={Math.min(HEIGHT - 60, Math.max(60, x))}
                        y={y > 28 ? y - 15 : y + 24}
                        fontSize={12}
                        fontWeight="600"
                        fill={theme.text}
                        textAnchor="middle"
                      >
                        {device.name ?? 'Unnamed device'}
                      </SvgText>
                    ))}
                </Svg>
                <View style={styles.phone}>
                  <View
                    style={[styles.disc, { backgroundColor: theme.primary }]}
                  >
                    <Icon name="bluetooth" color="onPrimary" />
                  </View>
                </View>
              </View>
            </Pressable>
          );
        }}
      </Measured>
    </View>
  );
}

/** Rings that leave the phone for as long as it is listening. */
function Pulse() {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const [phase] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (reduced) {
      return;
    }
    const loop = Animated.loop(
      Animated.timing(phase, {
        toValue: 1,
        duration: 2400,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [phase, reduced]);

  return reduced ? null : (
    <Animated.View
      style={[
        styles.pulse,
        {
          backgroundColor: theme.steps,
          opacity: phase.interpolate({
            inputRange: [0, 1],
            outputRange: [0.28, 0],
          }),
          transform: [
            {
              scale: phase.interpolate({
                inputRange: [0, 1],
                outputRange: [0.2, 1],
              }),
            },
          ],
        },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  map: { position: 'absolute', width: HEIGHT, height: HEIGHT },
  pulse: {
    position: 'absolute',
    top: 8,
    start: 8,
    width: HEIGHT - 16,
    height: HEIGHT - 16,
    borderRadius: HEIGHT / 2,
  },
  phone: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disc: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
