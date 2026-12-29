'use client';

import type * as React from 'react';
import { CheckboxIndicator, Checkbox as CheckboxPrimitive } from '@ui-sdk/react/checkbox';
import { cn } from 'cn';

/** after: a finger gets more room than the square it sees. */
function Checkbox({ className, ...props }: Omit<React.ComponentProps<typeof CheckboxPrimitive>, 'children'>) {
  return (
    <CheckboxPrimitive className={cn('relative grid size-[1.15rem] flex-none place-content-center border border-input bg-field text-white after:absolute after:-inset-2.5 disabled:opacity-55 data-checked:border-seal data-checked:bg-seal', className)} {...props}>
      <CheckboxIndicator><svg viewBox="0 0 16 16" aria-hidden="true" className="size-3.5 fill-none stroke-current stroke-[2.2]"><path d="m3 8.5 3.4 3.4L13 4.6" /></svg></CheckboxIndicator>
    </CheckboxPrimitive>
  );
}

export { Checkbox };
