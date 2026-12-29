import { useState } from 'react';
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { shortUuid, standardName } from '../ble/uuids';
import { confirm } from '../components/confirm';
import { screenContent } from '../components/Screen';
import { useObservations } from '../hooks/useObservations';
import { characteristicUuid, hexDump, parseHex } from '../protocol/hex';
import type { Observation } from '../protocol/Observations';
import { Button } from '../ui/Button';
import { Card, Row } from '../ui/Card';
import { Chip } from '../ui/Chip';
import { Input } from '../ui/Field';
import { Header } from '../ui/Header';
import { Icon } from '../ui/Icon';
import { EmptyState, ErrorNotice } from '../ui/Notice';
import { Text } from '../ui/Text';
import { space } from '../ui/theme';

type Kind = Observation['kind'];

export function DiagnosticsScreen({ onClose }: { onClose: () => void }) {
  const log = useObservations();
  const [note, setNote] = useState('');
  const [openId, setOpenId] = useState<number | null>(null);
  const [kind, setKind] = useState<Kind | null>(null);
  const kinds = [...new Set(log.latest.map(entry => entry.kind))].sort();
  // A kind that is no longer among the latest entries would hide all of them.
  const filter = kind !== null && kinds.includes(kind) ? kind : null;

  const saveNote = async () => {
    if (note.trim() !== '' && (await log.addNote(note.trim()))) {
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
      <Header title="Observations" onBack={onClose} />
      <Card>
        <View style={styles.line}>
          <Icon name="record" color={log.recording ? 'error' : 'muted'} />
          <Text variant="heading" accessibilityLiveRegion="polite">
            {log.recording ? 'Recording' : 'Not recording'}
          </Text>
        </View>
        <Text variant="small" tone="muted">
          While recording, everything the watch and this app send to each other
          is stored on this phone. It can include health data such as heart
          rate, and the number this app logs in to the watch with. Nothing
          leaves the phone unless you share it.
        </Text>
        <Button
          label={log.recording ? 'Stop recording' : 'Start recording'}
          look={log.recording ? 'quiet' : 'primary'}
          onPress={() => log.setRecording(!log.recording)}
        />
      </Card>
      <Input
        label="Note, for example: pressed the button"
        value={note}
        onChangeText={setNote}
        onSubmit={saveNote}
      />
      <Row>
        <Button
          look="quiet"
          icon="plus"
          label="Add note"
          disabled={note.trim() === ''}
          onPress={saveNote}
        />
        <Button
          look="quiet"
          icon="share"
          label="Share"
          disabled={log.count === 0}
          onPress={log.share}
        />
        <Button
          look="destructive"
          icon="trash"
          label="Delete all"
          disabled={log.count === 0}
          onPress={confirmClear}
        />
      </Row>
      {log.error && <ErrorNotice message={log.error} />}
      {kinds.length > 1 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.kinds}
        >
          <Chip
            role="radio"
            label="All"
            value={filter === null}
            onChange={() => setKind(null)}
          />
          {kinds.map(it => (
            <Chip
              key={it}
              role="radio"
              label={sentence(it)}
              value={filter === it}
              onChange={() => setKind(it)}
            />
          ))}
        </ScrollView>
      )}
      <Text variant="small" tone="muted">
        {log.count > log.latest.length
          ? `${log.count} entries, showing the latest ${log.latest.length}`
          : `${log.count} entries`}
      </Text>
    </View>
  );

  return (
    <FlatList
      data={
        filter === null
          ? log.latest
          : log.latest.filter(entry => entry.kind === filter)
      }
      keyExtractor={entry => String(entry.id)}
      ListHeaderComponent={header}
      ListEmptyComponent={
        <EmptyState
          icon="list"
          title="Nothing recorded"
          message="Start recording, then use the watch or the app."
        />
      }
      contentContainerStyle={screenContent}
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

/** "NOTIFICATION" as "Notification". */
const sentence = (kind: Kind) => kind[0] + kind.slice(1).toLowerCase();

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
          {new Date(entry.atMs).toLocaleTimeString()} {sentence(entry.kind)}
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
  header: { gap: space.md },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  kinds: { gap: space.sm },
});
