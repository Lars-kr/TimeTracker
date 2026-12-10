import { forwardRef, type ComponentPropsWithoutRef } from 'react'
import { Check } from 'lucide-react'

/** Adapted from pck-access-hub: native checkbox behavior with a custom check icon. */
export const Checkbox = forwardRef<
  HTMLInputElement,
  Omit<ComponentPropsWithoutRef<'input'>, 'type'>
>(({ className = '', ...props }, ref) => (
  <span className={`checkbox-control ${className}`}>
    <input {...props} ref={ref} type="checkbox" />
    <Check size={13} strokeWidth={3} aria-hidden="true" />
  </span>
))
Checkbox.displayName = 'Checkbox'
