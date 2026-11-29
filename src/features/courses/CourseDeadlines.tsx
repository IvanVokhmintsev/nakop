import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import type { CourseSchedule } from '@/data/course-schedule'
import type { AdssRepository } from '@/data/repositories'
import { APP_TIMEZONE } from '@/domain/scheduling'
import type { AssessmentDeadlineRole, Deadline, DeadlineAudience } from '@/domain/types'
import { httpUrlSchema } from '@/domain/validation'
import { buttonClass, fieldClass, labelClass, secondaryButtonClass } from './ui'

const roles: Record<AssessmentDeadlineRole, string> = {
  primary: 'Основной',
  soft: 'Мягкий',
  info: 'Информационный',
}

const audienceLabels: Record<DeadlineAudience, string> = {
  user: 'Только мне',
  group: 'Всей группе',
  cohort: 'Весь поток',
}

const dateFormat = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric', month: 'long', year: 'numeric', timeZone: APP_TIMEZONE,
})

const emptyDraft = { title: '', dueDate: '', sourceNote: '', sourceUrl: '' }

interface Props {
  courseId: string
  userId: string
  repository: AdssRepository
  schedule: CourseSchedule
  canEdit: boolean
  busy: boolean
  setBusy: (busy: boolean) => void
  reload: () => Promise<void>
}

