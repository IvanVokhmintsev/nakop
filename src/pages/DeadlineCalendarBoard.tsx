import { useState } from 'react'
import { Link } from 'react-router-dom'
import { EmptyBlock } from '@/components/StatusBlock'
import type { DashboardDeadline } from './load-dashboard-data'
import {
  buildDeadlineCalendarMonth,
  monthKeyFromDate,
  shiftMonth,
  WEEKDAY_LABELS,
} from './deadline-calendar'

export function DeadlineCalendarBoard({
  today,
  nearest,
  following,
  subtitle = 'Сегодня отмечено в сетке. Выберите день, чтобы увидеть работы со сроком.',
}: {
  today: string
  nearest: DashboardDeadline | null
  following: DashboardDeadline[]
  subtitle?: string
}) {
  const allDeadlines = nearest ? [nearest, ...following] : []
  const [monthKey, setMonthKey] = useState(() => monthKeyFromDate(today))
  const [selectedDate, setSelectedDate] = useState(() => nearest?.dueDate ?? today)

  const calendar = buildDeadlineCalendarMonth({
    month: monthKey,
    today,
    items: allDeadlines,
  })
  const selectedCell = calendar.weeks.flat().find((cell) => cell.date === selectedDate)
  const selectedItems =
    selectedCell?.items ?? allDeadlines.filter((item) => item.dueDate === selectedDate)

  return (
    <section aria-labelledby="deadline-calendar-heading" className="mt-8">
      <h2 id="deadline-calendar-heading" className="text-lg font-semibold">
        Календарь дедлайнов
      </h2>
      <p className="mt-1 text-sm text-slate-600">{subtitle}</p>

      {nearest ? (
        <p className="mt-3 text-sm text-slate-700">
          Ближайший:{' '}
          <Link
            className="font-medium underline-offset-2 hover:underline"
            to={`/g/${nearest.groupId}/courses/${nearest.courseId}`}
          >
            {nearest.title}
          </Link>
          {nearest.groupName ? ` · ${nearest.groupName}` : ''}
          {' · '}
          <time dateTime={nearest.dueDate}>{formatDeadlineDate(nearest.dueDate, today)}</time>
          {' · '}
          {deadlineOffsetLabel(today, nearest.dueDate)}
        </p>
      ) : (
        <EmptyBlock className="mt-3" title="Ближайших дедлайнов нет">
          У заданий нет сроков начиная с сегодняшнего дня. Срок можно указать в структуре курса.
        </EmptyBlock>
      )}

      <div className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            className="rounded-md border border-slate-300 px-2.5 py-1.5 text-sm font-medium hover:bg-slate-50"
            onClick={() => setMonthKey((current) => shiftMonth(current, -1))}
          >
            Предыдущий
          </button>
          <div className="flex items-center gap-2">
            <p className="text-base font-semibold capitalize" aria-live="polite">
              {calendar.label}
            </p>
            {monthKey !== monthKeyFromDate(today) ? (
              <button
                type="button"
                className="rounded-md border border-slate-300 px-2 py-1 text-xs font-medium hover:bg-slate-50"
                onClick={() => {
                  setMonthKey(monthKeyFromDate(today))
                  setSelectedDate(today)
                }}
              >
                К сегодня
              </button>
            ) : null}
          </div>
          <button
            type="button"
            className="rounded-md border border-slate-300 px-2.5 py-1.5 text-sm font-medium hover:bg-slate-50"
            onClick={() => setMonthKey((current) => shiftMonth(current, 1))}
          >
            Следующий
          </button>
        </div>

        <div
          role="grid"
          aria-label={`Календарь на ${calendar.label}`}
          className="mt-3 grid grid-cols-7 gap-px overflow-hidden rounded-md border border-slate-200 bg-slate-200"
        >
          {WEEKDAY_LABELS.map((label) => (
            <div
              key={label}
              role="columnheader"
              className="bg-slate-50 px-1 py-2 text-center text-xs font-medium uppercase tracking-wide text-slate-500"
            >
              {label}
            </div>
          ))}
          {calendar.weeks.flat().map((cell) => {
            const selected = cell.date === selectedDate
            const hasDeadlines = cell.items.length > 0
            return (
              <button
                key={cell.date}
                type="button"
                role="gridcell"
                aria-selected={selected}
                aria-current={cell.isToday ? 'date' : undefined}
                aria-label={deadlineCellLabel(cell.date, cell.isToday, cell.items.length)}
                onClick={() => {
                  setSelectedDate(cell.date)
                  if (!cell.inCurrentMonth) setMonthKey(monthKeyFromDate(cell.date))
                }}
                className={[
                  'relative flex min-h-14 flex-col items-start gap-1 bg-white px-1.5 py-1.5 text-left sm:min-h-16 sm:px-2',
                  cell.inCurrentMonth ? 'text-slate-900' : 'text-slate-400',
                  selected ? 'bg-slate-100 ring-1 ring-inset ring-slate-400' : 'hover:bg-slate-50',
                ].join(' ')}
              >
                <span
                  className={[
                    'inline-flex h-7 w-7 items-center justify-center rounded-full text-sm font-medium',
                    cell.isToday ? 'bg-slate-900 text-white' : '',
                  ].join(' ')}
                >
                  {cell.dayOfMonth}
                </span>
                {hasDeadlines ? (
                  <span className="flex flex-wrap gap-0.5" aria-hidden="true">
                    {cell.items.slice(0, 3).map((entry) => (
                      <span key={entry.assessmentId} className="h-1.5 w-1.5 rounded-full bg-slate-700" />
                    ))}
                  </span>
                ) : null}
              </button>
            )
          })}
        </div>
        <p className="mt-2 text-xs text-slate-500">
          <span className="mr-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-[10px] font-medium text-white">
            {Number(today.slice(8, 10))}
          </span>
          — сегодняшний день
        </p>
      </div>

      <div className="mt-5">
        <h3 className="text-base font-semibold">
          {formatDeadlineDate(selectedDate, today)}
          {selectedDate === today ? ' · сегодня' : ''}
        </h3>
        {selectedItems.length > 0 ? (
          <ol className="mt-2 divide-y divide-slate-200 border-y border-slate-200">
            {selectedItems.map((item) => (
              <li
                key={item.assessmentId}
                className="flex flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:justify-between"
              >
                <div className="min-w-0">
                  <Link
                    className="font-medium underline-offset-2 hover:underline"
                    to={`/g/${item.groupId}/courses/${item.courseId}`}
                  >
                    {item.title}
                  </Link>
                  <p className="text-sm text-slate-600">
                    {item.courseTitle}
                    {item.groupName ? ` · ${item.groupName}` : ''}
                  </p>
                </div>
                <p className="shrink-0 text-sm text-slate-700">
                  {deadlineOffsetLabel(today, item.dueDate)}
                </p>
              </li>
            ))}
          </ol>
        ) : (
          <p className="mt-2 text-sm text-slate-600">На этот день дедлайнов нет.</p>
        )}
      </div>
    </section>
  )
}

function deadlineCellLabel(date: string, isToday: boolean, count: number): string {
  const base = formatDeadlineDate(date, date)
  const todayMark = isToday ? ', сегодня' : ''
  if (count === 0) return `${base}${todayMark}, без дедлайнов`
  return `${base}${todayMark}, дедлайнов: ${count}`
}

function formatDeadlineDate(dueDate: string, today: string): string {
  const [year, month, day] = dueDate.split('-').map(Number)
  return new Date(Date.UTC(year!, (month ?? 1) - 1, day ?? 1)).toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: dueDate.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric',
    timeZone: 'UTC',
  })
}

function deadlineOffsetLabel(today: string, dueDate: string): string {
  const days = Math.round(
    (Date.parse(`${dueDate}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000,
  )
  if (days <= 0) return 'сегодня'
  if (days === 1) return 'завтра'
  const mod10 = days % 10
  const mod100 = days % 100
  const word =
    mod10 === 1 && mod100 !== 11
      ? 'день'
      : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)
        ? 'дня'
        : 'дней'
  return `через ${days} ${word}`
}
