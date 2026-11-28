import type { ButtonHTMLAttributes } from 'react'
import { cn } from '@/lib/utils'

export const primaryActionClass = 'inline-flex min-h-12 max-w-full items-center justify-center rounded-lg bg-indigo-700 px-5 py-3 text-center font-semibold text-white hover:bg-indigo-800 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-700'

const variants = {
  primary: 'bg-slate-900 text-white hover:bg-slate-800',
  secondary: 'border border-slate-300 bg-white text-slate-900 hover:bg-slate-50',
  ghost: 'text-slate-700 underline-offset-2 hover:underline',
} as const

export function Button({
  className,
  variant = 'primary',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof variants }) {
  return (
    <button
      type="button"
      className={cn(
        'inline-flex items-center justify-center rounded-md px-3 py-2 text-sm font-medium disabled:opacity-50',
        variants[variant],
        className,
      )}
      {...props}
    />
  )
}
