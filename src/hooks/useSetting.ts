import { useCallback, useEffect, useState } from 'react';
import { useAction } from './useAction';

/** Something the watch stores, and the form [F] to edit it. */
export type Setting<T, F> = {
  title: string;
  help?: string;
  read: () => Promise<T>;
  write: (value: T) => Promise<void>;
  toForm: (value: T) => F;
  /** The form in a few words. */
  summary: (form: F) => string;
  /** Returns null as long as a field is not valid. */
  parse: (form: F) => T | null;
  /** What the form starts with if the watch does not report the setting. */
  blank: F;
};

/** Reads the setting once, and writes it only when the user saves. */
export function useSetting<T, F>(setting: Setting<T, F>) {
  const { busy, error, run } = useAction();
  const [form, setForm] = useState<F | null>(null);
  const [unknown, setUnknown] = useState(false);
  const [savedForm, setSavedForm] = useState<F | null>(null);
  const [watchForm, setWatchForm] = useState<F | null>(null);

  const read = useCallback(async () => {
    const done = await run(async () => {
      const found = setting.toForm(await setting.read());
      setForm(found);
      setWatchForm(found);
    });
    setUnknown(!done);
    if (!done) {
      setForm(previous => previous ?? setting.blank);
    }
  }, [run, setting]);

  useEffect(() => {
    read();
  }, [read]);

  const change = (fields: Partial<F>) =>
    setForm(previous => previous && { ...previous, ...fields });

  const value = form && setting.parse(form);
  const save = async () => {
    if (value === null) {
      return;
    }
    setSavedForm(null);
    if (await run(() => setting.write(value))) {
      setUnknown(false);
      // Shows how the input was understood, for example "630" as "06:30". Newer input stays.
      const understood = setting.toForm(value);
      setForm(latest => (latest === form ? understood : latest));
      setSavedForm(understood);
      setWatchForm(understood);
    }
  };

  return {
    form,
    valid: value !== null,
    /** The form does not show what is set on the watch. */
    unknown,
    /** The user has changed something that is not saved yet. */
    changed: form !== null && watchForm !== null && form !== watchForm,
    busy,
    error,
    /** The form shows what was saved last. */
    saved: form !== null && form === savedForm,
    read,
    change,
    save,
  };
}
