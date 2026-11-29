import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { AdssRepository } from '@/data/repositories'
import { buildStudyPlan } from '@/domain/priority-engine'
import { moscowDateString } from '@/domain/scheduling'
import type { DayAllocation, RankedTask, StudyPlan } from '@/domain/types'
import { CapacityEditor, type CapacityChange } from './CapacityEditor'
import { dayLabel, formatDeadlines } from './planner-date'
import { loadPlannerData } from './planner-data'

interface PlannerProps {
  repo: AdssRepository
  userId: string
  groupId: string
  today?: string
}

const rateFormat = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 })
const headingClass = 'text-lg font-semibold'
const buttonClass = 'min-h-11 rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700 focus-visible:outline-offset-2'
const disclosureClass = 'w-fit cursor-pointer rounded py-2 text-sm font-medium text-slate-700 hover:text-slate-950 focus-visible:outline-offset-2'

const effortLabels = {
  personal_remaining: 'Личное оставшееся время',
  personal_override: 'Личная оценка времени',
  editor: 'Оценка редактора',
  unknown: 'Время не указано',
}

function TaskList({ title, items, showRank = false }: { title: string; items: RankedTask[]; showRank?: boolean }) {
  if (items.length === 0) return null

  return (
    <section className="space-y-2">
      <h2 className={headingClass}>{title}</h2>
      <ol className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
        {items.map(({ task, level, reasons, gainPerHour, maxGainPerHour }) => (
          <li key={task.id} className="break-words px-4 py-3">
            <h3 className="font-semibold">{task.title}</h3>
            <p className="text-sm text-slate-600">
              {task.courseTitle}
              {task.dueDate !== null && <> · до {dayLabel(task.dueDate)}</>}
              {task.remainingMinutes !== null && <> · {task.remainingMinutes} мин</>}
              {showRank && <> · уровень {level}</>}
            </p>
            {reasons.length > 0 && (
              <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-slate-700">
                {reasons.slice(0, 3).map((reason) => <li key={reason}>{formatDeadlines(reason)}</li>)}
              </ul>
            )}
            <p className="mt-1 text-xs text-slate-600">
              {effortLabels[task.effortSource]}
              {gainPerHour !== null
                ? <> · сценарный вклад {rateFormat.format(gainPerHour)} балла/ч</>
                : maxGainPerHour !== null && <> · максимальный вклад {rateFormat.format(maxGainPerHour)} балла/ч</>}
            </p>
          </li>
        ))}
      </ol>
    </section>
  )
}

function budget(day: DayAllocation) {
  if (day.availableMinutes === null) return 'Время не указано'
  if (day.availableMinutes === 0) return 'Нет времени'
  return `${day.usedMinutes} из ${day.availableMinutes} мин`
}

function Week({ days }: { days: DayAllocation[] }) {
  return (
    <details className="border-t border-slate-300 py-2">
      <summary className={disclosureClass}>Расписание на 7 дней</summary>
      <ul className="divide-y divide-slate-200">
        {days.map((day, index) => (
          <li key={day.date} className="py-3">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <h3 className="font-semibold">{index === 0 ? 'Сегодня' : dayLabel(day.date)}</h3>
              <span className="text-sm tabular-nums text-slate-600">{budget(day)}</span>
            </div>
            {day.items.map((item) => (
              <p key={item.taskId} className="mt-1 break-words text-sm">
                {item.title} · {item.courseTitle} · {item.minutes} мин
              </p>
            ))}
          </li>
        ))}
      </ul>
    </details>
  )
}

