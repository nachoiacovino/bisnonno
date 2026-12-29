'use client';

import type * as React from 'react';
import * as ComboboxPrimitive from '@ui-sdk/react/combobox';
import { cn } from 'cn';
import { Input } from '@/components/ui/input';

const Combobox = ComboboxPrimitive.Combobox;

function ComboboxInput(props: React.ComponentProps<typeof ComboboxPrimitive.ComboboxInput>) {
  return <ComboboxPrimitive.ComboboxInput render={<Input />} {...props} />;
}

/** As wide as the box it comes from, and never taller than the room there is, also over the keyboard of a phone. */
function ComboboxContent({ className, ...props }: React.ComponentProps<typeof ComboboxPrimitive.ComboboxContent>) {
  return <ComboboxPrimitive.ComboboxContent sideOffset={4} align="start" className={cn('max-h-[min(17rem,var(--available-height))] w-(--anchor-width) overflow-y-auto overscroll-contain border border-input bg-field p-1 text-ink', className)} {...props} />;
}

function ComboboxList(props: React.ComponentProps<typeof ComboboxPrimitive.ComboboxList>) {
  return <ComboboxPrimitive.ComboboxList {...props} />;
}

function ComboboxItem({ className, ...props }: React.ComponentProps<typeof ComboboxPrimitive.ComboboxItem>) {
  return <ComboboxPrimitive.ComboboxItem className={cn('cursor-pointer px-2 py-1.5 data-highlighted:bg-ground', className)} {...props} />;
}

function ComboboxEmpty({ className, ...props }: React.ComponentProps<typeof ComboboxPrimitive.ComboboxEmpty>) {
  return <ComboboxPrimitive.ComboboxEmpty className={cn('px-2 py-1.5 text-[0.9rem] text-soft empty:hidden', className)} {...props} />;
}

export { Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList };
