import { useCallback, useEffect, useState } from 'react';
import { BleClient, errorMessage } from '../ble/BleClient';
import type { ConnectionPhase, GattService } from '../ble/types';

export type ValueEntry = {
  hex: string;
  source: 'read' | 'notification';
  atMs: number;
};

const KEPT_VALUES = 20;

/** Services of the connected device, plus recent raw values, newest first. */
export function useGatt(phase: ConnectionPhase) {
  const [services, setServices] = useState<GattService[]>([]);
  const [values, setValues] = useState<Record<string, ValueEntry[]>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [servicesError, setServicesError] = useState<string | null>(null);

  const addValue = useCallback((id: string, entry: ValueEntry) => {
    setValues(previous => ({
      ...previous,
      [id]: [entry, ...(previous[id] ?? [])].slice(0, KEPT_VALUES),
    }));
  }, []);

  useEffect(() => {
    if (phase !== 'READY') {
      return;
    }
    let cancelled = false;
    BleClient.services().then(
      found => {
        if (!cancelled) {
          setServices(found);
          setServicesError(null);
        }
      },
      e => {
        if (!cancelled) {
          setServicesError(errorMessage(e));
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [phase]);

  useEffect(() => {
    const subscriptions = [
      BleClient.onNotification(({ characteristicId, hex, receivedAtMs }) =>
        addValue(characteristicId, {
          hex,
          source: 'notification',
          atMs: receivedAtMs,
        }),
      ),
      BleClient.onSubscriptionChange(
        ({ characteristicId, subscribed, error }) => {
          setServices(previous =>
            previous.map(service => ({
              ...service,
              characteristics: service.characteristics.map(c =>
                c.id === characteristicId ? { ...c, subscribed } : c,
              ),
            })),
          );
          if (error) {
            setErrors(previous => ({
              ...previous,
              [characteristicId]: error.message,
            }));
          }
        },
      ),
    ];
    return () => subscriptions.forEach(s => s.remove());
  }, [addValue]);

  const run = useCallback(async (id: string, action: () => Promise<void>) => {
    setBusy(previous => ({ ...previous, [id]: true }));
    setErrors(({ [id]: _, ...rest }) => rest);
    try {
      await action();
    } catch (e) {
      setErrors(previous => ({ ...previous, [id]: errorMessage(e) }));
    } finally {
      setBusy(previous => ({ ...previous, [id]: false }));
    }
  }, []);

  const read = useCallback(
    (id: string) =>
      run(id, async () => {
        const hex = await BleClient.read(id);
        addValue(id, { hex, source: 'read', atMs: Date.now() });
      }),
    [run, addValue],
  );
  const subscribe = useCallback(
    (id: string) => run(id, () => BleClient.subscribe(id)),
    [run],
  );
  const unsubscribe = useCallback(
    (id: string) => run(id, () => BleClient.unsubscribe(id)),
    [run],
  );

  return {
    services,
    servicesError,
    values,
    errors,
    busy,
    read,
    subscribe,
    unsubscribe,
  };
}
