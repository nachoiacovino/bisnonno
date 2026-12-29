'use client';

import type * as React from 'react';
import * as TabsPrimitive from '@ui-sdk/react/tabs';
import { cn } from 'cn';

function Tabs({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.Tabs>) {
  return <TabsPrimitive.Tabs className={cn('min-w-0', className)} {...props} />;
}

/** When they don't all fit it scrolls to the side, and the chosen one comes into view. */
function TabsList({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.TabsList>) {
  return <TabsPrimitive.TabsList className={cn('flex', className)} {...props} />;
}

function TabsTrigger({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.TabsTab>) {
  return <TabsPrimitive.TabsTab className={cn('px-3 whitespace-nowrap hover:text-stamp', className)} {...props} />;
}

function TabsContent({ className, ...props }: React.ComponentProps<typeof TabsPrimitive.TabsPanel>) {
  return <TabsPrimitive.TabsPanel className={cn('min-w-0 outline-none', className)} {...props} />;
}

export { Tabs, TabsContent, TabsList, TabsTrigger };
