import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 rounded-lg text-sm font-medium transition-all duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--omni-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--omni-canvas)] disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        default:
          'bg-omni-accent-solid text-white shadow-[var(--omni-shadow-xs)] hover:bg-omni-accent-solid/90',
        outline:
          'border border-[var(--omni-border-strong)] bg-[var(--omni-surface)] text-[var(--omni-text)] shadow-[var(--omni-shadow-xs)] hover:bg-[var(--omni-surface-2)]',
        ghost:
          'bg-transparent text-[var(--omni-text)] hover:bg-[var(--omni-surface-2)]',
        danger:
          'bg-omni-danger text-white shadow-[var(--omni-shadow-xs)] hover:bg-omni-danger/90 focus-visible:ring-omni-danger',
      },
      size: {
        default: 'h-10 px-4 py-2',
        sm: 'h-9 px-3 rounded-lg',
        icon: 'h-9 w-9',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
)

interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => {
    return (
      <button
        ref={ref}
        data-motion-id="MOTION-000310"
        className={cn(buttonVariants({ variant, size, className }))}
        {...props}
      />
    )
  }
)
Button.displayName = 'Button'

export { Button, buttonVariants, type ButtonProps }
