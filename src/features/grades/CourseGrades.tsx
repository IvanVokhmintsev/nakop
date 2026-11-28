import { useEffect, useState, type FormEvent } from 'react'
import { loadCourseSchedule } from '@/data/course-schedule'
import type { AdssRepository } from '@/data/repositories'
import { applyUniformScenario, computeGradeSummary } from '@/domain/grade-engine'
import type { Assessment, AssessmentInput, Course, UserAssessmentState } from '@/domain/types'
import { AssessmentGradesForm, type AssessmentDraft } from './AssessmentGradesForm'
import { GradeSummaryPanel } from './GradeSummaryPanel'

const deadlineFormat = new Intl.DateTimeFormat('ru-RU', {
  timeZone: 'Europe/Moscow',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})

export interface CourseGradesProps {
  repository: AdssRepository
  userId: string
  course: Course
  selectedWorkId?: string | null
  /** Keep накоп sticky while scrolling the works list. */
  stickySummary?: boolean
  /** Refresh the signed-in user's dashboard or planner after a successful write. */
  onSaved?: () => void
}

interface GradesData {
  assessments: Assessment[]
  dueDateByAssessmentId: Map<string, string | null>
  states: Map<string, UserAssessmentState>
  target: number | null
}

export function CourseGrades(props: CourseGradesProps) {
  // Discard private drafts immediately when the route or signed-in user changes.
  return <CourseGradesView key={JSON.stringify([props.userId, props.course.id])} {...props} />
}

function CourseGradesView({
  repository,
  userId,
  course,
  selectedWorkId,
  stickySummary = false,
  onSaved,
}: CourseGradesProps) {
  const [data, setData] = useState<GradesData | null>(null)
  const [drafts, setDrafts] = useState<Map<string, AssessmentDraft>>(() => new Map())
  const [loadError, setLoadError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [goalText, setGoalText] = useState('')
  const [savingGoal, setSavingGoal] = useState(false)
  const [goalMessage, setGoalMessage] = useState('')
  const [goalError, setGoalError] = useState(false)
  const [uniform, setUniform] = useState(false)

  useEffect(() => {
    let active = true
    setLoadError(false)
    setData(null)
    setDrafts(new Map())
    async function load() {
      const [schedule, goal] = await Promise.all([
        loadCourseSchedule(repository, course.id),
        repository.getGoal(userId, course.id),
      ])
      const states = await repository.listAssessmentStates(
        userId,
        schedule.assessments.map((item) => item.id),
      )
      if (active) {
        setData({
          assessments: schedule.assessments,
          dueDateByAssessmentId: schedule.dueDateByAssessmentId,
          target: goal?.targetScore ?? null,
          states: new Map(states.map((state) => [state.assessmentId, state])),
        })
        setGoalText(goal?.targetScore === null || goal === null ? '' : String(goal.targetScore))
      }
    }
    void load().catch(() => {
      if (active) setLoadError(true)
    })
    return () => {
      active = false
    }
  }, [repository, userId, course.id, attempt])

  async function saveGoal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSavingGoal(true)
    setGoalMessage('')
    setGoalError(false)
    try {
      const goal = await repository.upsertGoal(userId, course.id, Number(goalText))
      setData((current) => current && { ...current, target: goal.targetScore })
      setGoalMessage('Цель сохранена')
      onSaved?.()
    } catch {
      setGoalError(true)
    } finally {
      setSavingGoal(false)
    }
  }

  function applySavedState(state: UserAssessmentState) {
    setData(
      (current) =>
        current && {
          ...current,
          states: new Map(current.states).set(state.assessmentId, state),
        },
    )
    setDrafts((current) => {
      const next = new Map(current)
      next.delete(state.assessmentId)
      return next
    })
    onSaved?.()
  }

  function applyDraft(draft: AssessmentDraft) {
    setDrafts((current) => {
      const prev = current.get(draft.assessmentId)
      if (
        prev &&
        prev.status === draft.status &&
        prev.actualScore === draft.actualScore &&
        prev.expectedScore === draft.expectedScore
      ) {
        return current
      }
      return new Map(current).set(draft.assessmentId, draft)
    })
  }

  if (loadError) {
    return (
      <div role="alert">
        Не удалось загрузить оценки.{' '}
        <button type="button" onClick={() => setAttempt((value) => value + 1)}>
          Повторить
        </button>
      </div>
    )
  }
  if (!data) return <p role="status">Загружаем оценки…</p>

  // MVP: flat course formula only. Nested sub-formulas (`assessment-tree`) exist but are unused.
  const works = data.assessments.filter((assessment) => assessment.parentId === null)
  const inputs: AssessmentInput[] = works.map((assessment) => {
    const draft = drafts.get(assessment.id)
    if (draft) {
      return {
        ...assessment,
        status: draft.status,
        actualScore: draft.actualScore,
        expectedScore: draft.expectedScore,
      }
    }
    const state = data.states.get(assessment.id)
    return {
      ...assessment,
      status: state?.status ?? 'pending',
      actualScore: state?.actualScore ?? null,
      expectedScore: state?.expectedScore ?? null,
    }
  })

  const parsedGoal = goalText.trim() === '' ? null : Number(goalText)
  const targetScore =
    parsedGoal !== null && Number.isFinite(parsedGoal) ? parsedGoal : data.target

  const summary = computeGradeSummary({
    assessments: uniform ? applyUniformScenario(inputs, 7) : inputs,
    passingScore: course.passingScore,
    targetScore,
    gradingSupported: course.gradingSupported,
  })

  return (
    <section className="space-y-4" aria-label="Личные оценки">
      <GradeSummaryPanel summary={summary} sticky={stickySummary} />

      <div className="space-y-3 rounded-lg border border-slate-200 bg-white px-4 py-3">
        <p className="text-sm text-slate-600">Проходной балл: {course.passingScore} из 10.</p>
        {course.gradingNote ? <p className="text-sm text-slate-700">{course.gradingNote}</p> : null}
        <form onSubmit={saveGoal} className="flex flex-wrap items-end gap-3">
          <label className="text-sm">
            Моя цель по курсу
            <input
              type="number"
              min="0"
              max="10"
              step="any"
              required
              className="ml-2 w-20 rounded border border-slate-300 px-2 py-1"
              value={goalText}
              disabled={savingGoal}
              onChange={(event) => {
                setGoalText(event.target.value)
                setGoalError(false)
                setGoalMessage('')
              }}
            />
          </label>
          <button disabled={savingGoal} type="submit" className="rounded border px-3 py-1 text-sm">
            Сохранить цель
          </button>
          {goalMessage ? <span role="status">{goalMessage}</span> : null}
          {goalError ? (
            <span role="alert">Не удалось сохранить цель. Повторите попытку.</span>
          ) : null}
        </form>
        {works.length > 0 ? (
          <>
            <button
              type="button"
              aria-pressed={uniform}
              disabled={!summary.valid}
              className="rounded border border-slate-400 px-3 py-2 text-sm"
              onClick={() => setUniform((value) => !value)}
            >
              {uniform ? 'Отключить сценарий с семёрками' : 'Подставить 7 во все неизвестные'}
            </button>
            {uniform ? (
              <p className="text-sm text-slate-600">
                Пробный сценарий: пустые ожидаемые баллы приняты за 7 только для расчёта. Накоп
                обновляется сразу при вводе — не забудьте сохранить работы.
              </p>
            ) : (
              <p className="text-sm text-slate-600">
                Накоп и прогноз обновляются сразу при изменении полей. Чтобы зафиксировать данные,
                нажмите «Сохранить работу».
              </p>
            )}
          </>
        ) : null}
      </div>

      <h2 className="text-xl font-semibold">Мои работы</h2>
      {works.length === 0 ? (
        <p>Работ пока нет. Их добавляет владелец или редактор в разделе «Задания и настройки курса».</p>
      ) : (
        <>
          <p className="text-sm text-slate-600">
            Откройте работу, чтобы записать оценку или ожидаемый балл. Накоп сверху пересчитается
            сразу.
          </p>
          <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
            {works.map((assessment) => (
              <WorkRow
                key={assessment.id}
                assessment={assessment}
                dueDate={data.dueDateByAssessmentId.get(assessment.id) ?? null}
                open={assessment.id === selectedWorkId}
                state={data.states.get(assessment.id)}
                draft={drafts.get(assessment.id)}
                repository={repository}
                userId={userId}
                requiredScore={summary.requiredScoreByAssessment[assessment.id] ?? null}
                onSaved={applySavedState}
                onDraftChange={applyDraft}
              />
            ))}
          </div>
        </>
      )}

      {/* Keep disclosure label for older tests / deep links that open the forecast block. */}
      <details className="border-t border-slate-200 pt-1">
        <summary className="cursor-pointer py-2 text-sm text-slate-600">
          Моя цель и прогноз оценки
        </summary>
        <p className="pb-2 text-sm text-slate-600">
          Цель и прогноз теперь всегда видны выше списка работ. Здесь оставлена ссылка для
          совместимости.
        </p>
      </details>
    </section>
  )
}

