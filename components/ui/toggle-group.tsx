'use client';

import type * as React from 'react';
import { ToggleGroup as ToggleGroupPrimitive, Toggle as TogglePrimitive } from '@ui-sdk/react/toggle';
import { cn } from 'cn';

function ToggleGroup({ className, ...props }: React.ComponentProps<typeof ToggleGroupPrimitive>) {
  return <ToggleGroupPrimitive className={cn('inline-flex border border-ink', className)} {...props} />;
}

function ToggleGroupItem({ className, ...props }: React.ComponentProps<typeof TogglePrimitive>) {
  return <TogglePrimitive className={cn('min-h-[2.6rem] px-4 aria-pressed:bg-primary aria-pressed:text-primary-foreground', className)} {...props} />;
}

export { ToggleGroup, ToggleGroupItem };
