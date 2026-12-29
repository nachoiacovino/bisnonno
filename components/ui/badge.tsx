import type * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from 'cn';

/** How sure something is, in the same marks as the tree: whole, striped or dotted. */
const badgeVariants = cva('inline-block border border-ink px-2 py-px text-[0.82rem] leading-normal font-normal whitespace-nowrap text-ink', {
  variants: {
    variant: { proven: 'bg-side text-on-side', probable: 'stripes', lead: 'border-dotted', family: 'border-line', none: 'border-dashed border-current text-stamp', context: '' },
  },
  defaultVariants: { variant: 'proven' },
});

function Badge({ className, variant, ...props }: React.ComponentProps<'span'> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge };
