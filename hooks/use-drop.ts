import { useEffectEvent, useState } from 'react';
import { useExternalSync } from '@/hooks/use-external-sync';

/** Files dropped anywhere on the page. Says whether something is being held over it. */
export function useDrop(take: (files: FileList) => void) {
  const [over, setOver] = useState(false), dropped = useEffectEvent(take);
  useExternalSync(() => {
    const hold = (e: DragEvent) => { e.preventDefault(); setOver(true); }, leave = (e: DragEvent) => { if (!e.relatedTarget) setOver(false); };
    const drop = (e: DragEvent) => { e.preventDefault(); setOver(false); if (e.dataTransfer?.files.length) dropped(e.dataTransfer.files); };
    addEventListener('dragover', hold); addEventListener('dragleave', leave); addEventListener('drop', drop);
    return () => { removeEventListener('dragover', hold); removeEventListener('dragleave', leave); removeEventListener('drop', drop); };
  }, [], 'dom');
  return over;
}
