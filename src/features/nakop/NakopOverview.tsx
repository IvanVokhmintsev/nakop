import { Link } from 'react-router-dom'
import { EmptyBlock } from '@/components/StatusBlock'
import { formatGrade } from '@/features/grades/GradeSummaryPanel'
import {
  filterNakopRowsByModule,
  groupNakopRowsByEndingModule,
} from './nakop-modules'
import { nakopPassLabel, type NakopCourseRow, type NakopData } from './load-nakop-data'

export function NakopOverview({
  data,
  groupId,
  currentModule,
  showOthers,
  onShowOthersChange,
}: {
  data: NakopData
  groupId: string
  currentModule: number | null
  showOthers: boolean
  onShowOthersChange: (value: boolean) => void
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

  const visibleRows = filterNakopRowsByModule(data.rows, { currentModule, showOthers })
  const sections = groupNakopRowsByEndingModule(visibleRows)
  const hiddenCount =
    currentModule === null
      ? 0
      : data.rows.length - filterNakopRowsByModule(data.rows, { currentModule, showOthers: false }).length

  return (
    <div className="space-y-6">
      {currentModule !== null ? (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-slate-600">
            Сейчас {currentModule} модуль · накоп относится к модулю, в котором заканчивается предмет
          </p>
          {hiddenCount > 0 || showOthers ? (
            <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-800">
              <input
                type="checkbox"
                className="size-4 rounded border-slate-300"
                checked={showOthers}
                onChange={(event) => onShowOthersChange(event.target.checked)}
              />
              Показать остальные модули
              {!showOthers && hiddenCount > 0 ? (
                <span className="text-slate-500">({hiddenCount})</span>
              ) : null}
            </label>
          ) : null}
        </div>
      ) : null}

      {visibleRows.length === 0 ? (
        <EmptyBlock title="Нет активных курсов в текущем модуле">
          <p>Включите «Показать остальные модули», чтобы увидеть предметы других четвертей.</p>
        </EmptyBlock>
      ) : (
        <div className="space-y-8">
          {sections.map((section) => (
            <section key={String(section.key)} aria-labelledby={`nakop-module-${section.key}`}>
              <h2
                id={`nakop-module-${section.key}`}
                className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500"
              >
                {section.label}
              </h2>
              <ul className="divide-y divide-slate-200 border-y border-slate-200">
                {section.rows.map((row) => (
                  <NakopCourseLink key={row.course.id} row={row} groupId={groupId} />
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}

function NakopCourseLink({ row, groupId }: { row: NakopCourseRow; groupId: string }) {
  const { course, summary, gradedCount, assessmentCount, targetScore } = row
  const href = `/g/${groupId}/nakop/${course.id}`
  return (
    <li>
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
}
