import { useEffect, useRef, useState } from 'react';

/**
 * 数值滚动动画：从 0 缓动到目标值，供分数、指标等数字使用。
 * - 系统开启「减少动态效果」时直接落到终值，不做动画
 * - 目标值变化（切维度 / 设基准线）时从当前值继续，不闪回 0
 */
export function useCountUp(target: number, duration = 520, fromZero = false) {
  const [value, setValue] = useState(fromZero ? 0 : target);
  const fromRef = useRef(fromZero ? 0 : target);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced || duration <= 0) {
      fromRef.current = target;
      setValue(target);
      return;
    }

    const from = fromRef.current;
    if (Math.abs(from - target) < 0.05) {
      setValue(target);
      return;
    }

    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = from + (target - from) * eased;
      setValue(next);
      if (t < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        fromRef.current = target;
      }
    };
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [target, duration]);

  return value;
}
