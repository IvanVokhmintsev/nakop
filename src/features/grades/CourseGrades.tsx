import { useEffect, useState, type FormEvent } from 'react'
import type { AdssRepository } from '@/data/repositories'
import { applyUniformScenario, computeGradeSummary } from '@/domain/grade-engine'
import type { Assessment, AssessmentInput, Course, UserAssessmentState } from '@/domain/types'
import { AssessmentGradesForm } from './AssessmentGradesForm'
import { GradeSummaryPanel } from './GradeSummaryPanel'

const deadlineFormat = new Intl.DateTimeFormat('ru-RU', {
  timeZone: 'Europe/Moscow', day: 'numeric', month: 'long', year: 'numeric',
})

export interface CourseGradesProps {
  repository: AdssRepository
  userId: string
  course: Course
  selectedWorkId?: string | null
  /** Refresh the signed-in user's dashboard or planner after a successful write. */
  onSaved?: () => void
}

interface GradesData {
  assessments: Assessment[]
  states: Map<string, UserAssessmentState>
  target: number | null
}

export function CourseGrades(props: CourseGradesProps) {
  // Discard private drafts immediately when the route or signed-in user changes.
  return <CourseGradesView key={JSON.stringify([props.userId, props.course.id])} {...props} />
}

function CourseGradesView({ repository, userId, course, selectedWorkId, onSaved }: CourseGradesProps) {
  const [data, setData] = useState<GradesData | null>(null)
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
    async function load() {
      const [assessments, goal] = await Promise.all([
        repository.listAssessments(course.id), repository.getGoal(userId, course.id),
      ])
      const states = await repository.listAssessmentStates(userId, assessments.map(item => item.id))
      if (active) {
        setData({ assessments, target: goal?.targetScore ?? null,
          states: new Map(states.map(state => [state.assessmentId, state])) })
        setGoalText(String(goal?.targetScore ?? ''))
      }
    }
    void load().catch(() => { if (active) setLoadError(true) })
    return () => { active = false }
  }, [repository, userId, course.id, attempt])

  async function saveGoal(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSavingGoal(true)
    setGoalMessage('')
    setGoalError(false)
    try {
      const goal = await repository.upsertGoal(userId, course.id, Number(goalText))
      setData(current => current && { ...current, target: goal.targetScore })
      setGoalMessage('Цель сохранена')
      onSaved?.()
    } catch {
      setGoalError(true)
    } finally {
      setSavingGoal(false)
    }
  }

  function applySavedState(state: UserAssessmentState) {
    setData(current => current && { ...current,
      states: new Map(current.states).set(state.assessmentId, state) })
    onSaved?.()
  }

  if (loadError) return <div role="alert">Не удалось загрузить оценки.{' '}
    <button type="button" onClick={() => setAttempt(value => value + 1)}>Повторить</button></div>
  if (!data) return <p role="status">Загружаем оценки…</p>

  // MVP: flat course formula only. Nested sub-formulas (`assessment-tree`) exist but are unused.
  const inputs: AssessmentInput[] = data.assessments
    .filter((assessment) => assessment.parentId === null)
    .map((assessment) => {
      const state = data.states.get(assessment.id)
      return {
        ...assessment,
        status: state?.status ?? 'pending',
        actualScore: state?.actualScore ?? null,
        expectedScore: state?.expectedScore ?? null,
      }
    })
  const summary = computeGradeSummary({
    assessments: uniform ? applyUniformScenario(inputs, 7) : inputs,
    passingScore: course.passingScore, targetScore: data.target, gradingSupported: course.gradingSupported,
  })

  const works = data.assessments.filter((assessment) => assessment.parentId === null)

  return <section className="space-y-4" aria-label="Личные оценки">
    <h2 className="text-xl font-semibold">Мои работы</h2>
    {works.length === 0 ? <p>Работ пока нет. Их добавляет владелец или редактор в разделе «Задания и настройки курса».</p> : <>
      <p className="text-sm text-slate-600">Откройте работу, чтобы указать оставшееся время или записать оценку.</p>
      <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
        {works.map(assessment => <details key={assessment.id} name="course-work" open={assessment.id === selectedWorkId}>
          <summary autoFocus={assessment.id === selectedWorkId} className="cursor-pointer break-words px-4 py-3 font-medium">
            <span>{assessment.title}</span>
            <span className="mt-1 block text-sm font-normal text-slate-600">
              {assessment.dueDate ? `Сдать до ${deadlineFormat.format(new Date(assessment.dueDate + 'T00:00:00Z'))}` : 'Срок пока не указан'}
            </span>
          </summary>
          <AssessmentGradesForm assessment={assessment} state={data.states.get(assessment.id)}
            repository={repository} userId={userId}
            requiredScore={summary.requiredScoreByAssessment[assessment.id] ?? null} onSaved={applySavedState} />
        </details>)}
      </div>
    </>}
    <details className="border-t border-slate-200 pt-3">
      <summary className="cursor-pointer py-2 font-medium">Моя цель и прогноз оценки</summary>
      <div className="space-y-4 py-3">
        <p className="text-sm">Проходной балл: {course.passingScore} из 10.</p>
        {course.gradingNote && <p>{course.gradingNote}</p>}
        <form onSubmit={saveGoal} className="flex flex-wrap items-end gap-3">
          <label>Моя цель по курсу<input type="number" min="0" max="10" step="any" required
            className="ml-2 w-20 rounded border border-slate-300 px-2 py-1" value={goalText} disabled={savingGoal}
            onChange={event => { setGoalText(event.target.value); setGoalError(false); setGoalMessage('') }} /></label>
          <button disabled={savingGoal} type="submit" className="rounded border px-3 py-1">Сохранить цель</button>
          {goalMessage && <span role="status">{goalMessage}</span>}
          {goalError && <span role="alert">Не удалось сохранить цель. Повторите попытку.</span>}
        </form>
        {inputs.length === 0 ? <p>По этому курсу пока нет работ для расчёта.</p> : <>
          <button type="button" aria-pressed={uniform} disabled={!summary.valid}
            className="rounded border border-slate-400 px-3 py-2" onClick={() => setUniform(value => !value)}>
            {uniform ? 'Отключить сценарий с семёрками' : 'Подставить 7 во все неизвестные'}
          </button>
          {uniform && <p className="text-sm">Пробный сценарий: пустые ожидаемые баллы приняты за 7 только для расчёта.</p>}
          <GradeSummaryPanel summary={summary} />
        </>}
      </div>
    </details>
  </section>
}
