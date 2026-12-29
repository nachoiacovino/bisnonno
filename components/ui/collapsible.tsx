'use client';

import type * as React from 'react';
import { CollapsiblePanel as CollapsiblePanelPrimitive, Collapsible as CollapsiblePrimitive, CollapsibleTrigger as CollapsibleTriggerPrimitive } from '@ui-sdk/react/collapsible';
import { cn } from 'cn';

function Collapsible(props: React.ComponentProps<typeof CollapsiblePrimitive>) {
  return <CollapsiblePrimitive {...props} />;
}

function CollapsibleTrigger({ className, children, ...props }: Omit<React.ComponentProps<typeof CollapsibleTriggerPrimitive>, 'children'> & { children?: React.ReactNode }) {
  return (
    <CollapsibleTriggerPrimitive className={cn('group/trigger flex w-full items-baseline gap-2 text-left hover:text-stamp', className)} {...props}>
      <svg viewBox="0 0 10 10" aria-hidden="true" className="size-[0.62em] flex-none fill-current transition-transform group-aria-expanded/trigger:rotate-90"><path d="M1 0v10l9-5z" /></svg>
      <span className="min-w-0">{children}</span>
    </CollapsibleTriggerPrimitive>
  );
}

/** What's closed is still there for the browser's own search, which opens it. */
function CollapsibleContent(props: React.ComponentProps<typeof CollapsiblePanelPrimitive>) {
  return <CollapsiblePanelPrimitive hiddenUntilFound {...props} />;
}

export { Collapsible, CollapsibleContent, CollapsibleTrigger };
