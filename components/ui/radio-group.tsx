'use client';

import type * as React from 'react';
import { Radio, RadioGroup as RadioGroupPrimitive, RadioIndicator } from '@ui-sdk/react/radio';
import { cn } from 'cn';

function RadioGroup({ className, ...props }: React.ComponentProps<typeof RadioGroupPrimitive>) {
  return <RadioGroupPrimitive className={cn('grid gap-2', className)} {...props} />;
}

function RadioGroupItem({ className, ...props }: Omit<React.ComponentProps<typeof Radio>, 'children'>) {
  return (
    <Radio className={cn('relative grid size-[1.15rem] flex-none place-content-center rounded-full border border-input bg-field after:absolute after:-inset-2.5 disabled:opacity-55 data-checked:border-seal', className)} {...props}>
      <RadioIndicator className="block size-[0.6rem] rounded-full bg-seal" />
    </Radio>
  );
}

export { RadioGroup, RadioGroupItem };
