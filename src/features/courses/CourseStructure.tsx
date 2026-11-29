import { useEffect, useState, type FormEvent } from 'react'
import { loadCourseSchedule, type CourseSchedule } from '@/data/course-schedule'
import type { AdssRepository, UpsertAssessmentInput, UpsertCourseInput } from '@/data/repositories'
import { formatModulesLabel, requireHseModules } from '@/domain/hse-modules'
import type { Assessment, Course } from '@/domain/types'
import { CourseDeadlines } from './CourseDeadlines'
import { WeightSumIndicator } from './WeightSumIndicator'
import { formatWeightPercent, sumWeightBps } from './weight-sum'
import { buttonClass, fieldClass, labelClass, secondaryButtonClass } from './ui'

export interface CourseStructureProps {
  repository: AdssRepository
  userId: string
  course: Course
  canEdit: boolean
  addingWork?: boolean
  onCourseUpdated?: (course: Course) => void
}

function emptyAssessmentDraft(): AssessmentDraft {
  return {
    title: '',
    weightPercent: '10',
    dueDate: '',
    module: '',
    isRequired: true,
    blockingMinScore: '',
    sourceNote: '',
    sourceUrl: '',
  }
}

interface AssessmentDraft {
  title: string
  weightPercent: string
  dueDate: string
  module: string
  isRequired: boolean
  blockingMinScore: string
  sourceNote: string
  sourceUrl: string
}

function parseModulesInput(raw: string): number[] {
  const values = raw
    .split(/[,\s]+/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map(Number)
  return requireHseModules(values)
}

function toOptionalNumber(raw: string): number | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  return Number(trimmed)
}

function percentToBps(raw: string): number {
  const value = Number(raw)
  if (!Number.isFinite(value)) throw new Error('Укажите вес в процентах')
  return Math.round(value * 100)
}

function draftToAssessmentInput(courseId: string, draft: AssessmentDraft): UpsertAssessmentInput {
  const moduleRaw = draft.module.trim()
  return {
    courseId,
    // MVP: flat formula only. Nested parentId support exists in the schema but is unused.
    parentId: null,
    title: draft.title.trim(),
    weightBps: percentToBps(draft.weightPercent),
    module: moduleRaw ? requireHseModules([Number(moduleRaw)])[0]! : null,
    isRequired: draft.isRequired,
    blockingMinScore: toOptionalNumber(draft.blockingMinScore),
    sourceNote: draft.sourceNote.trim() || null,
    sourceUrl: draft.sourceUrl.trim() || null,
  }
}

export function CourseStructure(props: CourseStructureProps) {
  return <CourseStructureView key={props.course.id} {...props} />
}

