import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { createRepository } from '@/data/create-repository'
import type { RankedTask } from '@/domain/types'
import type { AuthIdentity } from '@/features/auth'
import { writeActiveGroupId } from '@/lib/active-group'
import { moscowDateString } from '@/domain/scheduling'
import { Button, primaryActionClass } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { EmptyBlock, ErrorBlock, LoadingBlock } from '@/components/StatusBlock'
import {
  dashboardNextStep,
  loadDashboardData,
  passStatusLabel,
  type DashboardData,
  type DashboardDeadline,
} from './load-dashboard-data'
import {
  buildDeadlineCalendarMonth,
  monthKeyFromDate,
  shiftMonth,
  WEEKDAY_LABELS,
} from './deadline-calendar'
export function DashboardPage({ identity }: { identity: AuthIdentity }) {
  const { groupId = '' } = useParams()
  return <DashboardView key={groupId} identity={identity} groupId={groupId} />
}

function DashboardView({ identity, groupId }: { identity: AuthIdentity; groupId: string }) {
  const repository = useMemo(() => createRepository(), [])
  const today = useMemo(() => moscowDateString(), [])
  const [data, setData] = useState<DashboardData | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [capacityDraft, setCapacityDraft] = useState('')
  const [capacityMessage, setCapacityMessage] = useState('')

  async function reload() {
    setError('')
    try {
      const next = await loadDashboardData(repository, identity.userId, groupId, today)
      setData(next)
      setCapacityDraft(
        next.todayCapacityMinutes === null ? '' : String(next.todayCapacityMinutes),
      )
    } catch (err) {
      setData(null)
      setError(err instanceof Error ? err.message : 'Не удалось загрузить дашборд')
    }
  }

  useEffect(() => {
    if (groupId) writeActiveGroupId(groupId)
    void reload()
  }, [identity.userId, groupId, today, repository])

  async function saveTodayCapacity(event: FormEvent) {
    event.preventDefault()
    const minutes = Number(capacityDraft)
    if (!capacityDraft.trim() || !Number.isInteger(minutes) || minutes < 0 || minutes > 1440) {
      setCapacityMessage('Введите целое число минут от 0 до 1440')
      return
    }
    setBusy(true)
    setCapacityMessage('')
    try {
      await repository.upsertCapacity(identity.userId, today, minutes)
      setCapacityMessage('Доступность на сегодня сохранена')
      await reload()
    } catch (err) {
      setCapacityMessage(err instanceof Error ? err.message : 'Не удалось сохранить время')
    } finally {
      setBusy(false)
    }
  }

  if (!groupId) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-8">
        <ErrorBlock>Не указан идентификатор группы.</ErrorBlock>
      </main>
    )
  }

  const nextStep = data && dashboardNextStep(data)
  const blockingSetupIncomplete =
    data?.setupSteps
      .filter((step) => step.id === 'courses' || step.id === 'assessments')
      .some((step) => !step.done) ?? false
  const setupPending = data?.setupSteps.filter((step) => !step.done) ?? []
  const recommendation = data?.plan?.todayRecommendation ?? null
  const todayItems =
    data?.plan?.schedule.find((day) => day.date === today)?.items.filter((item) => item.minutes > 0) ??
    []

  return (
    <main className="mx-auto max-w-5xl px-4 py-6 sm:py-8">
      {error ? <ErrorBlock onRetry={() => void reload()}>{error}</ErrorBlock> : null}

      {!data && !error ? <LoadingBlock>Загрузка дашборда…</LoadingBlock> : null}

      {data ? (
        <>
          <header className="space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{data.group.name}</h1>
            <p className="text-sm text-slate-600 sm:text-base">
              {data.group.specialtyName} · поступление {data.group.admissionYear} · план только для
              этой группы
            </p>
            <p className="text-sm text-slate-600">
              Названия дисциплин — с сайта программы. Веса и сроки синтетические.
            </p>
            <div className="flex flex-col gap-2 pt-3 sm:flex-row sm:flex-wrap">
              <Link className={primaryActionClass} to={`/g/${groupId}/planner`}>
                Открыть мой план
              </Link>
              {nextStep ? (
                nextStep.href ? (
                  <Link to={nextStep.href} className={primaryActionClass}>{nextStep.label}</Link>
                ) : (
                  <button type="button" className={primaryActionClass}
                    onClick={() => document.getElementById('today-minutes')?.focus()}>{nextStep.label}</button>
                )
              ) : null}
            </div>
          </header>

          <DeadlineBoard
            groupId={groupId}
            today={data.today}
            nearest={data.deadlines.nearest}
            following={data.deadlines.following}
          />

          <section
            aria-labelledby="today-heading"
            className="mt-8 border-t border-slate-200 pt-6"
          >
            <h2 id="today-heading" className="text-xl font-semibold tracking-tight">
              Что делать сегодня
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Рекомендация на сегодня учитывает срок, цель и доступное время. Без выдуманных метрик.
            </p>

            <form
              className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-end"
              onSubmit={(event) => void saveTodayCapacity(event)}
            >
              <label className="min-w-0 flex-1 text-sm font-medium text-slate-800">
                Доступно сегодня, мин
                <Input
                  className="mt-1"
                  id="today-minutes"
                  inputMode="numeric"
                  value={capacityDraft}
                  onChange={(event) => setCapacityDraft(event.target.value)}
                  placeholder="например, 180"
                  disabled={busy}
                />
              </label>
              <Button type="submit" disabled={busy} className="sm:mb-0.5">
                Сохранить
              </Button>
            </form>
            {capacityMessage ? (
              <p role="status" className="mt-2 text-sm text-slate-700">
                {capacityMessage}
              </p>
            ) : null}

            {setupPending.length > 0 ? (
              <EmptyBlock
                className="mt-4"
                title={
                  blockingSetupIncomplete
                    ? 'Сначала завершите настройку'
                    : 'Можно уточнить данные для более точного плана'
                }
              >
                <ol className="list-decimal space-y-1 pl-4">
                  {data.setupSteps.map((step) => (
                    <li key={step.id}>
                      {step.done ? (
                        <span className="text-slate-500 line-through">{step.title}</span>
                      ) : (
                        <Link
                          className="font-medium text-slate-900 underline-offset-2 hover:underline"
                          to={step.href}
                        >
                          {step.title}
                        </Link>
                      )}
                    </li>
                  ))}
                </ol>
              </EmptyBlock>
            ) : null}

            {!blockingSetupIncomplete && recommendation ? (
              <article className="mt-4 space-y-2 border-l-2 border-slate-900 pl-4">
                <p className="text-lg font-semibold">{recommendation.task.title}</p>
                <p className="text-sm text-slate-600">{recommendation.task.courseTitle}</p>
                <ul className="space-y-1 text-sm text-slate-700">
                  {recommendation.reasons.slice(0, 3).map((reason) => (
                    <li key={reason}>· {reason}</li>
                  ))}
                </ul>
                {todayItems.length > 0 ? (
                  <p className="text-sm text-slate-700">
                    В плане на сегодня:{' '}
                    {todayItems
                      .map((item) => `${item.title} (${item.minutes} мин)`)
                      .join(', ')}
                  </p>
                ) : null}
                <Link
                  className="inline-block text-sm font-medium underline-offset-2 hover:underline"
                  to={`/g/${groupId}/planner`}
                >
                  Открыть недельный план
                </Link>
              </article>
            ) : null}

            {!blockingSetupIncomplete && !recommendation && data.plan ? (
              <EmptyBlock className="mt-4" title="На сегодня нет готовой рекомендации">
                {data.plan.conflicts.length > 0 ? (
                  <p>Есть конфликты сроков — смотрите блок ниже и уточните доступность.</p>
                ) : data.plan.needsClarification.length > 0 ? (
                  <p>Не хватает дедлайнов, трудозатрат или доступности дней до срока.</p>
                ) : (
                  <p>Нет открытых заданий в горизонте плана, либо всё уже закрыто.</p>
                )}
                {nextStep?.href !== `/g/${groupId}/planner` && (
                  <Link
                    className="font-medium underline-offset-2 hover:underline"
                    to={`/g/${groupId}/planner`}
                  >
                    Перейти к планировщику
                  </Link>
                )}
              </EmptyBlock>
            ) : null}

            {!blockingSetupIncomplete && !data.plan ? (
              <EmptyBlock className="mt-4" title="План пока недоступен">
                Добавьте курсы и элементы контроля, затем укажите доступное время.
              </EmptyBlock>
            ) : null}
          </section>

          <section aria-labelledby="risks-heading" className="mt-8 border-t border-slate-200 pt-6">
            <h2 id="risks-heading" className="text-lg font-semibold">
              Риски курсов
            </h2>
            {data.risks.length === 0 ? (
              <EmptyBlock className="mt-3" title="Курсов пока нет">
                <Link className="underline-offset-2 hover:underline" to={`/g/${groupId}/courses`}>
                  Перейти к курсам
                </Link>
              </EmptyBlock>
            ) : (
              <ul className="mt-3 divide-y divide-slate-200 border-y border-slate-200">
                {data.risks.map(({ course, summary, passStatus }) => (
                  <li key={course.id} className="flex flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:justify-between">
                    <div className="min-w-0">
                      <Link
                        className="font-medium underline-offset-2 hover:underline"
                        to={`/g/${groupId}/courses/${course.id}`}
                      >
                        {course.title}
                      </Link>
                      <p className="text-sm text-slate-600">{passStatusLabel(passStatus)}</p>
                      {!summary.valid ? (
                        <p className="text-sm text-amber-800">
                          {summary.warnings[0] ?? 'Итог по формуле недоступен'}
                        </p>
                      ) : null}
                    </div>
                    <p className="shrink-0 text-sm text-slate-500">{course.term}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="conflicts-heading" className="mt-8 border-t border-slate-200 pt-6">
            <h2 id="conflicts-heading" className="text-lg font-semibold">
              Конфликты и уточнения
            </h2>
            {data.incompleteDataWarnings.map((warning) => (
              <p key={warning} className="mt-2 text-sm text-amber-900">
                {warning}
              </p>
            ))}
            {data.plan?.conflicts.length ? (
              <ul className="mt-3 space-y-2">
                {data.plan.conflicts.map((conflict) => (
                  <li key={conflict.taskId} className="text-sm text-red-800">
                    {conflict.message}
                  </li>
                ))}
              </ul>
            ) : null}
            {data.plan?.overdue.length ? (
              <ClarificationList title="Просроченные (не missed автоматически)" items={data.plan.overdue} />
            ) : null}
            {data.plan?.needsClarification.length ? (
              <ClarificationList title="Нужно уточнить данные" items={data.plan.needsClarification} />
            ) : null}
            {!data.plan?.conflicts.length &&
            !data.plan?.overdue.length &&
            !data.plan?.needsClarification.length &&
            data.incompleteDataWarnings.length === 0 ? (
              <p className="mt-2 text-sm text-slate-600">Явных конфликтов нет.</p>
            ) : null}
          </section>
        </>
      ) : null}
    </main>
  )
}

function DeadlineBoard({
  groupId,
  today,
  nearest,
  following,
}: {
  groupId: string
  today: string
  nearest: DashboardData['deadlines']['nearest']
  following: DashboardData['deadlines']['following']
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
  const selectedItems = selectedCell?.items ?? allDeadlines.filter((item) => item.dueDate === selectedDate)

  return (
    <section aria-labelledby="deadline-calendar-heading" className="mt-8">
      <h2 id="deadline-calendar-heading" className="text-lg font-semibold">
        Календарь дедлайнов
      </h2>
      <p className="mt-1 text-sm text-slate-600">
        Сегодня отмечено в сетке. Выберите день, чтобы увидеть работы со сроком.
      </p>

      {nearest ? (
        <p className="mt-3 text-sm text-slate-700">
          Ближайший:{' '}
          <Link
            className="font-medium underline-offset-2 hover:underline"
            to={`/g/${groupId}/courses/${nearest.courseId}`}
          >
            {nearest.title}
          </Link>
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
                aria-label={deadlineCellLabel(cell.date, cell.isToday, cell.items)}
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
              <DeadlineDayItem key={item.assessmentId} groupId={groupId} item={item} today={today} />
            ))}
          </ol>
        ) : (
          <p className="mt-2 text-sm text-slate-600">На этот день дедлайнов нет.</p>
        )}
      </div>
    </section>
  )
}

function DeadlineDayItem({
  groupId,
  item,
  today,
}: {
  groupId: string
  item: DashboardDeadline
  today: string
}) {
  return (
    <li className="flex flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:justify-between">
      <div className="min-w-0">
        <Link
          className="font-medium underline-offset-2 hover:underline"
          to={`/g/${groupId}/courses/${item.courseId}`}
        >
          {item.title}
        </Link>
        <p className="text-sm text-slate-600">{item.courseTitle}</p>
      </div>
      <p className="shrink-0 text-sm text-slate-700">{deadlineOffsetLabel(today, item.dueDate)}</p>
    </li>
  )
}

function deadlineCellLabel(date: string, isToday: boolean, items: DashboardDeadline[]): string {
  const base = formatDeadlineDate(date, date)
  const todayMark = isToday ? ', сегодня' : ''
  if (items.length === 0) return `${base}${todayMark}, без дедлайнов`
  return `${base}${todayMark}, дедлайнов: ${items.length}`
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

function ClarificationList({ title, items }: { title: string; items: RankedTask[] }) {
  return (
    <div className="mt-3">
      <h3 className="text-sm font-semibold text-slate-800">{title}</h3>
      <ul className="mt-1 space-y-1">
        {items.map((item) => (
          <li key={item.task.id} className="text-sm text-slate-700">
            {item.task.courseTitle}: {item.task.title}
            {item.reasons[0] ? ` — ${item.reasons[0]}` : ''}
          </li>
        ))}
      </ul>
    </div>
  )
}
