import { StatusBar, StyleSheet, useColorScheme, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Button, Card, Text } from './src/components/ui';
import { useConnectionState } from './src/hooks/useConnectionState';
import { usePages, type Page } from './src/hooks/usePages';
import { useWatchState } from './src/hooks/useWatchState';
import { AlarmsScreen } from './src/screens/AlarmsScreen';
import { DeviceScreen } from './src/screens/DeviceScreen';
import { DiagnosticsScreen } from './src/screens/DiagnosticsScreen';
import { DiscoveryScreen } from './src/screens/DiscoveryScreen';
import { MeasurementsScreen } from './src/screens/MeasurementsScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { WatchScreen } from './src/screens/WatchScreen';
import { useTheme } from './src/theme';
import { Watch } from './src/watch/Watch';

export default function App() {
  const dark = useColorScheme() === 'dark';
  const theme = useTheme();
  const connection = useConnectionState();
  const watch = useWatchState();
  const connected = connection.phase !== 'DISCONNECTED';
  const { pages, open, close } = usePages(connected);
  const openLog = () => open('log');

  const renderMain = () => {
    if (!connected) {
      return (
        <DiscoveryScreen
          notice={connection.error?.message ?? null}
          onOpen={open}
        />
      );
    }
    return watch.supported ? (
      <WatchScreen
        key={connection.address}
        connection={connection}
        watch={watch}
        onOpen={open}
      />
    ) : (
      <DeviceScreen
        key={connection.address}
        connection={connection}
        onOpenLog={openLog}
      />
    );
  };

  const renderPage = (page: Page) => {
    switch (page) {
      case 'log':
        return <DiagnosticsScreen onClose={close} />;
      case 'services':
        return (
          <DeviceScreen
            connection={connection}
            onOpenLog={openLog}
            onClose={close}
          />
        );
      case 'measurements':
        return <MeasurementsScreen watch={watch} onClose={close} />;
      case 'alarms':
        return <AlarmsScreen onClose={close} />;
      case 'settings':
        return <SettingsScreen schedules={watch.schedules} onClose={close} />;
    }
  };

  const layers = [
    { key: 'main', screen: renderMain() },
    ...pages.map(page => ({ key: page, screen: renderPage(page) })),
  ];

  return (
    <SafeAreaProvider>
      <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
      <SafeAreaView
        style={[styles.screen, { backgroundColor: theme.background }]}
      >
        {watch.ringing && (
          <View style={styles.banner}>
            <Card>
              <Text variant="heading" accessibilityLiveRegion="assertive">
                Your watch is looking for this phone
              </Text>
              <Button
                label="Stop ringing"
                onPress={() => Watch.stopRinging()}
              />
            </Card>
          </View>
        )}
        {/* Covered screens stay mounted, so received and typed values are kept. */}
        {layers.map(({ key, screen }, index) => (
          <View
            key={key}
            style={index < layers.length - 1 ? styles.hidden : styles.screen}
          >
            {screen}
          </View>
        ))}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  hidden: { display: 'none' },
  banner: { padding: 16, paddingBottom: 0 },
});
