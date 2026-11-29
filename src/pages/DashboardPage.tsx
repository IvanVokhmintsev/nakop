import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { createRepository } from '@/data/create-repository'
import type { RankedTask } from '@/domain/types'
import type { AuthIdentity } from '@/features/auth'
import { writeActiveGroupId } from '@/lib/active-group'
import { moscowDateString } from '@/domain/scheduling'
import { primaryActionClass } from '@/components/ui/button'
import { EmptyBlock, ErrorBlock, LoadingBlock } from '@/components/StatusBlock'
import {
  dashboardNextStep,
  loadDashboardData,
  passStatusLabel,
  type DashboardData,
} from './load-dashboard-data'
export function DashboardPage({ identity }: { identity: AuthIdentity }) {
  const { groupId = '' } = useParams()
  return <DashboardView key={groupId} identity={identity} groupId={groupId} />
}

function DashboardView({ identity, groupId }: { identity: AuthIdentity; groupId: string }) {
  const repository = useMemo(() => createRepository(), [])
  const today = useMemo(() => moscowDateString(), [])
  const [data, setData] = useState<DashboardData | null>(null)
  const [error, setError] = useState('')

  async function reload() {
    setError('')
    try {
      setData(await loadDashboardData(repository, identity.userId, groupId, today))
    } catch (err) {
      setData(null)
      setError(err instanceof Error ? err.message : 'Не удалось загрузить дашборд')
    }
  }

  useEffect(() => {
    if (groupId) writeActiveGroupId(groupId)
    void reload()
  }, [identity.userId, groupId, today, repository])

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
  const clarifications = data?.plan?.needsClarification.filter((item) =>
    item.task.dueDate === null || item.task.remainingMinutes !== null,
  ) ?? []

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
            <div className="flex flex-col gap-2 pt-3 sm:flex-row sm:flex-wrap sm:items-center">
              {nextStep?.href ? (
                <Link to={nextStep.href} className={primaryActionClass}>{nextStep.label}</Link>
              ) : null}
              <Link className="text-sm font-medium text-slate-700 underline-offset-2 hover:underline" to={`/g/${groupId}/planner`}>
                Открыть мой план
              </Link>
            </div>
          </header>

          <section className="mt-6 rounded-md border border-slate-200 bg-white px-4 py-3">
            <p className="text-sm text-slate-700">
              Календарь дедлайнов объединяет все ваши группы на экране «Сегодня».
            </p>
            <Link className="mt-2 inline-block text-sm font-medium underline-offset-2 hover:underline" to="/today">
              Открыть общий календарь
            </Link>
          </section>

          <section
            aria-labelledby="today-heading"
            className="mt-8 border-t border-slate-200 pt-6"
          >
            <h2 id="today-heading" className="text-xl font-semibold tracking-tight">
              Что делать сегодня
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Ближайший срок в этой группе. Минуты на день для расчёта плана не нужны.
            </p>
            {data.deadlines.nearest ? (
              <article className="mt-4 border-l-4 border-indigo-700 bg-white px-4 py-4">
                <p className="text-sm font-medium text-indigo-800">
                  <time dateTime={data.deadlines.nearest.dueDate}>
                    {formatDeadlineDate(data.deadlines.nearest.dueDate, today)}
                  </time>
                  {' · '}
                  {deadlineOffsetLabel(today, data.deadlines.nearest.dueDate)}
                </p>
                <h3 className="mt-1 text-2xl font-semibold tracking-tight">{data.deadlines.nearest.title}</h3>
                <Link
                  className="mt-1 inline-block font-medium text-slate-800 underline-offset-2 hover:underline"
                  to={`/g/${groupId}/courses/${data.deadlines.nearest.courseId}`}
                >
                  {data.deadlines.nearest.courseTitle}
                </Link>
              </article>
            ) : (
              <EmptyBlock className="mt-4" title="Ближайших дедлайнов нет">
                Когда у работ появятся даты, первая из них будет здесь.
              </EmptyBlock>
            )}
            {data.deadlines.following.length > 0 ? (
              <ol className="mt-4 divide-y divide-slate-200 border-y border-slate-200">
                {data.deadlines.following.slice(0, 6).map((item) => (
                  <li key={`${item.assessmentId}-${item.dueDate}`}>
                    <Link
                      className="flex flex-col gap-0.5 py-2 sm:flex-row sm:items-baseline sm:justify-between"
                      to={`/g/${groupId}/courses/${item.courseId}`}
                    >
                      <span className="font-medium">{item.title}</span>
                      <span className="text-sm text-slate-600">
                        {item.courseTitle} · {formatDeadlineDate(item.dueDate, today)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ol>
            ) : null}

            {setupPending.length > 0 ? (
              <EmptyBlock
                className="mt-4"
                title={
                  blockingSetupIncomplete
                    ? 'Сначала завершите настройку'
                    : 'Можно уточнить оценки и цель'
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

            {!blockingSetupIncomplete && !recommendation && !data.deadlines.nearest && data.plan ? (
              <EmptyBlock className="mt-4" title="На сегодня нет открытого срока">
                <p>Нет работ с датой от сегодняшнего дня, либо всё уже закрыто.</p>
              </EmptyBlock>
            ) : null}

            {!blockingSetupIncomplete && !data.plan ? (
              <EmptyBlock className="mt-4" title="Сроков пока нет">
                Добавьте курсы и элементы контроля с датами.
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
            {clarifications.length > 0 ? (
              <ClarificationList title="Нужно уточнить данные" items={clarifications} />
            ) : null}
            {!data.plan?.conflicts.length &&
            !data.plan?.overdue.length &&
            clarifications.length === 0 &&
            data.incompleteDataWarnings.length === 0 ? (
              <p className="mt-2 text-sm text-slate-600">Явных конфликтов нет.</p>
            ) : null}
          </section>
        </>
      ) : null}
    </main>
  )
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
  const word = mod10 === 1 && mod100 !== 11 ? 'день' : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? 'дня' : 'дней'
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