function CourseStructureView({
  repository,
  userId,
  course,
  canEdit,
  addingWork = false,
  onCourseUpdated,
}: CourseStructureProps) {
  const [schedule, setSchedule] = useState<CourseSchedule | null>(null)
  const assessments = schedule?.assessments
    .filter(item => item.parentId === null)
    .map(assessment => ({ assessment, dueDate: schedule.dueDateByAssessmentId.get(assessment.id) ?? null })) ?? null
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [writeMessage, setWriteMessage] = useState('')
  const [draft, setDraft] = useState(emptyAssessmentDraft)
  const [courseForm, setCourseForm] = useState({
    title: course.title,
    term: course.term,
    modules: course.modules.join(', '),
    teacherName: course.teacherName ?? '',
    passingScore: String(course.passingScore),
    gradingNote: course.gradingNote ?? '',
    sourceNote: course.sourceNote ?? '',
    sourceUrl: course.sourceUrl ?? '',
  })

  async function reload() {
    setError('')
    try {
      setSchedule(await loadCourseSchedule(repository, course.id, userId))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить работы и дедлайны')
    }
  }

  useEffect(() => {
    void reload()
  }, [repository, course.id])

  async function saveCourse(event: FormEvent) {
    event.preventDefault()
    if (!canEdit) return
    setWriteMessage('')
    setBusy(true)
    setError('')
    try {
      const patch: Partial<UpsertCourseInput> = {
        title: courseForm.title.trim(),
        term: courseForm.term.trim(),
        modules: parseModulesInput(courseForm.modules),
        teacherName: courseForm.teacherName.trim() || null,
        passingScore: Number(courseForm.passingScore),
        gradingSupported: true,
        gradingNote: courseForm.gradingNote.trim() || null,
        sourceNote: courseForm.sourceNote.trim() || null,
        sourceUrl: courseForm.sourceUrl.trim() || null,
      }
      const updated = await repository.updateCourse(userId, course.id, patch)
      setWriteMessage('Курс сохранён')
      onCourseUpdated?.(updated)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить курс')
    } finally {
      setBusy(false)
    }
  }

  async function addAssessment(event: FormEvent) {
    event.preventDefault()
    if (!canEdit) return
    setWriteMessage('')
    setBusy(true)
    setError('')
    try {
      const created = await repository.createAssessment(userId, draftToAssessmentInput(course.id, draft))
      const dueDate = draft.dueDate.trim() || null
      await repository.syncAssessmentPrimaryDueDate(userId, created.id, dueDate)
      setWriteMessage('Работа добавлена')
      setDraft(emptyAssessmentDraft())
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось добавить элемент контроля')
    } finally {
      setBusy(false)
    }
  }

  async function saveAssessment(
    assessment: Assessment,
    patch: Partial<UpsertAssessmentInput> & { dueDate?: string | null },
  ) {
    if (!canEdit) return
    setWriteMessage('')
    setBusy(true)
    setError('')
    try {
      const { dueDate, ...assessmentPatch } = patch
      if (Object.values(assessmentPatch).some((value) => value !== undefined)) {
        await repository.updateAssessment(userId, assessment.id, assessmentPatch)
      }
      if (dueDate !== undefined) {
        await repository.syncAssessmentPrimaryDueDate(userId, assessment.id, dueDate)
      }
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить элемент контроля')
    } finally {
      setBusy(false)
    }
  }

  const totalBps = assessments ? sumWeightBps(assessments.map((row) => row.assessment)) : 0
  const sourceUpdated = course.updatedAt
    ? new Date(course.updatedAt).toLocaleString('ru-RU', { timeZone: 'Europe/Moscow' })
    : null

  return (
    <section className="space-y-6" aria-label={`Курс ${course.title}`}>
      <header className="space-y-1">
        <h2 className="text-xl font-semibold tracking-tight">{canEdit ? 'Задания и дедлайны курса' : 'Дедлайны и правила оценивания'}</h2>
        <p className="text-sm text-slate-600">
          Общая структура курса · {formatModulesLabel(course.modules)}
          {sourceUpdated ? ` · обновлено ${sourceUpdated}` : null}
          {course.sourceNote ? ` · ${course.sourceNote}` : null}
          {course.sourceUrl ? (
            <>
              {' · '}
              <a className="underline" href={course.sourceUrl} target="_blank" rel="noreferrer">
                источник
              </a>
            </>
          ) : null}
        </p>
      </header>

      {writeMessage && <p role="status" className="text-sm text-emerald-800">{writeMessage}</p>}
      {error && (
        <p role="alert" className="text-red-700">
          {error}
          <button type="button" className="ml-2 underline" disabled={busy} onClick={() => void reload()}>Обновить данные</button>
        </p>
      )}

      {schedule && <CourseDeadlines courseId={course.id} userId={userId} repository={repository}
        schedule={schedule} canEdit={canEdit} busy={busy} setBusy={setBusy} reload={reload} />}

      <div className="space-y-3">
        <h3 className="text-lg font-semibold">Элементы контроля</h3>
        <p className="text-sm text-slate-600">
          В столбце «Срок» показана дата, которую использует планировщик.
        </p>
        {assessments === null ? (
          !error && <p role="status" className="text-slate-600">Загрузка…</p>
        ) : (
          <>
            <WeightSumIndicator totalBps={totalBps} />
            {assessments.length === 0 ? (
              <p className="text-slate-600">Пока нет элементов контроля.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-600">
                      <th className="px-2 py-2 font-medium">Название</th>
                      <th className="px-2 py-2 font-medium">Вес</th>
                      <th className="px-2 py-2 font-medium">Модуль</th>
                      <th className="px-2 py-2 font-medium">Срок</th>
                      <th className="px-2 py-2 font-medium">Обязат.</th>
                      <th className="px-2 py-2 font-medium">Блок. мин.</th>
                      {canEdit && <th className="px-2 py-2 font-medium">Действия</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {assessments.map(({ assessment, dueDate }) => (
                      <AssessmentRow
                        key={assessment.id}
                        assessment={assessment}
                        dueDate={dueDate}
                        canEdit={canEdit}
                        busy={busy}
                        onSave={(patch) => void saveAssessment(assessment, patch)}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>

      {canEdit && (
        <details open={addingWork} className="rounded-md border border-slate-300 bg-white p-3">
          <summary className="cursor-pointer font-semibold">Добавить работу</summary>
          <form className="grid gap-3 rounded-md border border-slate-200 p-4 md:grid-cols-2" onSubmit={(e) => void addAssessment(e)}>
            <label className={labelClass}>
              Название
              <input
                className={fieldClass}
                autoFocus={addingWork}
                value={draft.title}
                disabled={busy}
                onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
                required
              />
            </label>
            <label className={labelClass}>
              Вес, %
              <input
                className={fieldClass}
                type="number"
                min={0}
                max={100}
                step="any"
                value={draft.weightPercent}
                disabled={busy}
                onChange={(e) => setDraft((d) => ({ ...d, weightPercent: e.target.value }))}
                required
              />
            </label>
            <label className={labelClass}>
              Срок (ГГГГ-ММ-ДД)
              <input
                className={fieldClass}
                type="date"
                value={draft.dueDate}
                disabled={busy}
                onChange={(e) => setDraft((d) => ({ ...d, dueDate: e.target.value }))}
              />
            </label>
            <details className="md:col-span-2">
              <summary className="cursor-pointer py-2">Модуль, требования и источники</summary>
              <div className="grid gap-3 md:grid-cols-2">
                <label className={labelClass}>
                  Модуль (1–4, пусто = текущий/непрерывный)
                  <input
                    className={fieldClass}
                    type="number"
                    min={1}
                    max={4}
                    step={1}
                    value={draft.module}
                    disabled={busy}
                    onChange={(e) => setDraft((d) => ({ ...d, module: e.target.value }))}
                  />
                </label>
                <label className={labelClass}>
                  Блокирующий минимум
                  <input
                    className={fieldClass}
                    type="number"
                    min={0}
                    max={10}
                    step="any"
                    value={draft.blockingMinScore}
                    disabled={busy}
                    onChange={(e) => setDraft((d) => ({ ...d, blockingMinScore: e.target.value }))}
                  />
                </label>
                <label className={`${labelClass} flex items-center gap-2 pt-6`}>
                  <input
                    type="checkbox"
                    checked={draft.isRequired}
                    disabled={busy}
                    onChange={(e) => setDraft((d) => ({ ...d, isRequired: e.target.checked }))}
                  />
                  Обязательный элемент
                </label>
                <label className={labelClass}>
                  Источник (заметка)
                  <input
                    className={fieldClass}
                    value={draft.sourceNote}
                    disabled={busy}
                    onChange={(e) => setDraft((d) => ({ ...d, sourceNote: e.target.value }))}
                  />
                </label>
                <label className={labelClass}>
                  Источник (URL)
                  <input
                    className={fieldClass}
                    type="url"
                    value={draft.sourceUrl}
                    disabled={busy}
                    onChange={(e) => setDraft((d) => ({ ...d, sourceUrl: e.target.value }))}
                  />
                </label>
              </div>
            </details>
            <div className="md:col-span-2">
              <button className={buttonClass} disabled={busy}>
                Добавить
              </button>
            </div>
          </form>
        </details>
      )}

      <details className="border-t border-slate-200 pt-3">
        <summary className="cursor-pointer py-2 font-medium">Параметры и источники курса</summary>
        <form className="grid gap-3 md:grid-cols-2" onSubmit={(e) => void saveCourse(e)}>
          <label className={labelClass}>
            Название
            <input
              className={fieldClass}
              value={courseForm.title}
              disabled={!canEdit || busy}
              onChange={(e) => setCourseForm((c) => ({ ...c, title: e.target.value }))}
              required
            />
          </label>
          <label className={labelClass}>
            Период
            <input
              className={fieldClass}
              value={courseForm.term}
              disabled={!canEdit || busy}
              onChange={(e) => setCourseForm((c) => ({ ...c, term: e.target.value }))}
              required
            />
          </label>
          <label className={labelClass}>
            Модули (1–4, через запятую)
            <input
              className={fieldClass}
              value={courseForm.modules}
              placeholder="1, 2"
              disabled={!canEdit || busy}
              onChange={(e) => setCourseForm((c) => ({ ...c, modules: e.target.value }))}
            />
          </label>
          <label className={labelClass}>
            Преподаватель
            <input
              className={fieldClass}
              value={courseForm.teacherName}
              disabled={!canEdit || busy}
              onChange={(e) => setCourseForm((c) => ({ ...c, teacherName: e.target.value }))}
            />
          </label>
          <label className={labelClass}>
            Проходной балл (0–10)
            <input
              className={fieldClass}
              type="number"
              min={0}
              max={10}
              step="any"
              value={courseForm.passingScore}
              disabled={!canEdit || busy}
              onChange={(e) => setCourseForm((c) => ({ ...c, passingScore: e.target.value }))}
              required
            />
          </label>
          <label className={`${labelClass} md:col-span-2`}>
            Заметка о правилах
            <textarea
              className={fieldClass}
              rows={2}
              value={courseForm.gradingNote}
              disabled={!canEdit || busy}
              onChange={(e) => setCourseForm((c) => ({ ...c, gradingNote: e.target.value }))}
            />
          </label>
          <label className={labelClass}>
            Источник (заметка)
            <input
              className={fieldClass}
              value={courseForm.sourceNote}
              disabled={!canEdit || busy}
              onChange={(e) => setCourseForm((c) => ({ ...c, sourceNote: e.target.value }))}
            />
          </label>
          <label className={labelClass}>
            Источник (URL)
            <input
              className={fieldClass}
              type="url"
              placeholder="https://"
              value={courseForm.sourceUrl}
              disabled={!canEdit || busy}
              onChange={(e) => setCourseForm((c) => ({ ...c, sourceUrl: e.target.value }))}
            />
          </label>
          {canEdit && (
            <div className="md:col-span-2">
              <button className={buttonClass} disabled={busy}>
                Сохранить курс
              </button>
            </div>
          )}
        </form>
      </details>
    </section>
  )
}

function AssessmentRow({
  assessment,
  dueDate: linkedDueDate,
  canEdit,
  busy,
  onSave,
}: {
  assessment: Assessment
  dueDate: string | null
  canEdit: boolean
  busy: boolean
  onSave: (patch: Partial<UpsertAssessmentInput> & { dueDate?: string | null }) => void
}) {
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState(assessment.title)
  const [weightPercent, setWeightPercent] = useState(String(assessment.weightBps / 100))
  const [dueDate, setDueDate] = useState(linkedDueDate ?? '')
  const [module, setModule] = useState(assessment.module === null ? '' : String(assessment.module))
  const [isRequired, setIsRequired] = useState(assessment.isRequired)
  const [blockingMinScore, setBlockingMinScore] = useState(
    assessment.blockingMinScore === null ? '' : String(assessment.blockingMinScore),
  )

  useEffect(() => {
    setTitle(assessment.title)
    setWeightPercent(String(assessment.weightBps / 100))
    setDueDate(linkedDueDate ?? '')
    setModule(assessment.module === null ? '' : String(assessment.module))
    setIsRequired(assessment.isRequired)
    setBlockingMinScore(assessment.blockingMinScore === null ? '' : String(assessment.blockingMinScore))
    setEditing(false)
  }, [assessment, linkedDueDate])

  if (!canEdit || !editing) {
    return (
      <tr className="border-b border-slate-100 align-top">
        <td className="px-2 py-2 font-medium">{assessment.title}</td>
        <td className="px-2 py-2">{formatWeightPercent(assessment.weightBps)}</td>
        <td className="px-2 py-2">{assessment.module ?? '—'}</td>
        <td className="px-2 py-2">{linkedDueDate ?? '—'}</td>
        <td className="px-2 py-2">{assessment.isRequired ? 'да' : 'нет'}</td>
        <td className="px-2 py-2">{assessment.blockingMinScore ?? '—'}</td>
        {canEdit && (
          <td className="px-2 py-2">
            <button
              type="button"
              className={secondaryButtonClass}
              disabled={busy}
              onClick={() => setEditing(true)}
            >
              Изменить
            </button>
          </td>
        )}
      </tr>
    )
  }

  return (
    <tr className="border-b border-slate-100 align-top bg-slate-50">
      <td className="px-2 py-2">
        <input className={fieldClass} value={title} disabled={busy} onChange={(e) => setTitle(e.target.value)} />
      </td>
      <td className="px-2 py-2">
        <input
          className={fieldClass}
          type="number"
          min={0}
          max={100}
          step="any"
          value={weightPercent}
          disabled={busy}
          onChange={(e) => setWeightPercent(e.target.value)}
        />
      </td>
      <td className="px-2 py-2">
        <input
          className={fieldClass}
          type="number"
          min={1}
          max={4}
          step={1}
          value={module}
          disabled={busy}
          onChange={(e) => setModule(e.target.value)}
        />
      </td>
      <td className="px-2 py-2">
        <input
          className={fieldClass}
          type="date"
          value={dueDate}
          disabled={busy}
          onChange={(e) => setDueDate(e.target.value)}
        />
      </td>
      <td className="px-2 py-2">
        <input
          type="checkbox"
          checked={isRequired}
          disabled={busy}
          onChange={(e) => setIsRequired(e.target.checked)}
        />
      </td>
      <td className="px-2 py-2">
        <input
          className={fieldClass}
          type="number"
          min={0}
          max={10}
          step="any"
          value={blockingMinScore}
          disabled={busy}
          onChange={(e) => setBlockingMinScore(e.target.value)}
        />
      </td>
      <td className="px-2 py-2">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={buttonClass}
            disabled={busy}
            onClick={() => {
              onSave({
                title: title.trim(),
                weightBps: percentToBps(weightPercent),
                dueDate: (dueDate || null) === linkedDueDate ? undefined : dueDate || null,
                module: module.trim() ? requireHseModules([Number(module)])[0]! : null,
                isRequired,
                blockingMinScore: toOptionalNumber(blockingMinScore),
              })
            }}
          >
            Сохранить
          </button>
          <button
            type="button"
            className={secondaryButtonClass}
            disabled={busy}
            onClick={() => setEditing(false)}
          >
            Отмена
          </button>
        </div>
      </td>
    </tr>
  )
}
