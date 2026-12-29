import type { EventSubscription } from 'react-native';
import NativeLunarWatch from './NativeLunarWatch';
import type {
  Alarm,
  CopyResult,
  Day,
  Profile,
  Schedule,
  ScheduleSetting,
  WatchState,
} from './types';

/** The only doorway from the UI to the watch's functions. Contains no React code. */
export const Watch = {
  state: () => NativeLunarWatch.getState() as Promise<WatchState>,
  /** Ask the user before calling this. */
  pair: () => NativeLunarWatch.pair(),
  logIn: () => NativeLunarWatch.logIn(),
  /** Removes the pairing from this phone only. */
  forget: () => NativeLunarWatch.forget(),
  /** Reads the battery level and sets the watch's clock. */
  refresh: () => NativeLunarWatch.refresh(),
  findWatch: () => NativeLunarWatch.findWatch(),
  stopRinging: () => NativeLunarWatch.stopRinging(),

  /** Ask the user before calling this with [deleteFromWatch]. */
  copyMeasurements: (deleteFromWatch: boolean): Promise<CopyResult> =>
    NativeLunarWatch.copyMeasurements(deleteFromWatch),
  /** Measurements stored on this phone. Works without a connection. */
  day: (daysAgo: number): Promise<Day> => NativeLunarWatch.getDay(daysAgo),

  stepGoal: () => NativeLunarWatch.getStepGoal(),
  setStepGoal: (steps: number) => NativeLunarWatch.setStepGoal(steps),
  hour12: () => NativeLunarWatch.getHour12(),
  setHour12: (on: boolean) => NativeLunarWatch.setHour12(on),
  profile: () => NativeLunarWatch.getProfile() as Promise<Profile>,
  setProfile: (profile: Profile) => NativeLunarWatch.setProfile(profile),
  schedule: (setting: ScheduleSetting): Promise<Schedule> =>
    NativeLunarWatch.getSchedule(setting),
  setSchedule: (setting: ScheduleSetting, schedule: Schedule) =>
    NativeLunarWatch.setSchedule(setting, schedule),
  alarms: (): Promise<Alarm[]> => NativeLunarWatch.getAlarms(),
  /** Adds an alarm without an id, or changes the one with the same id. */
  saveAlarm: (alarm: Alarm) => NativeLunarWatch.saveAlarm(alarm),
  deleteAlarm: (id: number) => NativeLunarWatch.deleteAlarm(id),

  onState: (listener: (state: WatchState) => void): EventSubscription =>
    NativeLunarWatch.onState(state => listener(state as WatchState)),
};
