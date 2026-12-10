import { useEffect, useRef } from 'react';

/**
 * 弹窗通用无障碍行为：
 * - Esc 关闭（与点击遮罩关闭等价）
 * - 打开时锁定页面滚动，关闭后恢复原滚动位置
 * - 打开时把焦点移入弹窗面板，关闭时归还给触发元素
 */
export function useDialogA11y(isOpen: boolean, onClose: () => void) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;

    const previousOverflow = document.body.style.overflow;
    const previousActive = document.activeElement as HTMLElement | null;
    document.body.style.overflow = 'hidden';
    panelRef.current?.focus({ preventScroll: true });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        closeRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      previousActive?.focus?.({ preventScroll: true });
    };
  }, [isOpen]);

  return panelRef;
}
