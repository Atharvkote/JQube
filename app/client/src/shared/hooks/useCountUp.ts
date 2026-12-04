// JQube — Animated Count-Up Hook (TS)

import { useState, useEffect } from 'react';

/**
 * Animated count-up hook for dashboard metric cards.
 * Eases from 0 to target value over duration ms.
 */
export function useCountUp(
  target: number,
  duration = 1200,
  enabled = true
): number {
  const [value, setValue] = useState(() => (!enabled || typeof target !== 'number' || isNaN(target) ? target : 0));

  useEffect(() => {
    if (!enabled || typeof target !== 'number' || isNaN(target)) {
      return;
    }

    const start = Date.now();

    const animate = () => {
      const elapsed = Date.now() - start;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(Math.round(eased * target));
      if (progress < 1) requestAnimationFrame(animate);
    };

    requestAnimationFrame(animate);
  }, [target, duration, enabled]);

  return value;
}

export default useCountUp;
