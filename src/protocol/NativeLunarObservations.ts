import type { CodegenTypes, TurboModule } from 'react-native';
import { TurboModuleRegistry } from 'react-native';

// Codegen turns this file into the base class of LunarObservationsModule.
// Use it only through Observations.

type Status = {
  recording: boolean;
  count: CodegenTypes.Double;
};

type Observation = {
  id: CodegenTypes.Double;
  atMs: CodegenTypes.Double;
  kind: string;
  device?: string | null;
  characteristicId?: string | null;
  hex?: string | null;
  text?: string | null;
};

export interface Spec extends TurboModule {
  getStatus(): Promise<Status>;
  setRecording(enabled: boolean): Promise<void>;
  addNote(text: string): Promise<void>;
  getLatest(limit: number): Promise<Observation[]>;
  clear(): Promise<void>;
  share(): Promise<void>;
}

export default TurboModuleRegistry.getEnforcing<Spec>('LunarObservations');
