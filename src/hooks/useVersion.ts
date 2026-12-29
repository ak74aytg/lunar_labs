import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';

/** A number that changes when stored measurements may look different, also because it is another day. */
export function useVersion() {
  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion(previous => previous + 1), []);

  useEffect(() => {
    let day = new Date().toDateString();
    const app = AppState.addEventListener('change', state => {
      const now = new Date().toDateString();
      if (state === 'active' && now !== day) {
        day = now;
        refresh();
      }
    });
    return () => app.remove();
  }, [refresh]);

  return { version, refresh };
}
