import * as React from 'react'
import { Dialog as HeadlessDialog, Transition } from '@headlessui/react'
import { Fragment } from 'react'
import { XMarkIcon } from '@heroicons/react/24/outline'

export function Dialog({
  isOpen,
  onClose,
  title,
  description,
  children,
  className = ''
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
          enter="ease-out duration-300"
          enterFrom="opacity-0"
          enterTo="opacity-100"
          leave="ease-in duration-200"
          leaveFrom="opacity-100"
          leaveTo="opacity-0"
        >
          <div className="fixed inset-0 bg-slate-950/30" />
        </Transition.Child>

        <div className="fixed inset-0 overflow-y-auto">
          <div className="flex min-h-full items-center justify-center p-4 text-center">
            <Transition.Child
              as={Fragment}
              enter="ease-out duration-300"
              enterFrom="opacity-0 scale-95"
              enterTo="opacity-100 scale-100"
              leave="ease-in duration-200"
              leaveFrom="opacity-100 scale-100"
              leaveTo="opacity-0 scale-95"
            >
              <HeadlessDialog.Panel className={`w-full max-w-md transform overflow-hidden rounded-2xl bg-sidebar p-6 text-left align-middle shadow-xl transition-all border border-border ${className}`}>
                <div className="flex items-center justify-between">
                  {title && (
                    <HeadlessDialog.Title as="h3" className="text-lg font-semibold leading-6">
                      {title}
                    </HeadlessDialog.Title>
                  )}
                  <button
                    onClick={onClose}
                    className="rounded-full p-1 hover:bg-background transition-colors"
                  >
                    <XMarkIcon className="h-5 w-5" />
                  </button>
                </div>
                {description && (
                  <HeadlessDialog.Description className="mt-2 text-sm text-text-secondary">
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
