import { useCallback } from 'react';
import { Watch } from '../watch/Watch';
import { useLoaded } from './useLoaded';

/**
 * The measurements of one day that are stored on this phone. Reads them again when [version]
 * changes.
 */
export function useDay(daysAgo: number, version: number) {
  const load = useCallback(async () => {
    const [day, timeline] = await Promise.all([
      Watch.day(daysAgo),
      Watch.timeline(daysAgo),
    ]);
    return { day, timeline, daysAgo, version };
  }, [daysAgo, version]);
  return useLoaded(load);
}

/** [count] days in a row, the oldest first. The last one was [until] days ago. */
export function useDays(count: number, until: number, version: number) {
  const load = useCallback(async () => {
    const days = await Promise.all(
      Array.from({ length: count }, (_, index) =>
        Watch.day(until + count - 1 - index),
      ),
    );
    return { days, until, version };
  }, [count, until, version]);
  return useLoaded(load);
}
