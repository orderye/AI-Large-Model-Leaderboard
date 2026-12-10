import { Check } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { subscribeToast, type ToastPayload } from '../utils/toast';

/** 底部居中的轻提示宿主，同一时刻只显示最新一条 */
export function ToastHost() {
  const [toast, setToast] = useState<ToastPayload | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(
    () =>
      subscribeToast((next) => {
        setToast(next);
        if (timerRef.current) window.clearTimeout(timerRef.current);
        timerRef.current = window.setTimeout(() => setToast(null), 1900);
      }),
    []
  );

  useEffect(
    () => () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    },
    []
  );

  if (!toast) return null;

  return (
    <div
      key={toast.id}
      role="status"
      aria-live="polite"
      className="animate-toast-in pointer-events-none fixed bottom-24 left-1/2 z-[60] flex -translate-x-1/2 items-center gap-2 rounded-full border border-line-1 bg-ink-1/92 px-4 py-2 text-xs font-semibold text-surface-1 shadow-2xl backdrop-blur-md"
    >
      <Check className="h-3.5 w-3.5" />
      <span>{toast.message}</span>
    </div>
  );
}
