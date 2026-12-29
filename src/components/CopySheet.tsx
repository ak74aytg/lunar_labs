import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useAction } from '../hooks/useAction';
import { Button } from '../ui/Button';
import { ErrorNotice } from '../ui/Notice';
import { Sheet } from '../ui/Sheet';
import { Text } from '../ui/Text';
import { space, useTheme } from '../ui/theme';
import { useToast } from '../ui/Toast';
import type { CopyResult, HealthType } from '../watch/types';
import { Watch } from '../watch/Watch';
import { confirm } from './confirm';

const KINDS: Record<HealthType, string> = {
  ACTIVITY: 'steps',
  HEART_RATE: 'heart rate',
  SLEEP: 'sleep',
  BLOOD_OXYGEN: 'blood oxygen',
  HRV: 'heart rate variability',
  STRESS: 'stress',
};

/** Offers the two ways to get measurements from the watch. */
export function CopySheet({
  open,
  syncing,
  onClose,
  onCopied,
}: {
  open: boolean;
  syncing: HealthType | null;
  onClose: () => void;
  onCopied: () => void;
}) {
  const theme = useTheme();
  const toast = useToast();
  const { busy, error, run } = useAction();
  const copying = busy || syncing !== null;

  const copy = async (deleteFromWatch: boolean) => {
    let result: CopyResult | null = null;
    await run(async () => {
      result = await Watch.copyMeasurements(deleteFromWatch);
    });
    // An attempt that failed half way has copied something as well.
    onCopied();
    if (result) {
      const { received, added } = result as CopyResult;
      onClose();
      toast(`${received} records received, ${added} of them new`);
    }
  };

  const copyAll = () =>
    confirm({
      title: 'Clear the watch after copying?',
      message:
        'Every batch is stored on this phone first and then deleted from the watch. boAt Crest can no longer get these measurements from the watch. This cannot be undone.',
      action: 'Copy and clear',
      destructive: true,
      onConfirm: () => copy(true),
    });

  return (
    <Sheet open={open} title="Copy from the watch" onClose={onClose}>
      <Text tone="muted">
        The watch hands out its measurements in batches, and repeats a batch
        until it is deleted. So the first button copies only the oldest batch of
        each kind, and changes nothing on the watch.
      </Text>
      <View style={styles.status} accessibilityLiveRegion="polite">
        {copying && (
          <>
            <ActivityIndicator color={theme.text} />
            <Text variant="label">
              {syncing ? `Copying ${KINDS[syncing]}` : 'Copying'}
            </Text>
          </>
        )}
      </View>
      {error && <ErrorNotice message={error} />}
      <Button
        label="Copy the oldest batch"
        disabled={copying}
        onPress={() => copy(false)}
      />
      <Button
        look="destructive"
        label="Copy all and clear the watch"
        disabled={copying}
        onPress={copyAll}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  status: {
    minHeight: 24,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
});
