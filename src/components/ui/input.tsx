import * as React from 'react'
import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          'omni-focus-sweep flex h-10 w-full rounded-lg border border-[var(--omni-border)] bg-[var(--omni-surface-2)] px-3 py-2 text-sm text-[var(--omni-text)] ring-offset-[var(--omni-canvas)] transition-all duration-150 file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-[var(--omni-text-subtle)] hover:border-[var(--omni-border-strong)] focus-visible:bg-[var(--omni-surface)] focus-visible:border-[var(--omni-accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--omni-ring)] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50',
          className
        )}
        ref={ref}
        {...props}
      />
    )
  }
)
Input.displayName = 'Input'

export { Input }
