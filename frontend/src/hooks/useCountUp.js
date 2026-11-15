import { useEffect, useState } from 'react';

export function useCountUp(target, duration = 680, decimals = 0) {
  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const [value, setValue] = useState(prefersReduced ? target : 0);
  const [done, setDone] = useState(prefersReduced);

  useEffect(() => {
    if (prefersReduced) {
      setValue(target);
      setDone(true);
      return undefined;
    }

    let rafId = 0;
    const start = performance.now();

    const tick = (now) => {
      const elapsed = now - start;
      const progress = Math.min(elapsed / duration, 1);
      // Cubic ease-out matching corporate precision
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = target * eased;
      setValue(Number(current.toFixed(decimals)));

      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setValue(target);
        setDone(true);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target, duration, decimals, prefersReduced]);

  return { value, done };
}
