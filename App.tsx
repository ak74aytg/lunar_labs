import { StatusBar, StyleSheet, useColorScheme } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { useConnectionState } from './src/hooks/useConnectionState';
import { DeviceScreen } from './src/screens/DeviceScreen';
import { DiscoveryScreen } from './src/screens/DiscoveryScreen';
import { useTheme } from './src/theme';

export default function App() {
  const dark = useColorScheme() === 'dark';
  const theme = useTheme();
  const connection = useConnectionState();

  return (
    <SafeAreaProvider>
      <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
      <SafeAreaView
        style={[styles.screen, { backgroundColor: theme.background }]}
      >
        {connection.phase === 'DISCONNECTED' ? (
          <DiscoveryScreen notice={connection.error?.message ?? null} />
        ) : (
          <DeviceScreen key={connection.address} connection={connection} />
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({ screen: { flex: 1 } });
