import { useSyncExternalStore } from 'react';
import { knownStepGoal } from '../watch/stepGoal';

/** Null as long as the user has not asked the watch for it. */
export const useStepGoal = () =>
  useSyncExternalStore(knownStepGoal.subscribe, knownStepGoal.get);
