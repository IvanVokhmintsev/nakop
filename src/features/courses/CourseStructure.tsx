import { Fragment, useEffect, useState, type FormEvent } from 'react'
import type { AdssRepository, UpsertAssessmentInput, UpsertCourseInput } from '@/data/repositories'
import { childrenOf, topLevelAssessments } from '@/domain/assessment-tree'
import type { Assessment, Course } from '@/domain/types'
import { WeightSumIndicator } from './WeightSumIndicator'
import { formatWeightPercent, sumWeightBps } from './weight-sum'
import { buttonClass, fieldClass, labelClass, secondaryButtonClass } from './ui'

export interface CourseStructureProps {
  repository: AdssRepository
  userId: string
  course: Course
  canEdit: boolean
  onCourseUpdated?: (course: Course) => void
}

function emptyAssessmentDraft(parentId: string | null = null): AssessmentDraft {
  return {
    parentId,
    title: '',
    weightPercent: parentId ? '25' : '10',
    dueDate: '',
    isRequired: true,
    blockingMinScore: '',
    defaultEffortMinutes: '',
    sourceNote: '',
    sourceUrl: '',
  }
}

interface AssessmentDraft {
  parentId: string | null
  title: string
  weightPercent: string
  dueDate: string
  isRequired: boolean
  blockingMinScore: string
  defaultEffortMinutes: string
  sourceNote: string
  sourceUrl: string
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
  return {
    courseId,
    parentId: draft.parentId,
    title: draft.title.trim(),
    weightBps: percentToBps(draft.weightPercent),
    dueDate: draft.dueDate.trim() || null,
    isRequired: draft.isRequired,
    blockingMinScore: toOptionalNumber(draft.blockingMinScore),
    defaultEffortMinutes: toOptionalNumber(draft.defaultEffortMinutes),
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
  onCourseUpdated,
}: CourseStructureProps) {
  const [assessments, setAssessments] = useState<Assessment[] | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [draft, setDraft] = useState(emptyAssessmentDraft)
  const [courseForm, setCourseForm] = useState({
    title: course.title,
    term: course.term,
    teacherName: course.teacherName ?? '',
    passingScore: String(course.passingScore),
    gradingNote: course.gradingNote ?? '',
    sourceNote: course.sourceNote ?? '',
    sourceUrl: course.sourceUrl ?? '',
  })

  async function reload() {
    setError('')
    try {
      setAssessments(await repository.listAssessments(course.id))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось загрузить элементы контроля')
      setAssessments([])
    }
  }

  useEffect(() => {
    void reload()
  }, [repository, course.id])

  async function saveCourse(event: FormEvent) {
    event.preventDefault()
    if (!canEdit) return
    setBusy(true)
    setError('')
    try {
      const patch: Partial<UpsertCourseInput> = {
        title: courseForm.title.trim(),
        term: courseForm.term.trim(),
        teacherName: courseForm.teacherName.trim() || null,
        passingScore: Number(courseForm.passingScore),
        gradingSupported: true,
        gradingNote: courseForm.gradingNote.trim() || null,
        sourceNote: courseForm.sourceNote.trim() || null,
        sourceUrl: courseForm.sourceUrl.trim() || null,
      }
      const updated = await repository.updateCourse(userId, course.id, patch)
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
    setBusy(true)
    setError('')
    try {
      await repository.createAssessment(userId, draftToAssessmentInput(course.id, draft))
      setDraft(emptyAssessmentDraft())
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось добавить элемент контроля')
    } finally {
      setBusy(false)
    }
  }

  async function saveAssessment(assessment: Assessment, patch: Partial<UpsertAssessmentInput>) {
    if (!canEdit) return
    setBusy(true)
    setError('')
    try {
      await repository.updateAssessment(userId, assessment.id, patch)
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить элемент контроля')
    } finally {
      setBusy(false)
    }
  }

  const roots = assessments ? topLevelAssessments(assessments) : []
  const totalBps = sumWeightBps(roots)
  const sourceUpdated = course.updatedAt
    ? new Date(course.updatedAt).toLocaleString('ru-RU', { timeZone: 'Europe/Moscow' })
    : null
  const draftParentTitle =
    draft.parentId && assessments
      ? assessments.find((item) => item.id === draft.parentId)?.title
      : null

  return (
    <section className="space-y-6" aria-label={`Курс ${course.title}`}>
      <header className="space-y-1">
        <h2 className="text-xl font-semibold tracking-tight">{course.title}</h2>
        <p className="text-sm text-slate-600">
          Общая структура курса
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

      {error && (
        <p role="alert" className="text-red-700">
          {error}
        </p>
      )}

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

      <div className="space-y-3">
        <h3 className="text-lg font-semibold">Элементы контроля</h3>
        <p className="text-sm text-slate-600">
          Дедлайны привязаны к элементам и подзадачам. Составной элемент (ДЗ и т.п.) может иметь
          линейную подформулу: веса подзадач суммируются до 100% внутри родителя.
        </p>
        {assessments === null ? (
          <p role="status" className="text-slate-600">
            Загрузка…
          </p>
        ) : (
          <>
            <WeightSumIndicator totalBps={totalBps} />
            {roots.length === 0 ? (
              <p className="text-slate-600">Пока нет элементов контроля.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-600">
                      <th className="px-2 py-2 font-medium">Название</th>
                      <th className="px-2 py-2 font-medium">Вес</th>
                      <th className="px-2 py-2 font-medium">Срок</th>
                      <th className="px-2 py-2 font-medium">Обязат.</th>
                      <th className="px-2 py-2 font-medium">Блок. мин.</th>
                      <th className="px-2 py-2 font-medium">Минуты</th>
                      {canEdit && <th className="px-2 py-2 font-medium">Действия</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {roots.map((root) => {
                      const kids = childrenOf(assessments, root.id)
                      return (
                        <Fragment key={root.id}>
                          <AssessmentRow
                            assessment={root}
                            depth={0}
                            canEdit={canEdit}
                            busy={busy}
                            onSave={(patch) => void saveAssessment(root, patch)}
                            onAddChild={
                              canEdit
                                ? () => setDraft(emptyAssessmentDraft(root.id))
                                : undefined
                            }
                          />
                          {kids.length > 0 ? (
                            <tr className="border-b border-slate-100">
                              <td colSpan={canEdit ? 7 : 6} className="px-2 py-1 text-xs text-slate-500">
                                Подформула «{root.title}»: сумма весов подзадач{' '}
                                {formatWeightPercent(sumWeightBps(kids))} (нужно 100%)
                              </td>
                            </tr>
                          ) : null}
                          {kids.map((child) => (
                            <AssessmentRow
                              key={child.id}
                              assessment={child}
                              depth={1}
                              canEdit={canEdit}
                              busy={busy}
                              onSave={(patch) => void saveAssessment(child, patch)}
                            />
                          ))}
                        </Fragment>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>

      {canEdit && (
        <form className="grid gap-3 rounded-md border border-slate-200 p-4 md:grid-cols-2" onSubmit={(e) => void addAssessment(e)}>
          <h3 className="text-base font-semibold md:col-span-2">
            {draftParentTitle ? `Добавить подзадачу · ${draftParentTitle}` : 'Добавить элемент контроля'}
          </h3>
          {draftParentTitle ? (
            <p className="md:col-span-2 text-sm text-slate-600">
              Вес подзадачи — доля внутри «{draftParentTitle}», не доля всего курса. Срок задаётся у
              подзадачи.
            </p>
          ) : null}
          <label className={labelClass}>
            Название
            <input
              className={fieldClass}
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
          <label className={labelClass}>
            Трудозатраты, мин
            <input
              className={fieldClass}
              type="number"
              min={0}
              step={1}
              value={draft.defaultEffortMinutes}
              disabled={busy}
              onChange={(e) => setDraft((d) => ({ ...d, defaultEffortMinutes: e.target.value }))}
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
          <div className="md:col-span-2 flex flex-wrap gap-2">
            <button className={buttonClass} disabled={busy}>
              {draftParentTitle ? 'Добавить подзадачу' : 'Добавить'}
            </button>
            {draft.parentId ? (
              <button
                type="button"
                className={secondaryButtonClass}
                disabled={busy}
                onClick={() => setDraft(emptyAssessmentDraft(null))}
              >
                К элементу верхнего уровня
              </button>
            ) : null}
          </div>
        </form>
      )}

      {!canEdit && (
        <p className="text-sm text-slate-600">Структура курса доступна только для просмотра (роль student).</p>
      )}
    </section>
  )
}

function AssessmentRow({
  assessment,
  depth,
  canEdit,
  busy,
  onSave,
  onAddChild,
}: {
  assessment: Assessment
  depth: 0 | 1
  canEdit: boolean
  busy: boolean
  onSave: (patch: Partial<UpsertAssessmentInput>) => void
  onAddChild?: () => void
}) {
  const [editing, setEditing] = useState(false)
  const [title, setTitle] = useState(assessment.title)
  const [weightPercent, setWeightPercent] = useState(String(assessment.weightBps / 100))
  const [dueDate, setDueDate] = useState(assessment.dueDate ?? '')
  const [isRequired, setIsRequired] = useState(assessment.isRequired)
  const [blockingMinScore, setBlockingMinScore] = useState(
    assessment.blockingMinScore === null ? '' : String(assessment.blockingMinScore),
  )
  const [effort, setEffort] = useState(
    assessment.defaultEffortMinutes === null ? '' : String(assessment.defaultEffortMinutes),
  )

  useEffect(() => {
    setTitle(assessment.title)
    setWeightPercent(String(assessment.weightBps / 100))
    setDueDate(assessment.dueDate ?? '')
    setIsRequired(assessment.isRequired)
    setBlockingMinScore(assessment.blockingMinScore === null ? '' : String(assessment.blockingMinScore))
    setEffort(assessment.defaultEffortMinutes === null ? '' : String(assessment.defaultEffortMinutes))
    setEditing(false)
  }, [assessment])

  if (!canEdit || !editing) {
    return (
      <tr className="border-b border-slate-100 align-top">
        <td className={`px-2 py-2 font-medium ${depth === 1 ? 'pl-6 text-slate-800' : ''}`}>
          {depth === 1 ? `↳ ${assessment.title}` : assessment.title}
        </td>
        <td className="px-2 py-2">{formatWeightPercent(assessment.weightBps)}</td>
        <td className="px-2 py-2">{assessment.dueDate ?? '—'}</td>
        <td className="px-2 py-2">{assessment.isRequired ? 'да' : 'нет'}</td>
        <td className="px-2 py-2">{assessment.blockingMinScore ?? '—'}</td>
        <td className="px-2 py-2">{assessment.defaultEffortMinutes ?? '—'}</td>
        {canEdit && (
          <td className="px-2 py-2">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={secondaryButtonClass}
                disabled={busy}
                onClick={() => setEditing(true)}
              >
                Изменить
              </button>
              {onAddChild ? (
                <button type="button" className={secondaryButtonClass} disabled={busy} onClick={onAddChild}>
                  Подзадача
                </button>
              ) : null}
            </div>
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
        <input
          className={fieldClass}
          type="number"
          min={0}
          step={1}
          value={effort}
          disabled={busy}
          onChange={(e) => setEffort(e.target.value)}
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
                dueDate: dueDate.trim() || null,
                isRequired,
                blockingMinScore: toOptionalNumber(blockingMinScore),
                defaultEffortMinutes: toOptionalNumber(effort),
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
