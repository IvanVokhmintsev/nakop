import { weightSumMessage, weightSumStatus } from './weight-sum'

export function WeightSumIndicator({ totalBps }: { totalBps: number }) {
  const status = weightSumStatus(totalBps)
  const tone =
    status === 'complete'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
      : status === 'empty'
        ? 'border-slate-200 bg-slate-50 text-slate-700'
        : 'border-amber-200 bg-amber-50 text-amber-950'

  return (
    <p role="status" className={`rounded-md border px-3 py-2 text-sm ${tone}`}>
      {weightSumMessage(totalBps)}
    </p>
  )
}
