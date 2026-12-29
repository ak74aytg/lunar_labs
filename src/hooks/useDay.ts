import { useCallback, useEffect, useState } from 'react';
import { errorMessage } from '../ble/BleClient';
import type { Day } from '../watch/types';
import { Watch } from '../watch/Watch';

/** The measurements of one day that are stored on this phone. */
export function useDay(daysAgo: number) {
  const [day, setDay] = useState<Day | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    Watch.day(daysAgo).then(
      found => {
        if (!cancelled) {
          setDay(found);
          setError(null);
        }
      },
      e => {
        if (!cancelled) {
          setError(errorMessage(e));
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [daysAgo, version]);

  const reload = useCallback(() => setVersion(previous => previous + 1), []);
  return { day, error, reload };
}
