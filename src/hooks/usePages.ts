import { useCallback, useEffect, useState } from 'react';
import { BackHandler } from 'react-native';

export type Page = 'log' | 'services' | 'measurements' | 'alarms' | 'settings';

const ABOUT_THE_DEVICE: Page[] = ['services', 'alarms', 'settings'];

/** The pages opened on top of the main screen, the visible one last. */
export function usePages(connected: boolean) {
  const [pages, setPages] = useState<Page[]>([]);
  const nested = pages.length > 0;

  const open = useCallback(
    (page: Page) =>
      setPages(previous =>
        previous.includes(page) ? previous : [...previous, page],
      ),
    [],
  );
  const close = useCallback(
    () => setPages(previous => previous.slice(0, -1)),
    [],
  );

  useEffect(() => {
    if (!connected) {
      setPages(previous =>
        previous.filter(page => !ABOUT_THE_DEVICE.includes(page)),
      );
    }
  }, [connected]);

  useEffect(() => {
    if (!nested) {
      return;
    }
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      close();
      return true;
    });
    return () => back.remove();
  }, [nested, close]);

  return { pages, open, close };
}
