import { useExternalSync } from '@/hooks/use-external-sync';
import { pressed, setup } from '@/lib/browser';

/**
 * Counts the buttons that have a name, wherever they are: also in a window over the page. The names are in lib/counting.js.
 * data-press: the button, or what is around it. data-in: a part of the page with its own name, like Settings.
 * data-guide: the instructions for one agent. data-setup: something in them to copy.
 */
export function useCounting() {
  useExternalSync(() => {
    const click = (e: MouseEvent) => {
      const b = (e.target as Element).closest?.<HTMLElement>('button, a, label'), of = (name: string) => b?.closest<HTMLElement>(`[data-${name}]`)?.dataset[name];
      if (!b) return;
      const press = of('press'), guide = of('guide'), copied = of('setup');
      if (press) pressed(press, of('in'));
      if (copied) setup(copied); else if (guide) setup(b.tagName === 'A' ? 'went there' : 'copied command', guide);
    };
    // Before the button does anything, or a window that closes takes its name away.
    document.addEventListener('click', click, true);
    return () => { document.removeEventListener('click', click, true); };
  }, [], 'dom');
}
