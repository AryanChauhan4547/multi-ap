import * as React from 'react'
import { Fragment } from 'react'
import { Dialog as HeadlessDialog, Transition } from '@headlessui/react'
import { XMarkIcon } from '@heroicons/react/24/outline'

export function Dialog({
  isOpen,
  onClose,
  title,
  description,
  children,
  className = '',
}: {
  isOpen: boolean
  onClose: () => void
  title?: string
  description?: string
  children: React.ReactNode
  className?: string
}) {
  return (
    <Transition appear show={isOpen} as={Fragment}>
      <HeadlessDialog as="div" className="relative z-50" onClose={onClose}>
        <Transition.Child
          as={Fragment}
          enter="ease-[cubic-bezier(0.16,1,0.3,1)] duration-240"
          enterFrom="opacity-0 backdrop-blur-0"
          enterTo="opacity-100 backdrop-blur-md"
          leave="ease-[cubic-bezier(0.2,0,0,1)] duration-180"
          leaveFrom="opacity-100 backdrop-blur-md"
          leaveTo="opacity-0 backdrop-blur-0"
        >
          <div data-motion-id="MOTION-0116" className="fixed inset-0 bg-black/50 backdrop-blur-md" />
        </Transition.Child>

        <div className="fixed inset-0 overflow-y-auto" style={{ perspective: '1100px' }}>
          <div className="flex min-h-full items-center justify-center p-4 text-center">
            <Transition.Child
              as={Fragment}
              enter="ease-[cubic-bezier(0.16,1,0.3,1)] duration-260"
              enterFrom="opacity-0 translate-y-3 scale-[0.94] [transform:rotateX(5deg)]"
              enterTo="opacity-100 translate-y-0 scale-100 [transform:rotateX(0deg)]"
              leave="ease-[cubic-bezier(0.2,0,0,1)] duration-180"
              leaveFrom="opacity-100 translate-y-0 scale-100"
              leaveTo="opacity-0 translate-y-2 scale-[0.95]"
            >
              <HeadlessDialog.Panel
                data-motion-id="MOTION-0115"
                className={`w-full ${/\bmax-w-/.test(className) ? '' : 'max-w-md'} transform overflow-hidden rounded-2xl border border-[var(--omni-border-strong)] bg-[var(--omni-surface)] p-6 text-left align-middle text-[var(--omni-text)] shadow-[var(--omni-shadow-lg)] transition-all ${className}`}
              >
                <div className="flex items-center justify-between gap-4">
                  {title && (
                    <HeadlessDialog.Title as="h3" className="text-lg font-semibold leading-6 text-[var(--omni-text)]">
                      {title}
                    </HeadlessDialog.Title>
                  )}
                  <button
                    type="button"
                    aria-label="Close"
                    onClick={onClose}
                    className="ml-auto rounded-lg p-1.5 text-[var(--omni-text-muted)] transition-colors hover:bg-[var(--omni-surface-2)] hover:text-[var(--omni-text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--omni-ring)]"
                  >
                    <XMarkIcon className="h-5 w-5" />
                  </button>
                </div>
                {description && (
                  <HeadlessDialog.Description className="mt-2 text-sm text-[var(--omni-text-muted)]">
                    {description}
                  </HeadlessDialog.Description>
                )}
                <div className="mt-4">{children}</div>
              </HeadlessDialog.Panel>
            </Transition.Child>
          </div>
        </div>
      </HeadlessDialog>
    </Transition>
  )
}
