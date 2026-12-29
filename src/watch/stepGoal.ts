type Listener = () => void;

const listeners = new Set<Listener>();
let steps: number | null = null;

/**
 * The step goal as last read from the watch or saved to it. The app does not ask the watch for it
 * by itself, so it is null until the user has.
 */
export const knownStepGoal = {
  get: () => steps,
  set: (next: number | null) => {
    steps = next;
    listeners.forEach(listener => listener());
  },
  subscribe: (listener: Listener) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
