import { Link } from 'react-router-dom'
import { EmptyBlock } from '@/components/StatusBlock'
import { formatGrade } from '@/features/grades/GradeSummaryPanel'
import { nakopPassLabel, type NakopData } from './load-nakop-data'

export function NakopOverview({
  data,
  groupId,
}: {
  data: NakopData
  groupId: string
}) {
  if (data.rows.length === 0) {
    return (
      <EmptyBlock title="Предметов пока нет">
        <Link className="underline-offset-2 hover:underline" to={`/g/${groupId}/courses`}>
          Добавить курсы в группу
        </Link>
      </EmptyBlock>
    )
  }

  return (
    <ul className="divide-y divide-slate-200 border-y border-slate-200">
      {data.rows.map(({ course, summary, gradedCount, assessmentCount, targetScore }) => {
        const href = `/g/${groupId}/nakop/${course.id}`
        return (
          <li key={course.id}>
            <Link
              to={href}
              className="flex flex-col gap-3 py-4 transition-colors hover:bg-slate-100/70 sm:flex-row sm:items-center sm:justify-between sm:gap-6"
            >
              <div className="min-w-0">
                <p className="truncate text-base font-semibold text-slate-900">{course.title}</p>
                <p className="mt-0.5 text-sm text-slate-600">
                  {course.term}
                  {assessmentCount > 0
                    ? ` · оценено ${gradedCount} из ${assessmentCount}`
                    : ' · работ ещё нет'}
                  {targetScore !== null ? ` · цель ${formatGrade(targetScore)}` : ''}
                </p>
                <p className="mt-1 text-sm text-slate-700">
                  {summary.valid
                    ? nakopPassLabel(summary.passStatus)
                    : (summary.warnings[0] ?? 'Итог по формуле недоступен')}
                </p>
              </div>
              <div className="shrink-0 text-left sm:text-right">
                <p className="text-xs text-slate-500">Накоп</p>
                <p className="text-2xl font-semibold tabular-nums tracking-tight">
                  {summary.valid ? formatGrade(summary.knownContribution) : '—'}
                </p>
                {summary.valid ? (
                  <p className="text-xs text-slate-500 tabular-nums">
                    диапазон {formatGrade(summary.minPossible)}–{formatGrade(summary.maxPossible)}
                    {summary.scenarioComplete
                      ? ` · прогноз ${formatGrade(summary.scenarioGrade)}`
                      : ''}
                  </p>
                ) : null}
              </div>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