function Attention({ plan, failedCourses }: { plan: StudyPlan; failedCourses: string[] }) {
  const issues = [
    ...plan.conflicts.map((conflict) => formatDeadlines(conflict.message)),
    ...failedCourses.map((title) => `«${title}». Проходной результат недостижим в текущей попытке. Уточните условия пересдачи.`),
    ...plan.overdue.map(({ task }) => `«${task.title}». Срок прошёл. Уточните возможность сдачи.`),
    ...plan.needsClarification.map(({ task, reasons }) => `«${task.title}». ${formatDeadlines(reasons[0]!)}.`),
  ]
  if (issues.length === 0) return null
  return (
    <section className="border-l-4 border-amber-500 bg-amber-50 px-4 py-3 text-amber-950">
      <h2 className={headingClass}>Требует внимания</h2>
      <ul className="mt-1 space-y-2 break-words text-sm leading-relaxed">
        {issues.slice(0, 3).map((issue, index) => <li key={index}>{issue}</li>)}
      </ul>
      {plan.conflicts.length > 0 && <p className="mt-1 text-sm">Измените доступное время или уточните срок сдачи.</p>}
      {issues.length > 3 && <p className="mt-2 text-sm">Ещё {issues.length - 3} — в подробностях плана.</p>}
    </section>
  )
}

