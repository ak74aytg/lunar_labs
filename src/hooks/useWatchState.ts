import type { WatchState } from '../watch/types';
import { Watch } from '../watch/Watch';
import { useNativeState } from './useNativeState';

const NO_WATCH: WatchState = {
  supported: false,
  phase: 'OFFLINE',
  paired: false,
  canBeFound: false,
  hasRecordsAndSettings: false,
  schedules: [],
  ringing: false,
};

export const useWatchState = (): WatchState =>
  useNativeState(NO_WATCH, Watch.state, Watch.onState);