function WorkRow({
  assessment,
  dueDate,
  open,
  state,
  draft,
  repository,
  userId,
  requiredScore,
  onSaved,
  onDraftChange,
}: {
  assessment: Assessment
  dueDate: string | null
  open: boolean
  state?: UserAssessmentState
  draft?: AssessmentDraft
  repository: AdssRepository
  userId: string
  requiredScore: number | null
  onSaved: (state: UserAssessmentState) => void
  onDraftChange: (draft: AssessmentDraft) => void
}) {
  const effective = draft ?? {
    status: state?.status ?? 'pending',
    actualScore: state?.actualScore ?? null,
    expectedScore: state?.expectedScore ?? null,
  }
  const draftHint = (() => {
    if (effective.status === 'graded' && effective.actualScore !== null) {
      return `Оценка ${effective.actualScore}`
    }
    if (effective.status === 'missed') return 'Пропуск (0)'
    if (effective.expectedScore !== null) return `Ожидаю ${effective.expectedScore}`
    return null
  })()

  return (
    <details name="course-work" open={open || undefined}>
      <summary autoFocus={open} className="cursor-pointer break-words px-4 py-3 font-medium">
        <span>{assessment.title}</span>
        <span className="mt-1 block text-sm font-normal text-slate-600">
          {dueDate
            ? `Сдать до ${deadlineFormat.format(new Date(dueDate + 'T00:00:00Z'))}`
            : 'Срок пока не указан'}
          {draftHint ? ` · ${draftHint}` : ''}
        </span>
      </summary>
      <AssessmentGradesForm
        assessment={assessment}
        state={state}
        draft={draft}
        repository={repository}
        userId={userId}
        requiredScore={requiredScore}
        onSaved={onSaved}
        onDraftChange={onDraftChange}
      />
    </details>
  )
}
