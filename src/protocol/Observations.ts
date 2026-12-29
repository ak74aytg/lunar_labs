import NativeLunarObservations from './NativeLunarObservations';

export type Observation = {
  id: number;
  atMs: number;
  kind:
    | 'CONNECTED'
    | 'DISCONNECTED'
    | 'SERVICES'
    | 'READ'
    | 'NOTIFICATION'
    | 'WRITE'
    | 'SUBSCRIBED'
    | 'UNSUBSCRIBED'
    | 'NOTE';
  device?: string | null;
  characteristicId?: string | null;
  hex?: string | null;
  text?: string | null;
};

/** Access to the raw traffic recorded on this phone. */
export const Observations = {
  status: () => NativeLunarObservations.getStatus(),
  setRecording: (enabled: boolean) =>
    NativeLunarObservations.setRecording(enabled),
  addNote: (text: string) => NativeLunarObservations.addNote(text),
  latest: (limit: number) =>
    NativeLunarObservations.getLatest(limit) as Promise<Observation[]>,
  clear: () => NativeLunarObservations.clear(),
  share: () => NativeLunarObservations.share(),
};
