import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import type { AdssRepository } from '@/data/repositories'
import type { DeadlineAudience } from '@/domain/types'
import type { TodayCourseOption } from './load-today-deadlines'

const audienceLabels: Record<DeadlineAudience, string> = {
  user: 'Только мне',
  group: 'Всей группе',
  cohort: 'Весь поток',
}

const fieldClass = 'w-full rounded-md border border-slate-300 px-3 py-2'
const buttonClass =
  'rounded-md bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm disabled:opacity-50'
const secondaryButtonClass =
  'rounded-md border border-slate-300 bg-white px-3 py-2 text-slate-900 disabled:opacity-50'
const labelClass = 'block space-y-1 text-sm text-slate-700'

interface Props {
  repository: AdssRepository
  userId: string
  courses: TodayCourseOption[]
  preferredGroupId?: string | null
  onCreated: () => void | Promise<void>
}

export function TodayAddDeadline({
  repository,
  userId,
  courses,
  preferredGroupId = null,
  onCreated,
}: Props) {
  const headingId = useId()
  const courseIdField = useId()
  const audienceId = useId()
  const titleInput = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [courseId, setCourseId] = useState('')
  const [audience, setAudience] = useState<DeadlineAudience>('user')
  const [title, setTitle] = useState('')
  const [dueDate, setDueDate] = useState('')

  const selected = courses.find((course) => course.id === courseId) ?? null
  const canEdit = selected?.canEdit ?? false

  useEffect(() => {
    if (!open) return
    titleInput.current?.focus()
  }, [open])

  function pickDefaultCourseId() {
    if (courses.length === 0) return ''
    const preferred = preferredGroupId
      ? courses.find((course) => course.groupId === preferredGroupId)
      : null
    return preferred?.id ?? courses[0]!.id
  }

  function openForm() {
    const nextCourseId = pickDefaultCourseId()
    const next = courses.find((course) => course.id === nextCourseId)
    setCourseId(nextCourseId)
    setAudience(next?.canEdit ? 'group' : 'user')
    setTitle('')
    setDueDate('')
    setError('')
    setOpen(true)
  }

  function closeForm() {
    setOpen(false)
    setError('')
  }

  function onCourseChange(nextCourseId: string) {
    setCourseId(nextCourseId)
    const next = courses.find((course) => course.id === nextCourseId)
    setAudience(next?.canEdit ? 'group' : 'user')
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const trimmed = title.trim()
    if (!trimmed) {
      setError('Укажите название дедлайна.')
      return
    }
    if (!courseId) {
      setError('Выберите курс.')
      return
    }
    if (!dueDate) {
      setError('Укажите дату сдачи.')
      return
    }
    setBusy(true)
    setError('')
    try {
      await repository.createDeadline(userId, {
        courseId,
        audience: canEdit ? audience : 'user',
        title: trimmed,
        dueDate,
      })
      setOpen(false)
      await onCreated()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить дедлайн. Повторите попытку.')
    } finally {
      setBusy(false)
    }
  }

  if (courses.length === 0) return null

  return (
    <div className="space-y-3">
      {!open ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
          <p className="text-sm text-slate-700">Добавьте срок прямо отсюда — без перехода в курс.</p>
          <button type="button" className={buttonClass} onClick={openForm}>
            Добавить дедлайн
          </button>
        </div>
      ) : null}

      {open ? (
        <section
          aria-labelledby={headingId}
          className="space-y-4 rounded-lg border border-slate-300 bg-white p-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <h2 id={headingId} className="font-semibold">
              Новый дедлайн
            </h2>
            <button
              type="button"
              className="text-sm text-slate-700 underline"
              disabled={busy}
              onClick={closeForm}
            >
              Закрыть форму
            </button>
          </div>
          <form onSubmit={(event) => void save(event)}>
            <fieldset disabled={busy} className="grid min-w-0 gap-3 sm:grid-cols-2">
              <div className={`${labelClass} sm:col-span-2`}>
                <label htmlFor={courseIdField}>Курс</label>
                <select
                  id={courseIdField}
                  className={fieldClass}
                  required
                  value={courseId}
                  onChange={(event) => onCourseChange(event.target.value)}
                >
                  {courses.map((course) => (
                    <option key={course.id} value={course.id}>
                      {course.title} · {course.groupName}
                    </option>
                  ))}
                </select>
              </div>
              {canEdit ? (
                <div className={`${labelClass} sm:col-span-2`}>
                  <label htmlFor={audienceId}>Кому виден дедлайн</label>
                  <select
                    id={audienceId}
                    className={fieldClass}
                    value={audience}
                    onChange={(event) => setAudience(event.target.value as DeadlineAudience)}
                  >
                    {Object.entries(audienceLabels).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                  {audience === 'cohort' ? (
                    <p className="text-slate-600">Срок появится у участников потока этой группы.</p>
                  ) : null}
                </div>
              ) : (
                <p className="text-sm text-slate-600 sm:col-span-2">{audienceLabels.user}</p>
              )}
              <label className={labelClass}>
                Название дедлайна
                <input
                  ref={titleInput}
                  className={fieldClass}
                  required
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                />
              </label>
              <label className={labelClass}>
                Дата сдачи
                <input
                  className={fieldClass}
                  type="date"
                  required
                  value={dueDate}
                  onChange={(event) => setDueDate(event.target.value)}
                />
              </label>
              <div className="flex flex-wrap gap-2 sm:col-span-2">
                <button type="submit" className={buttonClass}>
                  Сохранить дедлайн
                </button>
                <button type="button" className={secondaryButtonClass} disabled={busy} onClick={closeForm}>
                  Отмена
                </button>
              </div>
            </fieldset>
          </form>
          {error ? (
            <p role="alert" className="text-sm text-red-800">
              {error}
            </p>
          ) : null}
        </section>
      ) : null}
    </div>
  )
}
