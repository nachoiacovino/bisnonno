import type * as React from 'react';
import { cn } from 'cn';

const box = 'w-full min-w-0 border border-input bg-field px-3 py-2 text-base text-ink disabled:opacity-55';

function Input({ className, ...props }: React.ComponentProps<'input'>) {
  return <input data-slot="input" className={cn(box, className)} {...props} />;
}
function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return <textarea data-slot="textarea" className={cn(box, 'block', className)} {...props} />;
}
/** The phone's own list, with a box like the others. options: what can be chosen, and how each one is called. */
function NativeSelect({ className, options = {}, children, ...props }: React.ComponentProps<'select'> & { options?: Record<string, string> }) {
  return (
    <span className={cn('relative block w-full min-w-0', className)}>
      <select data-slot="native-select" className={cn(box, 'appearance-none pr-9')} {...props}>{Object.entries(options).map(([k, v]) => <option key={k} value={k}>{v}</option>)}{children}</select>
      <svg viewBox="0 0 12 12" aria-hidden="true" className="pointer-events-none absolute top-1/2 right-3 size-3 -translate-y-1/2 fill-none stroke-current stroke-[1.6]"><path d="m2 4 4 4 4-4" /></svg>
    </span>
  );
}

export { Input, NativeSelect, Textarea };
