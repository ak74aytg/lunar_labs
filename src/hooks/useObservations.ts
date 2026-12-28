import { useCallback, useEffect, useState } from 'react';
import { errorMessage } from '../ble/BleClient';
import { Observations, type Observation } from '../protocol/Observations';

const SHOWN = 200;
const REFRESH_MS = 1000;

export function useObservations() {
  const [recording, setRecordingState] = useState(false);
  const [count, setCount] = useState(0);
  const [latest, setLatest] = useState<Observation[]>([]);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const [status, found] = await Promise.all([
      Observations.status(),
      Observations.latest(SHOWN),
    ]);
    setRecordingState(status.recording);
    setCount(status.count);
    setLatest(found);
  }, []);

  const run = useCallback(
    async (action: () => Promise<void>) => {
      setError(null);
      try {
        await action();
        await refresh();
        return true;
      } catch (e) {
        setError(errorMessage(e));
        return false;
      }
    },
    [refresh],
  );

  useEffect(() => {
    const update = () => refresh().catch(e => setError(errorMessage(e)));
    update();
    const timer = setInterval(update, REFRESH_MS);
    return () => clearInterval(timer);
  }, [refresh]);

  return {
    recording,
    count,
    latest,
    error,
    setRecording: (on: boolean) => run(() => Observations.setRecording(on)),
    addNote: (text: string) => run(() => Observations.addNote(text)),
    clear: () => run(Observations.clear),
    share: () => run(Observations.share),
  };
}
