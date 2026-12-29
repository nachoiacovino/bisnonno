import type * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from 'cn';

const buttonVariants = cva('disabled:cursor-default disabled:opacity-55', {
  variants: {
    variant: {
      default: 'inline-flex shrink-0 items-center justify-center border border-primary bg-primary font-medium text-primary-foreground no-underline transition-colors hover:border-seal hover:bg-seal hover:text-white',
      line: 'inline-flex items-center justify-center border border-ink bg-transparent font-medium text-ink transition-colors hover:border-stamp hover:text-stamp',
      /** Looks like a link, because it takes you somewhere. */
      plain: 'text-left underline underline-offset-[0.2em] hover:text-stamp',
      /** A name in a list: only its colour changes. */
      name: 'text-left hover:text-stamp',
      icon: 'inline-grid place-items-center leading-none hover:text-stamp',
      /** At the top of the page, next to the tabs. */
      nav: 'px-3 py-2 whitespace-nowrap hover:text-stamp phone:px-2 phone:text-[0.92rem]',
      /** A way to go on, with room to say what it is. */
      card: 'border text-left hover:border-ink',
      /** A row, a picture or a mark on a page, which already look like themselves. */
      bare: 'text-left',
    },
    size: { default: '', sm: '', big: '' },
  },
  compoundVariants: [
    { variant: ['default', 'line'], size: 'default', class: 'min-h-[2.6rem] px-4 py-1.5' },
    { variant: ['default', 'line'], size: 'big', class: 'min-h-12 px-6 py-2.5' },
    { variant: 'plain', size: 'default', class: 'py-1' },
    { variant: 'icon', size: 'default', class: 'size-10 text-[1.6rem]' },
    { variant: 'icon', size: 'sm', class: 'size-[2.6rem] text-[1.35rem]' },
  ],
  defaultVariants: { variant: 'default', size: 'default' },
});

function Button({ className, variant, size, type = 'button', ...props }: React.ComponentProps<'button'> & VariantProps<typeof buttonVariants>) {
  return <button data-slot="button" type={type} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}

export { Button, buttonVariants };
