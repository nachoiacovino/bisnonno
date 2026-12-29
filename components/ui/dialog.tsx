'use client';

import type * as React from 'react';
import * as DialogPrimitive from '@ui-sdk/react/dialog';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from 'cn';
import { buttonVariants } from '@/components/ui/button';
import { T } from '@/lib/say';

const Dialog = DialogPrimitive.Dialog;
const DialogClose = DialogPrimitive.DialogClose;

const contentVariants = cva('fixed inset-0 m-auto flex h-fit flex-col overflow-y-auto border-0 bg-popover text-ink shadow-(--rim) outline-none [overflow-wrap:anywhere]', {
  variants: {
    size: {
      default: 'max-h-[calc(100dvh-2rem)] w-[min(31rem,calc(100vw-2rem))]',
      /** A photo or a page, with what it says next to it. On a phone it takes the whole screen. */
      look: 'max-h-[calc(100dvh-2rem)] w-[min(74rem,calc(100vw-2rem))] phone:h-dvh phone:max-h-none phone:w-screen',
    },
  },
  defaultVariants: { size: 'default' },
});

/** Every window has its way out in the corner, and it stays there while the rest moves. It goes last, so the first thing chosen is what the window is about. */
function DialogContent({ className, size, children, ...props }: Omit<React.ComponentProps<typeof DialogPrimitive.DialogContent>, 'children'> & { children?: React.ReactNode } & VariantProps<typeof contentVariants>) {
  return (
    <>
      <DialogPrimitive.DialogBackdrop className={cn('fixed inset-0', size === 'look' ? 'bg-(--veil-deep)' : 'bg-(--veil)')} />
      <DialogPrimitive.DialogContent className={cn(contentVariants({ size }), className)} {...props}>
        <div className={cn('flex-none', size === 'look' ? 'grid grid-cols-[minmax(0,1.5fr)_minmax(18rem,1fr)] phone:grid-cols-[minmax(0,1fr)]' : 'p-6')}>{children}</div>
        <div className="sticky top-0 z-10 order-first h-0 flex-none"><DialogClose aria-label={T('Close', 'Cerrar', 'Закрыть', 'Fechar', 'Schließen')} className={cn(buttonVariants({ variant: 'icon' }), 'absolute top-3 right-3 bg-popover')}>×</DialogClose></div>
      </DialogPrimitive.DialogContent>
    </>
  );
}

function DialogTitle({ className, ...props }: React.ComponentProps<typeof DialogPrimitive.DialogTitle>) {
  return <DialogPrimitive.DialogTitle className={cn('pr-10 text-[1.9rem]', className)} {...props} />;
}

function DialogFooter({ className, ...props }: React.ComponentProps<'div'>) {
  return <div className={cn('mt-5 flex flex-wrap items-center justify-end gap-x-5 gap-y-2', className)} {...props} />;
}

export { Dialog, DialogClose, DialogContent, DialogFooter, DialogTitle };
