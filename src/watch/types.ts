export type WatchPhase =
  | 'OFFLINE'
  | 'IDLE'
  | 'PAIRING'
  | 'LOGGING_IN'
  | 'READY';

export type HealthType =
  | 'ACTIVITY'
  | 'HEART_RATE'
  | 'SLEEP'
  | 'BLOOD_OXYGEN'
  | 'HRV'
  | 'STRESS';

export type ScheduleSetting =
  | 'HEART_RATE'
  | 'STRESS'
  | 'HRV'
  | 'RAISE_TO_WAKE'
  | 'QUIET_HOURS'
  | 'MOVE_REMINDER'
  | 'WATER_REMINDER';

export type WatchState = {
  /** The device has the watch's data channel. Stays true while reconnecting. */
  supported: boolean;
  phase: WatchPhase;
  /** This app has paired with the watch before. */
  paired: boolean;
  /** Percent. */
  battery?: number | null;
  firmware?: string | null;
  canBeFound: boolean;
  /** This app can copy measurements, and change alarms and settings. */
  hasRecordsAndSettings: boolean;
  /** The settings this watch has. */
  schedules: ScheduleSetting[];
  /** The kind of measurement being copied right now. */
  syncing?: HealthType | null;
  /** The watch is looking for this phone, which rings. */
  ringing: boolean;
  error?: string | null;
};

export type Faces = {
  /** The clock face the watch shows. */
  current: number;
  /** All that can be chosen. Missing if the watch only tells the current one. */
  ids?: number[] | null;
};

export type CopyResult = { received: number; added: number };

// Times are minutes after midnight.

export type Readings = {
  latest: number;
  latestMinute: number;
  min: number;
  max: number;
  average: number;
  count: number;
};

/** The parts are durations in minutes. */
export type Sleep = {
  startMinute: number;
  endMinute: number;
  deep: number;
  light: number;
  rem: number;
  awake: number;
};

export type Day = {
  /** Like "2026-12-29". */
  date: string;
  steps?: number | null;
  distanceMeters?: number | null;
  kilocalories?: number | null;
  heartRate?: Readings | null;
  bloodOxygen?: Readings | null;
  hrv?: Readings | null;
  stress?: Readings | null;
  sleep?: Sleep | null;
};

export type Point = { minute: number; value: number };

export type SleepKind = 'DEEP' | 'LIGHT' | 'REM' | 'AWAKE';

/** Minutes count from the start of the day. Those before midnight are negative. */
export type SleepStage = {
  kind: SleepKind;
  startMinute: number;
  endMinute: number;
};

/** When the measurements behind a [Day] were taken. */
export type Timeline = {
  /** Steps in each of the 24 hours. */
  steps?: number[] | null;
  heartRate: Point[];
  bloodOxygen: Point[];
  hrv: Point[];
  stress: Point[];
  sleep: SleepStage[];
};

export type Schedule = {
  enabled: boolean;
  startMinute: number;
  endMinute: number;
  /** Minutes, for functions that repeat. */
  interval?: number | null;
  /** From 0 for Monday to 6 for Sunday, for functions that have them. */
  days?: number[] | null;
};

export type Alarm = {
  /** Missing until the alarm is saved. */
  id?: number | null;
  enabled: boolean;
  minute: number;
  /** From 0 for Monday to 6 for Sunday. Without any day, the alarm rings once. */
  days: number[];
  label: string;
};

export type Gender = 'FEMALE' | 'MALE' | 'UNSPECIFIED';

export type Profile = {
  gender: Gender;
  age: number;
  heightCm: number;
  weightKg: number;
};
