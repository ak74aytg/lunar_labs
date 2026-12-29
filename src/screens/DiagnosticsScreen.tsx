import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { shortUuid, standardName } from '../ble/uuids';
import { confirm } from '../components/confirm';
import { Button, Card, Input, Text } from '../components/ui';
import { useObservations } from '../hooks/useObservations';
import { characteristicUuid, hexDump, parseHex } from '../protocol/hex';
import type { Observation } from '../protocol/Observations';

export function DiagnosticsScreen({ onClose }: { onClose: () => void }) {
  const log = useObservations();
  const [note, setNote] = useState('');
  const [openId, setOpenId] = useState<number | null>(null);

  const saveNote = async () => {
    if (await log.addNote(note.trim())) {
      setNote('');
    }
  };

  const confirmClear = () =>
    confirm({
      title: 'Delete all observations?',
      message: `${log.count} entries on this phone will be deleted. This cannot be undone.`,
      action: 'Delete',
      destructive: true,
      onConfirm: log.clear,
    });

  const header = (
    <View style={styles.header}>
      <Button secondary label="Back" onPress={onClose} />
      <Text variant="title">Observations</Text>
      <Text tone="muted">
        While recording, everything the watch and this app send to each other is
        stored on this phone. It can include health data such as heart rate, and
        the number this app logs in to the watch with. Nothing leaves the phone
        unless you share it.
      </Text>
      <Button
        label={log.recording ? 'Stop recording' : 'Start recording'}
        secondary={log.recording}
        onPress={() => log.setRecording(!log.recording)}
      />
      <Input
        label="Note, for example: pressed the button"
        value={note}
        onChangeText={setNote}
      />
      <Button
        secondary
        label="Add note"
        disabled={note.trim() === ''}
        onPress={saveNote}
      />
      <View style={styles.row}>
        <Button
          secondary
          label="Share"
          disabled={log.count === 0}
          onPress={log.share}
        />
        <Button
          secondary
          label="Delete all"
          disabled={log.count === 0}
          onPress={confirmClear}
        />
      </View>
      {log.error && <Text tone="error">{log.error}</Text>}
      <Text variant="small" tone="muted">
        {log.count > log.latest.length
          ? `${log.count} entries, showing the latest ${log.latest.length}`
          : `${log.count} entries`}
      </Text>
    </View>
  );

  return (
    <FlatList
      data={log.latest}
      keyExtractor={entry => String(entry.id)}
      ListHeaderComponent={header}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      renderItem={({ item }) => (
        <Entry
          entry={item}
          open={item.id === openId}
          onToggle={() => setOpenId(item.id === openId ? null : item.id)}
        />
      )}
    />
  );
}

function Entry({
  entry,
  open,
  onToggle,
}: {
  entry: Observation;
  open: boolean;
  onToggle: () => void;
}) {
  const uuid = entry.characteristicId
    ? characteristicUuid(entry.characteristicId)
    : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      onPress={onToggle}
    >
      <Card>
        <Text variant="small" tone="muted">
          {new Date(entry.atMs).toLocaleTimeString()} {entry.kind.toLowerCase()}
        </Text>
        {uuid && (
          <Text variant="mono">
            {shortUuid(uuid)} {standardName(uuid) ?? '(unknown)'}
          </Text>
        )}
        {entry.text && (
          <Text numberOfLines={open ? undefined : 2}>{entry.text}</Text>
        )}
        {entry.hex != null &&
          (open ? (
            <>
              <Text variant="small" tone="muted">
                {parseHex(entry.hex).length} bytes
              </Text>
              {hexDump(entry.hex).map(row => (
                <Text key={row} variant="mono">
                  {row}
                </Text>
              ))}
            </>
          ) : (
            <Text variant="mono" numberOfLines={1}>
              {entry.hex || '(empty)'}
            </Text>
          ))}
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, gap: 12 },
  header: { gap: 12 },
  row: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
});
