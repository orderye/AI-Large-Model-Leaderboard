import { useCountUp } from '../hooks/useCountUp';

interface AnimatedNumberProps {
  value: number;
  decimals?: number;
  duration?: number;
  className?: string;
  suffix?: string;
  fromZero?: boolean;
}

/** 会缓动跳动的数字，等宽数字对齐，避免宽度抖动 */
export function AnimatedNumber({
  value,
  decimals = 1,
  duration = 520,
  className,
  suffix,
  fromZero = false,
}: AnimatedNumberProps) {
  const current = useCountUp(value, duration, fromZero);
  return (
    <span className={`tabular-nums ${className ?? ''}`}>
      {current.toFixed(decimals)}
      {suffix}
    </span>
  );
}