export function CourseDeadlines({ courseId, userId, repository, schedule, canEdit, busy, setBusy, reload }: Props) {
  const headingId = useId()
  const workSelectId = useId()
  const roleSelectId = useId()
  const audienceId = useId()
  const [editor, setEditor] = useState<{ deadlineId: string | null } | null>(null)
  const titleInput = useRef<HTMLInputElement>(null)
  const formOpen = editor !== null
  const [audience, setAudience] = useState<DeadlineAudience>(canEdit ? 'group' : 'user')
  const [draft, setDraft] = useState(emptyDraft)
  const [workId, setWorkId] = useState('')
  const [role, setRole] = useState<AssessmentDeadlineRole>('primary')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const works = schedule.assessments.filter(item => item.parentId === null)
  const titlesById = new Map(works.map(work => [work.id, work.title]))
  const currentLink = schedule.links.find(link => link.deadlineId === editor?.deadlineId && link.assessmentId === workId)
  const replacesPrimary = schedule.links.some(link =>
    link.assessmentId === workId && link.role === 'primary' && link.deadlineId !== editor?.deadlineId,
  )

  useEffect(() => {
    if (formOpen) titleInput.current?.focus()
  }, [formOpen])

  function open(deadline?: Deadline) {
    setEditor({ deadlineId: deadline?.id ?? null })
    setAudience(deadline?.audience ?? (canEdit ? 'group' : 'user'))
    setDraft(deadline ? {
      title: deadline.title, dueDate: deadline.dueDate,
      sourceNote: deadline.sourceNote ?? '', sourceUrl: deadline.sourceUrl ?? '',
    } : emptyDraft)
    setWorkId('')
    setRole('primary')
    setConfirmDelete(false)
    setNotice('')
    setError('')
  }

  async function mutate(operation: () => Promise<void>, success: string) {
    if (busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await operation()
      setNotice(success)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить изменение. Повторите попытку.')
    } finally {
      await reload()
      setBusy(false)
    }
  }

  function saveDeadline(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const title = draft.title.trim()
    if (!title) {
      setError('Укажите название дедлайна.')
      return
    }
    const sourceUrl = draft.sourceUrl.trim()
    if (sourceUrl && !httpUrlSchema.safeParse(sourceUrl).success) {
      setError('Укажите ссылку на источник, начинающуюся с https:// или http://.')
      return
    }
    const fields = {
      title, dueDate: draft.dueDate, sourceNote: draft.sourceNote.trim() || null, sourceUrl: sourceUrl || null,
    }
    void mutate(async () => {
      const saved = editor?.deadlineId
        ? await repository.updateDeadline(userId, editor.deadlineId, fields)
        : await repository.createDeadline(userId, { courseId, audience, ...fields })
      setEditor({ deadlineId: saved.id })
      setConfirmDelete(false)
    }, 'Дедлайн сохранён')
  }

  function selectWork(id: string) {
    setWorkId(id)
    setRole(schedule.links.find(link =>
      link.deadlineId === editor?.deadlineId && link.assessmentId === id,
    )?.role ?? 'primary')
  }

  return (
    <section aria-labelledby={headingId} className="space-y-3 border-t border-slate-200 pt-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 id={headingId} className="text-lg font-semibold">Дедлайны курса</h3>
        {editor === null && <button type="button" className={buttonClass} disabled={busy}
          onClick={() => open()}>{canEdit ? 'Добавить дедлайн' : 'Добавить личный дедлайн'}</button>}
      </div>
      {editor && (
        <div className="space-y-5 rounded-lg border border-slate-300 bg-white p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <h4 className="font-semibold">{editor.deadlineId ? 'Редактирование дедлайна' : 'Новый дедлайн'}</h4>
            <button type="button" className="text-sm text-slate-700 underline" disabled={busy} onClick={() => {
              setEditor(null)
              setError('')
            }}>Закрыть форму</button>
          </div>
          <form onSubmit={saveDeadline}>
            <fieldset disabled={busy} className="grid min-w-0 gap-3 sm:grid-cols-2">
              {canEdit && !editor.deadlineId ? (
                <div className={`${labelClass} sm:col-span-2`}>
                  <label htmlFor={audienceId}>Кому виден дедлайн</label>
                  <select id={audienceId} className={fieldClass} value={audience}
                    onChange={event => setAudience(event.target.value as DeadlineAudience)}>
                    {Object.entries(audienceLabels).map(([value, label]) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </select>
                  {audience === 'cohort' && <p className="text-slate-600">
                    Срок появится в календаре участников потока этой группы.
                  </p>}
                </div>
              ) : (
                <p className="text-sm text-slate-600 sm:col-span-2">{audienceLabels[audience]}</p>
              )}
              <label className={labelClass}>Название дедлайна
                <input ref={titleInput} className={fieldClass} required value={draft.title} onChange={event => setDraft({ ...draft, title: event.target.value })} />
              </label>
              <label className={labelClass}>Дата сдачи
                <input className={fieldClass} type="date" required value={draft.dueDate} onChange={event => setDraft({ ...draft, dueDate: event.target.value })} />
              </label>
              <label className={`${labelClass} sm:col-span-2`}>Описание
                <textarea className={fieldClass} rows={2} value={draft.sourceNote} onChange={event => setDraft({ ...draft, sourceNote: event.target.value })} />
              </label>
              <label className={`${labelClass} sm:col-span-2`}>Ссылка на источник
                <input className={fieldClass} type="url" value={draft.sourceUrl} onChange={event => setDraft({ ...draft, sourceUrl: event.target.value })} />
              </label>
              <div><button type="submit" className={buttonClass}>Сохранить дедлайн</button></div>
            </fieldset>
          </form>
          {editor.deadlineId && (
            <>
              {audience === 'group' && (works.length > 0 ? (
                <form className="border-t border-slate-200 pt-4" onSubmit={event => {
                  event.preventDefault()
                  const deadlineId = editor.deadlineId
                  if (!deadlineId || !workId) return
                  void mutate(async () => {
                    await repository.linkAssessmentDeadline(userId, workId, deadlineId, role)
                  }, 'Связь сохранена')
                }}>
                  <fieldset disabled={busy} className="grid min-w-0 gap-3 sm:grid-cols-2">
                    <legend className="mb-2 font-semibold">Связать с работой</legend>
                    <div className={labelClass}>
                      <label htmlFor={workSelectId}>Работа</label>
                      <select id={workSelectId} className={fieldClass} required value={workId} onChange={event => selectWork(event.target.value)}>
                        <option value="">Выберите работу</option>
                        {works.map(work => <option key={work.id} value={work.id}>{work.title}</option>)}
                      </select>
                    </div>
                    <div className={labelClass}>
                      <label htmlFor={roleSelectId}>Тип срока</label>
                      <select id={roleSelectId} className={fieldClass} value={role} onChange={event => setRole(event.target.value as AssessmentDeadlineRole)}>
                        {Object.entries(roles).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                      </select>
                    </div>
                    <p className="text-sm text-slate-600 sm:col-span-2">
                      План использует основной срок. Если основного нет, берёт ближайшую связанную дату.
                      {role === 'primary' && replacesPrimary && ' При сохранении эта дата заменит текущий основной срок выбранной работы.'}
                    </p>
                    <div className="flex flex-wrap gap-2 sm:col-span-2">
                      <button type="submit" className={buttonClass} disabled={!workId}>Сохранить связь</button>
                      {currentLink && <button type="button" className={secondaryButtonClass} onClick={() => {
                        void mutate(() => repository.unlinkAssessmentDeadline(userId, workId, currentLink.deadlineId), 'Связь удалена')
                      }}>Убрать связь</button>}
                    </div>
                  </fieldset>
                </form>
              ) : <p className="text-sm text-slate-600">Добавьте работу курса, чтобы связать её с дедлайном.</p>)}
              {confirmDelete ? (
                <div className="space-y-2 border-t border-slate-200 pt-3">
                  <p className="text-sm">Срок и его связи будут удалены. Работы останутся в курсе.</p>
                  <div className="flex flex-wrap gap-3">
                    <button type="button" disabled={busy} className="rounded-md bg-red-800 px-3 py-2 text-white disabled:opacity-50"
                      onClick={() => {
                        const deadlineId = editor.deadlineId!
                        void mutate(async () => {
                          await repository.deleteDeadline(userId, deadlineId)
                          setEditor(null)
                        }, 'Дедлайн удалён')
                      }}>Подтвердить удаление</button>
                    <button type="button" disabled={busy} className={secondaryButtonClass}
                      onClick={() => setConfirmDelete(false)}>Отмена</button>
                  </div>
                </div>
              ) : <button type="button" disabled={busy} className="text-sm text-red-800 underline"
                onClick={() => setConfirmDelete(true)}>Удалить дедлайн</button>}
            </>
          )}
        </div>
      )}
      {schedule.deadlines.length === 0 ? <p className="text-sm text-slate-600">Дедлайнов пока нет.</p> : (
        <ul className="divide-y divide-slate-200 border-y border-slate-200">
          {schedule.deadlines.map(deadline => {
            const source = httpUrlSchema.safeParse(deadline.sourceUrl)
            const linked = schedule.links.flatMap(link => {
              const title = titlesById.get(link.assessmentId)
              return link.deadlineId === deadline.id && title ? [{ ...link, title }] : []
            })
            const editable = deadline.audience === 'user' ? deadline.audienceUserId === userId : canEdit
            return (
              <li key={deadline.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                <div className="min-w-0 break-words">
                  <h4 className="font-semibold">{deadline.title}</h4>
                  <time dateTime={deadline.dueDate} className="block text-sm text-slate-600">
                    {dateFormat.format(new Date(deadline.dueDate + 'T00:00:00Z'))}
                  </time>
                  {deadline.audience !== 'group' && <p className="text-sm font-medium text-indigo-800">{audienceLabels[deadline.audience]}</p>}
                  {deadline.sourceNote && <p className="mt-1 whitespace-pre-wrap text-sm">{deadline.sourceNote}</p>}
                  {source.success && <a href={source.data} target="_blank" rel="noreferrer"
                    className="text-sm text-indigo-800 underline">Источник</a>}
                  {linked.length > 0 ? (
                    <ul className="mt-1 space-y-1 text-sm text-slate-700">
                      {linked.map(item => <li key={item.assessmentId}>{item.title} · {roles[item.role]}</li>)}
                    </ul>
                  ) : deadline.audience === 'group' && <p className="mt-1 text-sm text-slate-600">Без привязки к работе</p>}
                </div>
                {editor === null && editable && <button type="button" className={secondaryButtonClass} disabled={busy}
                  aria-label={`Изменить дедлайн «${deadline.title}»`} onClick={() => open(deadline)}>Изменить</button>}
              </li>
            )
          })}
        </ul>
      )}
      {notice && <p role="status" className="text-sm text-emerald-800">{notice}</p>}
      {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
    </section>
  )
}
