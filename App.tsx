import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  StatusBar,
  StyleSheet,
  useColorScheme,
  View,
} from 'react-native';
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { PageLayer } from './src/components/PageLayer';
import { useConnectionState } from './src/hooks/useConnectionState';
import { usePages, type Page } from './src/hooks/usePages';
import { useVersion } from './src/hooks/useVersion';
import { useWatchState } from './src/hooks/useWatchState';
import { AlarmsScreen } from './src/screens/AlarmsScreen';
import { DeviceScreen } from './src/screens/DeviceScreen';
import { DiagnosticsScreen } from './src/screens/DiagnosticsScreen';
import { DiscoveryScreen } from './src/screens/DiscoveryScreen';
import { FacesScreen } from './src/screens/FacesScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { TodayScreen } from './src/screens/TodayScreen';
import { TrendsScreen } from './src/screens/TrendsScreen';
import { WatchScreen } from './src/screens/WatchScreen';
import { Button } from './src/ui/Button';
import { Card } from './src/ui/Card';
import { TabBar } from './src/ui/TabBar';
import { Text } from './src/ui/Text';
import { space, useTheme } from './src/ui/theme';
import { ToastProvider } from './src/ui/Toast';
import { knownStepGoal } from './src/watch/stepGoal';
import { Watch } from './src/watch/Watch';

type Tab = 'today' | 'trends' | 'watch';

const TABS = [
  { value: 'today', label: 'Today', icon: 'today' },
  { value: 'trends', label: 'Trends', icon: 'trends' },
  { value: 'watch', label: 'Watch', icon: 'watch' },
] as const;

/** Keeps messages above the tabs. */
const TOAST_BOTTOM = 88;

export default function App() {
  return (
    <SafeAreaProvider>
      <Shell />
    </SafeAreaProvider>
  );
}

function Shell() {
  const dark = useColorScheme() === 'dark';
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const connection = useConnectionState();
  const watch = useWatchState();
  const connected = connection.phase !== 'DISCONNECTED';
  const { pages, open, close } = usePages(connected);
  const { version, refresh } = useVersion();
  const [daysAgo, setDaysAgo] = useState(0);
  const [tab, setTab] = useState<Tab>('today');
  // A tab starts to work when it is first opened.
  const [visited, setVisited] = useState<Tab[]>(['today']);
  const lastAddress = useRef<string | null>(null);
  useEffect(() => {
    const address = connection.address;
    if (address && address !== lastAddress.current) {
      // The goal of one watch says nothing about another one.
      if (lastAddress.current) {
        knownStepGoal.set(null);
      }
      lastAddress.current = address;
    }
  }, [connection.address]);
  const openLog = () => open('log');

  const openTab = (next: Tab) => {
    setTab(next);
    setVisited(previous =>
      previous.includes(next) ? previous : [...previous, next],
    );
  };

  const renderWatch = () => {
    if (!connected) {
      return (
        <DiscoveryScreen
          notice={connection.error?.message ?? null}
          onOpenLog={openLog}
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

  const renderTab = (name: Tab): ReactNode => {
    switch (name) {
      case 'today':
        return (
          <TodayScreen
            watch={watch}
            daysAgo={daysAgo}
            version={version}
            onChangeDay={setDaysAgo}
            onCopied={refresh}
            onOpenWatch={() => openTab('watch')}
          />
        );
      case 'trends':
        return (
          <TrendsScreen
            version={version}
            onOpenDay={day => {
              setDaysAgo(day);
              openTab('today');
            }}
          />
        );
      case 'watch':
        return renderWatch();
    }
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
      case 'alarms':
        return <AlarmsScreen onClose={close} />;
      case 'faces':
        return <FacesScreen onClose={close} />;
      case 'settings':
        return <SettingsScreen schedules={watch.schedules} onClose={close} />;
    }
  };

  // Covered screens stay mounted, so received and typed values are kept.
  return (
    // The app draws behind the keyboard, as Android no longer makes room for it.
    <KeyboardAvoidingView
      behavior="padding"
      style={[
        styles.fill,
        {
          backgroundColor: theme.background,
          paddingTop: insets.top,
          paddingLeft: insets.left,
          paddingRight: insets.right,
        },
      ]}
    >
      <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
      <ToastProvider bottom={insets.bottom + TOAST_BOTTOM}>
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
        <View style={pages.length > 0 ? styles.hidden : styles.fill}>
          {visited.map(name => (
            <View key={name} style={name === tab ? styles.fill : styles.hidden}>
              {renderTab(name)}
            </View>
          ))}
          <TabBar
            tabs={TABS}
            value={tab}
            onChange={openTab}
            bottomInset={insets.bottom}
          />
        </View>
        {pages.map((page, index) => (
          <PageLayer
            key={page}
            covered={index < pages.length - 1}
            bottomInset={insets.bottom}
          >
            {renderPage(page)}
          </PageLayer>
        ))}
      </ToastProvider>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  hidden: { display: 'none' },
  banner: { padding: space.lg, paddingBottom: 0 },
});
