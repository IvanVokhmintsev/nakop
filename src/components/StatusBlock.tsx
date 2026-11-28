import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export function LoadingBlock({
  children = 'Загрузка…',
  className,
}: {
  children?: ReactNode
  className?: string
}) {
  return (
    <p role="status" className={cn('text-slate-600', className)}>
      {children}
    </p>
  )
}

export function ErrorBlock({
  children,
  className,
  onRetry,
}: {
  children: ReactNode
  className?: string
  onRetry?: () => void
}) {
  return (
    <div role="alert" className={cn('rounded-md border border-red-200 bg-red-50 px-3 py-2 text-red-800', className)}>
      <div>{children}</div>
      {onRetry ? (
        <button type="button" className="mt-2 text-sm font-medium underline" onClick={onRetry}>
          Повторить
        </button>
      ) : null}
    </div>
  )
}

export function EmptyBlock({
  title,
  children,
  className,
}: {
  title: string
  children?: ReactNode
  className?: string
}) {
  return (
    <div className={cn('rounded-md border border-dashed border-slate-300 px-4 py-5', className)}>
      <p className="font-medium text-slate-900">{title}</p>
      {children ? <div className="mt-2 space-y-1 text-sm text-slate-600">{children}</div> : null}
    </div>
  )
}
