import * as React from 'react'
import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string
  error?: string
}

const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, label, error, children, id, ...props }, ref) => {
    const generatedId = React.useId()
    const selectId = id || label?.toLowerCase().replace(/\s+/g, '-') || generatedId
    const errorId = error ? `${selectId}-error` : undefined

    return (
      <div className="w-full">
        {label && (
          <label
            htmlFor={selectId}
            className="mb-1.5 block text-sm font-medium text-text-primary"
          >
            {label}
          </label>
        )}
        <select
          ref={ref}
          id={selectId}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={errorId}
          className={cn(
            'omni-focus-sweep w-full rounded-lg border border-[var(--omni-border)] bg-[var(--omni-surface-2)] px-3 py-2 text-sm text-[var(--omni-text)] outline-none transition-all duration-150',
            'hover:border-[var(--omni-border-strong)]',
            'focus:bg-[var(--omni-surface)] focus:border-[var(--omni-accent)] focus:ring-2 focus:ring-primary-light',
            'disabled:cursor-not-allowed disabled:opacity-50',
            error && 'border-omni-danger focus:border-omni-danger focus:ring-omni-danger/25',
            className
          )}
          {...props}
        >
          {children}
        </select>
        {error && (
          <p id={errorId} className="mt-1 text-sm text-omni-danger">
            {error}
          </p>
        )}
      </div>
    )
  }
)
Select.displayName = 'Select'

interface SelectItemProps extends React.OptionHTMLAttributes<HTMLOptionElement> {
  value: string
}

const SelectItem = React.forwardRef<HTMLOptionElement, SelectItemProps>(
  ({ className, children, ...props }, ref) => (
    <option ref={ref} className={cn('px-2 py-1', className)} {...props}>
      {children}
    </option>
  )
)
SelectItem.displayName = 'SelectItem'

export { Select, SelectItem, type SelectProps, type SelectItemProps }
