import type { GradeSummary, PassStatus, TargetStatus } from '@/domain/types'

const passText: Record<PassStatus, string> = {
  confirmed_failure: 'Условия прохождения не выполнены в текущей попытке',
  at_risk: 'Есть риск по сценарию',
  pass_secured: 'Условия прохождения выполнены',
  uncertain: 'Прохождение пока не определено',
  unknown: 'Недостаточно данных',
}
const targetText: Record<TargetStatus, string> = {
  reached_by_known: 'Целевой взвешенный балл уже набран',
  feasible: 'Целевой балл достижим',
  impossible: 'Целевой балл недостижим',
  unknown: 'Цель не задана',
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
  return (
    <section
      aria-label="Накоп по курсу"
      className={
        sticky
          ? 'sticky top-0 z-10 space-y-3 border-b border-slate-200 bg-slate-50/95 px-4 py-4 backdrop-blur-sm'
          : 'space-y-3 rounded-lg bg-slate-50 p-4'
      }
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-slate-600">Накоп (вклад уже оценённых работ)</p>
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
              <dt className="text-slate-500">Прогноз по сценарию</dt>
              <dd className="font-medium tabular-nums">
                {summary.scenarioComplete
                  ? formatGrade(summary.scenarioGrade)
                  : 'нужны ожидаемые баллы'}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Средний балл для цели</dt>
              <dd className="font-medium tabular-nums">
                {formatGrade(
                  summary.requiredAverageForTarget === null
                    ? null
                    : Math.max(0, summary.requiredAverageForTarget),
                )}
              </dd>
            </div>
          </dl>
        ) : null}
      </div>
      {summary.valid ? (
        <p className="text-sm text-slate-700">
          {targetText[summary.targetStatus]}. {passText[summary.passStatus]}.
        </p>
      ) : null}
      {[...summary.warnings, ...summary.blockingIssues].map((message, i) => (
        <p key={i} className="text-sm text-slate-700">
          {message}
        </p>
      ))}
    </section>
  )
}
