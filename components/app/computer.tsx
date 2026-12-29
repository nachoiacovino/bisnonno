'use client';

import { useExternalSync } from '@/hooks/use-external-sync';
import { App } from './app';
import { type Heard, heard, start } from './state';

/** On this computer: the program next door answers, and tells the page as soon as something changes. */
export default function ComputerApp() {
  useExternalSync(() => {
    let lost = false;
    void start({ online: false, at: (path) => path });
    const events = new EventSource('/api/events');
    events.onerror = () => { if (!lost) { lost = true; void heard({ type: 'lost' }); } };
    events.onopen = () => { if (lost) { lost = false; void heard({ type: 'back' }); } };
    events.onmessage = (m) => { void heard(JSON.parse(String(m.data)) as Heard); };
    return () => events.close();
  }, [], 'servidor');
  return <App />;
}
