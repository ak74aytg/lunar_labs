import { useCallback, useState } from 'react';
import { StatusBar, StyleSheet, useColorScheme, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { useConnectionState } from './src/hooks/useConnectionState';
import { DeviceScreen } from './src/screens/DeviceScreen';
import { DiagnosticsScreen } from './src/screens/DiagnosticsScreen';
import { DiscoveryScreen } from './src/screens/DiscoveryScreen';
import { useTheme } from './src/theme';

export default function App() {
  const dark = useColorScheme() === 'dark';
  const theme = useTheme();
  const connection = useConnectionState();
  const [logOpen, setLogOpen] = useState(false);
  const openLog = useCallback(() => setLogOpen(true), []);
  const closeLog = useCallback(() => setLogOpen(false), []);

  return (
    <SafeAreaProvider>
      <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
      <SafeAreaView
        style={[styles.screen, { backgroundColor: theme.background }]}
      >
        {logOpen && <DiagnosticsScreen onClose={closeLog} />}
        {/* Stays mounted under the log, so received values are kept. */}
        <View style={logOpen ? styles.hidden : styles.screen}>
          {connection.phase === 'DISCONNECTED' ? (
            <DiscoveryScreen
              notice={connection.error?.message ?? null}
              onOpenLog={openLog}
            />
          ) : (
            <DeviceScreen
              key={connection.address}
              connection={connection}
              onOpenLog={openLog}
            />
          )}
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  hidden: { display: 'none' },
});
