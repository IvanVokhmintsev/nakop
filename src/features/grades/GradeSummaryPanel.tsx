import type { GradeSummary, PassStatus, TargetStatus } from '@/domain/types'

const passText: Record<PassStatus, string> = {
  confirmed_failure: 'Прохождение под угрозой',
  at_risk: 'Есть риск по сценарию',
  pass_secured: 'Прохождение закрыто',
  uncertain: 'Прохождение пока открыто',
  unknown: 'Недостаточно данных',
}

const targetText: Record<TargetStatus, string> = {
  reached_by_known: 'Цель уже набрана',
  feasible: 'Цель достижима',
  impossible: 'Цель недостижима',
  unknown: '',
}

export function formatGrade(value: number | null) {
  return value === null ? '—' : value.toLocaleString('ru-RU', { maximumFractionDigits: 2 })
}

export function GradeSummaryPanel({
  summary,
  sticky = false,
}: {
  summary: GradeSummary
  sticky?: boolean
}) {
  const statusLine = summary.valid
    ? [targetText[summary.targetStatus], passText[summary.passStatus]].filter(Boolean).join(' · ')
    : null

  return (
    <section
      aria-label="Накоп по курсу"
      className={
        sticky
          ? 'sticky top-0 z-10 space-y-2 border-b border-slate-200 bg-slate-50/95 px-4 py-3 backdrop-blur-sm'
          : 'space-y-2 rounded-lg bg-slate-50 p-4'
      }
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-slate-600">Накоп</p>
          <p className="mt-0.5 text-3xl font-semibold tracking-tight tabular-nums">
            {summary.valid ? formatGrade(summary.knownContribution) : '—'}
            <span className="ml-1 text-base font-normal text-slate-500">из 10</span>
          </p>
        </div>
        {summary.valid ? (
          <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-slate-500">Возможный итог</dt>
              <dd className="font-medium tabular-nums">
                {formatGrade(summary.minPossible)} – {formatGrade(summary.maxPossible)}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Прогноз</dt>
              <dd className="font-medium tabular-nums">
                {summary.scenarioComplete
                  ? formatGrade(summary.scenarioGrade)
                  : 'заполните баллы в формуле'}
              </dd>
            </div>
          </dl>
        ) : null}
      </div>
      {statusLine ? <p className="text-sm text-slate-700">{statusLine}</p> : null}
      {summary.blockingIssues
        .filter((message) => !message.includes('ещё не закрыт'))
        .slice(0, 2)
        .map((message, i) => (
          <p key={i} className="text-sm text-red-800">
            {message}
          </p>
        ))}
      {!summary.valid && summary.warnings[0] ? (
        <p className="text-sm text-slate-700">{summary.warnings[0]}</p>
      ) : null}
    </section>
  )
}
