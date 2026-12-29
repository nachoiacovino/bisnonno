import type * as React from 'react';
import { cn } from 'cn';
import { buttonVariants } from '@/components/ui/button';

/** button: the label of a file box, which is the only part of it that's seen. */
function Label({ className, variant = 'default', ...props }: React.ComponentProps<'label'> & { variant?: 'default' | 'button' }) {
  return <label data-slot="label" className={cn(variant === 'button' ? [buttonVariants({ size: 'big' }), 'cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-stamp'] : 'font-semibold', className)} {...props} />;
}

export { Label };
