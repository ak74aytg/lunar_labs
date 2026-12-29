import { useEffect, useState } from 'react';
import { errorMessage } from '../ble/BleClient';

/**
 * Loads something again whenever [load] changes. What was loaded before stays until then, so that
 * nothing on the screen jumps. [load] must come from useCallback.
 */
export function useLoaded<T>(load: () => Promise<T>) {
  const [state, setState] = useState<{
    value: T | null;
    error: string | null;
    from: (() => Promise<T>) | null;
  }>({ value: null, error: null, from: null });

  useEffect(() => {
    let current = true;
    load().then(
      value => current && setState({ value, error: null, from: load }),
      e =>
        current &&
        setState(previous => ({
          value: previous.value,
          error: errorMessage(e),
          from: load,
        })),
    );
    return () => {
      current = false;
    };
  }, [load]);

  return {
    value: state.value,
    error: state.error,
    loading: state.from !== load,
  };
}
