export interface ToastPayload {
  id: number;
  message: string;
}

type Listener = (toast: ToastPayload) => void;

const listeners = new Set<Listener>();
let seq = 0;

/** 触发一条轻提示（复制成功、导出完成等），无需层层传参 */
export function showToast(message: string) {
  seq += 1;
  const payload: ToastPayload = { id: seq, message };
  listeners.forEach((listener) => listener(payload));
}

export function subscribeToast(listener: Listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
