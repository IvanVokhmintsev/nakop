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
} from './load-dashboard-data'
import type { UpcomingDeadline } from './upcoming-deadlines'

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

          <section
            aria-labelledby="deadlines-heading"
            className="mt-6 border-t border-slate-200 pt-6"
          >
            <h2 id="deadlines-heading" className="text-xl font-semibold tracking-tight">
              Ближайшие дедлайны
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Сроки элементов контроля выбранной группы — ближайшие сверху. Без даты сюда не
              попадают.
            </p>
            {data.upcomingDeadlines.length === 0 ? (
              <EmptyBlock className="mt-4" title="Пока нет ближайших сроков">
                {blockingSetupIncomplete ? (
                  <p>Добавьте элементы контроля и даты сдачи в курсах группы.</p>
                ) : (
                  <p>У открытых заданий нет даты, либо всё уже закрыто.</p>
                )}
                <Link
                  className="font-medium underline-offset-2 hover:underline"
                  to={`/g/${groupId}/courses`}
                >
                  Перейти к курсам
                </Link>
              </EmptyBlock>
            ) : (
              <ul className="mt-4 divide-y divide-slate-200 border-y border-slate-200">
                {data.upcomingDeadlines.map((item) => (
                  <DeadlineRow key={item.assessmentId} item={item} groupId={groupId} />
                ))}
              </ul>
            )}
          </section>

          <section
            aria-labelledby="today-heading"
            className="mt-8 border-t border-slate-200 pt-6"
          >
            <h2 id="today-heading" className="text-xl font-semibold tracking-tight">
              Что делать сегодня
            </h2>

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

const dateFormat = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'short',
  timeZone: 'Europe/Moscow',
})

function formatDueDate(dueDate: string) {
  return dateFormat.format(new Date(`${dueDate}T12:00:00+03:00`))
}

function statusLabel(status: UpcomingDeadline['status']) {
  switch (status) {
    case 'pending':
      return 'не начато'
    case 'in_progress':
      return 'в работе'
    case 'submitted':
      return 'сдано'
    default:
      return status
  }
}

function DeadlineRow({ item, groupId }: { item: UpcomingDeadline; groupId: string }) {
  return (
    <li className="flex flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:justify-between">
      <div className="min-w-0">
        <Link
          className="font-medium underline-offset-2 hover:underline"
          to={`/g/${groupId}/courses/${item.courseId}`}
        >
          {item.title}
        </Link>
        <p className="text-sm text-slate-600">
          {item.courseTitle}
          {item.isRequired ? ' · обязательный' : ''}
          {' · '}
          {statusLabel(item.status)}
        </p>
      </div>
      <p
        className={
          item.isOverdue
            ? 'shrink-0 text-sm font-medium text-red-800'
            : 'shrink-0 text-sm text-slate-700'
        }
      >
        {item.isOverdue ? 'срок прошёл · ' : 'до '}
        {formatDueDate(item.dueDate)}
      </p>
    </li>
  )
}
