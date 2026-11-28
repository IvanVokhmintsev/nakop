import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import type { AdssRepository } from '@/data/repositories'
import { buildStudyPlan } from '@/domain/priority-engine'
import { APP_TIMEZONE, moscowDateString } from '@/domain/scheduling'
import type { DayAllocation, RankedTask, StudyPlan } from '@/domain/types'
import { availableMinutesSchema } from '@/domain/validation'
import { loadPlannerData } from './planner-data'

interface PlannerProps {
  repo: AdssRepository
  userId: string
  groupId: string
  today?: string
}

const dateFormat = new Intl.DateTimeFormat('ru-RU', {
  timeZone: APP_TIMEZONE,
  weekday: 'short',
  day: 'numeric',
  month: 'long',
})
const rateFormat = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 })
const headingClass = 'text-lg font-semibold'
const buttonClass = 'rounded-md border border-slate-300 px-3 py-1.5 font-medium hover:bg-slate-50 disabled:opacity-50'

const effortLabels = {
  personal_remaining: 'Личное оставшееся время',
  personal_override: 'Личная оценка времени',
  editor: 'Оценка редактора',
  unknown: 'Время не указано',
}

function dayLabel(date: string) {
  return dateFormat.format(new Date(`${date}T00:00:00Z`))
}

function CapacityField({ day, today, onSave }: {
  day: DayAllocation
  today: boolean
  onSave: (date: string, minutes: number) => Promise<void>
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const persisted = day.availableMinutes?.toString() ?? ''
  const input = draft ?? persisted
  const changed = input !== persisted
  const errorId = `capacity-error-${day.date}`

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = availableMinutesSchema.safeParse(input.trim() === '' ? NaN : Number(input))
    if (!value.success) {
      setError('Введите целое число от 0 до 1440.')
      return
    }
    setSaving(true)
    setError('')
    try {
      await onSave(day.date, value.data)
      setDraft(null)
      setSaved(true)
    } catch {
      setError('Не удалось сохранить время. Попробуйте ещё раз.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="border-b border-slate-200 py-3 last:border-0" onSubmit={(event) => void submit(event)}>
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-28 grow text-sm font-medium">
          <span className="block capitalize">{today ? 'Сегодня · ' : ''}{dayLabel(day.date)}</span>
          <span className="mt-1 block text-xs font-normal text-slate-600">
            {day.availableMinutes === null ? 'Доступность неизвестна' : `Сохранено ${day.availableMinutes} мин`}
          </span>
          <input
            className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-1.5"
            type="number"
            inputMode="numeric"
            min={0}
            max={1440}
            step={1}
            placeholder="Минуты"
            value={input}
            disabled={saving}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : undefined}
            onChange={(event) => {
              setDraft(event.target.value)
              setSaved(false)
              setError('')
            }}
          />
        </label>
        <button type="submit" className={buttonClass} disabled={!changed || saving}>
          {saving ? 'Сохраняем…' : 'Сохранить'}
        </button>
      </div>
      {error && <p id={errorId} role="alert" className="mt-1 text-sm text-red-700">{error}</p>}
      {saved && <p role="status" className="mt-1 text-sm text-emerald-800">Время сохранено. План обновлён.</p>}
    </form>
  )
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
                {reasons.slice(0, 3).map((reason) => <li key={reason}>{reason}</li>)}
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

function Schedule({ plan }: { plan: StudyPlan }) {
  const today = plan.todayRecommendation?.task
  return (
    <div className="min-w-0 space-y-6">
      <section className="space-y-2">
        <h2 className={headingClass}>Что делать сегодня</h2>
        {today ? (
          <p className="break-words rounded-md bg-indigo-50 px-4 py-3 text-indigo-950">
            Начните с задания «{today.title}» по курсу «{today.courseTitle}».
            {' '}На сегодня запланировано {plan.schedule[0]?.items[0]?.minutes} мин.
          </p>
        ) : <p className="text-sm text-slate-600">На сегодня нет запланированной работы.</p>}
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-600">
          {plan.explanations.map((message, index) => <li key={index}>{message}</li>)}
        </ul>
      </section>

      <section className="space-y-2">
        <h2 className={headingClass}>План по дням</h2>
        <ol className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
          {plan.schedule.map((day) => (
            <li key={day.date} className="break-words px-4 py-3">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                <h3 className="font-semibold capitalize">{dayLabel(day.date)}</h3>
                <p className="text-sm text-slate-600">
                  {day.availableMinutes === null
                    ? 'Доступность неизвестна'
                    : `${day.usedMinutes} из ${day.availableMinutes} мин`}
                </p>
              </div>
              {day.items.length > 0 && (
                <ul className="mt-2 space-y-1 text-sm">
                  {day.items.map((item) => (
                    <li key={item.taskId} className="flex justify-between gap-2">
                      <span className="min-w-0">{item.title} <span className="text-slate-500">· {item.courseTitle}</span></span>
                      <span className="shrink-0">{item.minutes} мин</span>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ol>
      </section>

      {plan.conflicts.length > 0 && (
        <section className="space-y-2">
          <h2 className={headingClass}>Конфликты сроков</h2>
          <ul className="space-y-2 break-words rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-amber-950">
            {plan.conflicts.map((conflict) => <li key={conflict.taskId}>{conflict.message}</li>)}
          </ul>
        </section>
      )}
      <TaskList title="Нужно уточнить данные" items={plan.needsClarification} />
      <TaskList title="Просроченные задания" items={plan.overdue} />
      <TaskList title="Готово к сдаче" items={plan.accepted.filter(({ task }) => task.remainingMinutes === 0)} />
      <TaskList title="Академический приоритет" items={plan.ranked.filter(({ task }) => task.remainingMinutes !== 0)} showRank />
      <TaskList title="Задания после горизонта" items={plan.backlog} />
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

  async function saveCapacity(date: string, minutes: number) {
    const saved = await repo.upsertCapacity(userId, date, minutes)
    setData((current) => current && {
      ...current,
      capacityByDate: { ...current.capacityByDate, [saved.date]: saved.availableMinutes },
    })
  }

  const plan = data && buildStudyPlan({ ...data, today })

  return (
    <section className="mx-auto max-w-5xl px-4 py-8">
      <h1 className="text-3xl font-semibold tracking-tight">Учебный план</h1>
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
        <div className="mt-6 grid gap-8 md:grid-cols-[minmax(220px,1fr)_minmax(0,2fr)]">
          <section className="min-w-0 self-start rounded-lg border border-slate-200 bg-white px-4 py-3">
            <h2 className={headingClass}>Моё время на учёбу</h2>
            <p className="mt-1 text-sm text-slate-600">Ближайшие 7 дней по Москве. Введите 0, если времени нет.</p>
            {plan.schedule.map((day) => (
              <CapacityField key={day.date} day={day} today={day.date === today} onSave={saveCapacity} />
            ))}
          </section>
          <Schedule plan={plan} />
        </div>
      )}
    </section>
  )
}

export function Planner({ today = moscowDateString(), ...props }: PlannerProps) {
  return <GroupPlanner key={JSON.stringify([props.userId, props.groupId, today])} {...props} today={today} />
}
