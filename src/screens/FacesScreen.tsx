import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { Screen } from '../components/Screen';
import { useAction } from '../hooks/useAction';
import { Button } from '../ui/Button';
import { Card, Row } from '../ui/Card';
import { Chip } from '../ui/Chip';
import { Header } from '../ui/Header';
import { ErrorNotice } from '../ui/Notice';
import { Skeleton } from '../ui/Skeleton';
import { Text } from '../ui/Text';
import { useToast } from '../ui/Toast';
import type { Faces } from '../watch/types';
import { Watch } from '../watch/Watch';

/** Switches between the clock faces that are on the watch. It cannot add new ones. */
export function FacesScreen({ onClose }: { onClose: () => void }) {
  const { busy, error, run } = useAction();
  const [faces, setFaces] = useState<Faces | null>(null);
  /** The face the watch was asked for, but did not show. */
  const [missed, setMissed] = useState<number | null>(null);
  const toast = useToast();

  const load = useCallback(
    () => run(async () => setFaces(await Watch.faces())),
    [run],
  );
  useEffect(() => {
    load();
  }, [load]);

  const choose = (id: number) =>
    run(async () => {
      setMissed(null);
      const shown = await Watch.setFace(id);
      setFaces(shown);
      if (shown.current === id) {
        toast(`The watch now shows face ${id}`);
      } else {
        setMissed(id);
      }
    });

  return (
    <Screen>
      <Header title="Clock face" onBack={onClose} />
      <Text tone="muted">
        Choose one of the clock faces that are on the watch. The watch only
        tells their numbers, so look at it to see what they are like. This app
        cannot add new ones.
      </Text>
      {error && <ErrorNotice message={error} />}
      {faces === null && busy && (
        <View accessible accessibilityLabel="Reading from the watch">
          <Skeleton height={112} />
        </View>
      )}
      {faces === null && !busy && (
        <>
          <Text tone="muted">
            The clock face is not known, so it cannot be changed from here. Your
            watch may not have this function.
          </Text>
          <Button look="quiet" label="Read again" onPress={load} />
        </>
      )}
      {faces && (
        <Card>
          <Text variant="heading" accessibilityLiveRegion="polite">
            {`Face ${faces.current} is shown`}
          </Text>
          {missed !== null && (
            <Text tone="error">
              {`The watch still shows face ${faces.current}. It may not have face ${missed}.`}
            </Text>
          )}
          {faces.ids ? (
            <Row>
              {faces.ids.map(id => (
                <Chip
                  key={id}
                  role="radio"
                  label={`Face ${id}`}
                  value={id === faces.current}
                  disabled={busy}
                  onChange={() => choose(id)}
                />
              ))}
            </Row>
          ) : (
            <Row>
              <Button
                look="quiet"
                icon="left"
                label="Previous face"
                disabled={busy || faces.current === 0}
                onPress={() => choose(faces.current - 1)}
              />
              <Button
                icon="right"
                label="Next face"
                disabled={busy || faces.current === LAST_FACE}
                onPress={() => choose(faces.current + 1)}
              />
            </Row>
          )}
        </Card>
      )}
    </Screen>
  );
}

/** The largest number that fits into the message. */
const LAST_FACE = 127;