function PlanView({ plan, failedCourses, onSave }: {
  plan: StudyPlan
  failedCourses: string[]
  onSave: (changes: CapacityChange[]) => Promise<string[]>
}) {
  const [editing, setEditing] = useState(false)
  const [notice, setNotice] = useState('')
  const trigger = useRef<HTMLButtonElement>(null)
  const restoreFocus = useRef(false)
  const today = plan.schedule[0]!
  const first = today.items[0]
  const ready = plan.accepted.filter(({ task }) => task.remainingMinutes === 0)
  const readyToday = ready.find(({ task }) => task.dueDate === today.date)
  const specified = plan.schedule.filter((day) => day.availableMinutes !== null).length

  useLayoutEffect(() => {
    if (!editing && restoreFocus.current) {
      trigger.current?.focus()
      restoreFocus.current = false
    }
  }, [editing])

  let nextStep = 'На сегодня нет запланированных занятий'
  if (readyToday) nextStep = `Можно сдать «${readyToday.task.title}»`
  else if (today.availableMinutes === null) nextStep = 'Сколько времени есть сегодня?'
  else if (today.availableMinutes === 0) nextStep = 'На сегодня нет свободного времени'

  return (
    <div className="mt-5 space-y-5">
      <section className="border-l-4 border-indigo-600 bg-white px-4 py-4 sm:px-6 sm:py-5">
        <h2 className="text-sm font-semibold text-indigo-800">Что делать сегодня</h2>
        <p className="mt-1 break-words text-2xl font-semibold leading-tight text-slate-950">{first?.title ?? nextStep}</p>
        {first && <p className="mt-1 break-words text-slate-700">{first.courseTitle} · {first.minutes} мин</p>}
        {today.availableMinutes === null && <p className="mt-2 text-sm text-slate-600">Укажите свободные минуты для расчёта плана на сегодня.</p>}
        {readyToday && today.availableMinutes === 0 && <p className="mt-2 text-sm text-slate-600">На сегодня выделено 0 минут. Задание уже готово к сдаче.</p>}
        {today.availableMinutes !== null && today.availableMinutes > 0 && (
          <p className="mt-2 text-sm text-slate-600">Запланировано на сегодня {budget(today)}.</p>
        )}
        <button type="button" className={editing ? 'hidden' : `mt-3 ${buttonClass}`} ref={trigger}
          onClick={() => { setNotice(''); setEditing(true) }}>
          {specified === 0 ? 'Указать время' : 'Изменить время'}
        </button>
        {editing && <CapacityEditor days={plan.schedule} onSave={onSave} onClose={(saved) => {
          setNotice(saved ? 'Время сохранено. План обновлён.' : '')
          restoreFocus.current = true
          setEditing(false)
        }} />}
        <p role="status" className="text-sm text-emerald-800">{notice}</p>
      </section>

      <Attention plan={plan} failedCourses={failedCourses} />

      {today.items.length > 1 && (
        <section>
          <h2 className={headingClass}>Дальше сегодня</h2>
          <ul className="mt-1 divide-y divide-slate-200 text-sm">
            {today.items.slice(1).map((item) => (
              <li className="flex justify-between gap-3 py-2" key={item.taskId}>
                <span className="min-w-0 break-words">{item.title} · {item.courseTitle}</span>
                <span className="shrink-0 tabular-nums">{item.minutes} мин</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-label="Недельный план">
        {plan.incompleteCapacity && (
          <p className="mb-1 text-sm text-slate-600">Указано время на {specified} из 7 дней. План учитывает заполненные дни.</p>
        )}
        <Week days={plan.schedule} />
        <details className="border-y border-slate-300 py-2">
          <summary className={disclosureClass}>Подробности плана</summary>
          <div className="space-y-4 py-3">
            {plan.conflicts.length > 0 && <section>
              <h2 className={headingClass}>Конфликты сроков</h2>
              <ul>{plan.conflicts.map((item) => <li key={item.taskId}>{formatDeadlines(item.message)}</li>)}</ul>
            </section>}
            <TaskList title="Нужно уточнить данные" items={plan.needsClarification} />
            <TaskList title="Просроченные задания" items={plan.overdue} />
            <TaskList title="Готово к сдаче" items={ready} />
            <TaskList title="Академический приоритет" items={plan.ranked.filter(({ task }) => task.remainingMinutes !== 0)} showRank />
            <TaskList title="Задания после горизонта" items={plan.backlog} />
            <ul className="space-y-1 text-sm text-slate-600">
              {plan.explanations.map((message) => <li key={message}>{message}</li>)}
            </ul>
          </div>
        </details>
      </section>
    </div>
  )
}

function GroupPlanner({ repo, userId, groupId, today }: Required<PlannerProps>) {
  const [data, setData] = useState<Awaited<ReturnType<typeof loadPlannerData>> | null>(null)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    void loadPlannerData(repo, userId, groupId, today).then((result) => {
      if (active) setData(result)
    }, () => {
      if (active) setError(true)
    })
    return () => { active = false }
  }, [repo, userId, groupId, today, attempt])

  async function saveDays(changes: CapacityChange[]): Promise<string[]> {
    const results = await Promise.allSettled(changes.map(({ date, minutes }) =>
      repo.upsertCapacity(userId, date, minutes),
    ))
    const confirmed: Record<string, number> = {}
    const failed: string[] = []
    results.forEach((result, index) => {
      if (result.status === 'fulfilled') confirmed[result.value.date] = result.value.availableMinutes
      else failed.push(changes[index]!.date)
    })
    setData((current) => current && {
      ...current, capacityByDate: { ...current.capacityByDate, ...confirmed },
    })
    return failed
  }

  const plan = data && buildStudyPlan({ ...data, today })
  const failedCourses = new Map<string, string>()
  for (const task of data?.tasks ?? []) {
    if (data?.passStatusByCourse[task.courseId] === 'confirmed_failure') failedCourses.set(task.courseId, task.courseTitle)
  }

  return (
    <section className="mx-auto max-w-3xl px-4 py-5 sm:px-6 sm:py-8">
      <h1 className="text-3xl font-semibold tracking-tight">Учебный план</h1>
      <p className="mt-2 text-sm text-slate-600">
        Необязательный расчёт по минутам. Ближайшие сроки видны на экране группы и в календаре «Сегодня».
      </p>
      {error ? (
        <div className="mt-4 space-y-2">
          <p role="alert" className="text-red-700">Не удалось загрузить данные планировщика.</p>
          <button className={buttonClass} type="button" onClick={() => {
            setError(false)
            setAttempt((current) => current + 1)
          }}>Повторить загрузку</button>
        </div>
      ) : !plan ? (
        <p role="status" className="mt-4 text-slate-600">Загружаем план…</p>
      ) : (
        <PlanView plan={plan} failedCourses={[...failedCourses.values()]} onSave={saveDays} />
      )}
    </section>
  )
}

export function Planner({ today = moscowDateString(), ...props }: PlannerProps) {
  return <GroupPlanner key={JSON.stringify([props.userId, props.groupId, today])} {...props} today={today} />
}
