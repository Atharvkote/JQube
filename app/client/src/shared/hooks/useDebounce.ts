// JQube — Debounce Hook (TS)

import { useState, useEffect } from 'react';

/**
 * Returns a debounced version of the input value after delayMs milliseconds.
 */
export function useDebounce<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebounced(value);
    }, delayMs);

    return () => {
      clearTimeout(handler);
    };
  }, [value, delayMs]);

  return debounced;
}

export default useDebounce;
