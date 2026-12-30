import type { CodegenTypes, TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

// Codegen turns this file into the Kotlin base class of LunarWatchModule.
// Use it only through Watch, which adds the precise types.

type State = {
  supported: boolean;
  phase: string;
  paired: boolean;
  battery?: CodegenTypes.Int32 | null;
  firmware?: string | null;
  canBeFound: boolean;
  hasRecordsAndSettings: boolean;
  schedules: string[];
  syncing?: string | null;
  ringing: boolean;
  error?: string | null;
};

type Faces = {
  current: CodegenTypes.Int32;
  ids?: CodegenTypes.Int32[] | null;
};

type CopyResult = {
  received: CodegenTypes.Int32;
  added: CodegenTypes.Int32;
};

type Readings = {
  latest: CodegenTypes.Int32;
  latestMinute: CodegenTypes.Int32;
  min: CodegenTypes.Int32;
  max: CodegenTypes.Int32;
  average: CodegenTypes.Int32;
  count: CodegenTypes.Int32;
};

type Sleep = {
  startMinute: CodegenTypes.Int32;
  endMinute: CodegenTypes.Int32;
  deep: CodegenTypes.Int32;
  light: CodegenTypes.Int32;
  rem: CodegenTypes.Int32;
  awake: CodegenTypes.Int32;
};

type Day = {
  date: string;
  steps?: CodegenTypes.Int32 | null;
  distanceMeters?: CodegenTypes.Int32 | null;
  kilocalories?: CodegenTypes.Int32 | null;
  heartRate?: Readings | null;
  bloodOxygen?: Readings | null;
  hrv?: Readings | null;
  stress?: Readings | null;
  sleep?: Sleep | null;
};

type Point = {
  minute: CodegenTypes.Int32;
  value: CodegenTypes.Int32;
};

type SleepStage = {
  kind: string;
  startMinute: CodegenTypes.Int32;
  endMinute: CodegenTypes.Int32;
};

type Timeline = {
  steps?: CodegenTypes.Int32[] | null;
  heartRate: Point[];
  bloodOxygen: Point[];
  hrv: Point[];
  stress: Point[];
  sleep: SleepStage[];
};

type Schedule = {
  enabled: boolean;
  startMinute: CodegenTypes.Int32;
  endMinute: CodegenTypes.Int32;
  interval?: CodegenTypes.Int32 | null;
  days?: CodegenTypes.Int32[] | null;
};

type Alarm = {
  id?: CodegenTypes.Int32 | null;
  enabled: boolean;
  minute: CodegenTypes.Int32;
  days: CodegenTypes.Int32[];
  label: string;
};

type Profile = {
  gender: string;
  age: CodegenTypes.Int32;
  heightCm: CodegenTypes.Int32;
  weightKg: CodegenTypes.Int32;
};

export interface Spec extends TurboModule {
  getState(): Promise<State>;
  pair(): Promise<void>;
  logIn(): Promise<void>;
  forget(): Promise<void>;
  refresh(): Promise<void>;
  findWatch(): Promise<void>;
  getFaces(): Promise<Faces>;
  setFace(id: CodegenTypes.Int32): Promise<Faces>;
  stopRinging(): Promise<void>;
  copyMeasurements(deleteFromWatch: boolean): Promise<CopyResult>;
  getDay(daysAgo: CodegenTypes.Int32): Promise<Day>;
  getTimeline(daysAgo: CodegenTypes.Int32): Promise<Timeline>;
  getStepGoal(): Promise<CodegenTypes.Int32>;
  setStepGoal(steps: CodegenTypes.Int32): Promise<void>;
  getHour12(): Promise<boolean>;
  setHour12(on: boolean): Promise<void>;
  getProfile(): Promise<Profile>;
  setProfile(profile: Profile): Promise<void>;
  getSchedule(setting: string): Promise<Schedule>;
  setSchedule(setting: string, schedule: Schedule): Promise<void>;
  getAlarms(): Promise<Alarm[]>;
  saveAlarm(alarm: Alarm): Promise<void>;
  deleteAlarm(id: CodegenTypes.Int32): Promise<void>;

  readonly onState: CodegenTypes.EventEmitter<State>;
}

export default TurboModuleRegistry.getEnforcing<Spec>('LunarWatch');
