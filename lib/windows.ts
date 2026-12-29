import type { ReactNode } from 'react';
import { createStore } from './store';

/** The windows over the page, the last one on top. */
export interface Open { id: number; body: (close: () => void) => ReactNode; label?: string; onClose?: () => void;
  /** Opens with nothing chosen, when the first thing in it shouldn't be pressed by accident. */
  calm?: boolean }
export const windows = createStore<{ all: Open[] }>({ all: [] });
let made = 0;
export const closeWindow = (id: number) => { const w = windows.get().all.find((x) => x.id === id); if (!w) return; windows.set({ all: windows.get().all.filter((x) => x.id !== id) }); w.onClose?.(); };
export function openWindow(body: Open['body'], more: Pick<Open, 'label' | 'onClose' | 'calm'> = {}) {
  const id = ++made;
  windows.set({ all: [...windows.get().all, { id, body, ...more }] });
  return () => closeWindow(id);
}
export const closeAll = () => { for (const w of windows.get().all) closeWindow(w.id); };
