import { useEffect, useState } from 'react';
import type { EventSubscription } from 'react-native';

/** Follows a state of the native side. The functions must not change between renders. */
export function useNativeState<T>(
  initial: T,
  read: () => Promise<T>,
  listen: (onChange: (state: T) => void) => EventSubscription,
): T {
  const [state, setState] = useState(initial);

  useEffect(() => {
    let eventSeen = false;
    const subscription = listen(next => {
      eventSeen = true;
      setState(next);
    });
    // Events are newer than this snapshot, so never let it overwrite one.
    read().then(snapshot => {
      if (!eventSeen) {
        setState(snapshot);
      }
    });
    return () => {
      eventSeen = true;
      subscription.remove();
    };
  }, [read, listen]);

  return state;
}
