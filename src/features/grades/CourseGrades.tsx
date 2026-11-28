import { useEffect, useState, type FormEvent } from 'react'
import type { AdssRepository } from '@/data/repositories'
import { childrenOf, listDeadlineLeaves, resolveCourseLevelInputs, topLevelAssessments } from '@/domain/assessment-tree'
import { applyUniformScenario, computeGradeSummary } from '@/domain/grade-engine'
import type { Assessment, Course, UserAssessmentState } from '@/domain/types'
import { AssessmentGradesForm } from './AssessmentGradesForm'
import { GradeSummaryPanel } from './GradeSummaryPanel'

export interface CourseGradesProps {
  repository: AdssRepository
  userId: string
  course: Course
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

function CourseGradesView({ repository, userId, course, onSaved }: CourseGradesProps) {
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

  const { inputs, warnings } = resolveCourseLevelInputs(data.assessments, data.states)
  const summary = computeGradeSummary({
    assessments: uniform ? applyUniformScenario(inputs, 7) : inputs,
    passingScore: course.passingScore, targetScore: data.target, gradingSupported: course.gradingSupported,
  })
  const leaves = listDeadlineLeaves(data.assessments)
  const leafIds = new Set(leaves.map((item) => item.id))

  return <section className="space-y-4" aria-label="Личные оценки">
    <h2 className="text-xl font-semibold">{course.title} · Мои оценки</h2>
    <p className="text-sm">Проходной балл: {course.passingScore} из 10.</p>
    <p className="text-sm text-slate-600">
      Оценки и сроки вводятся по элементам контроля и подзадачам. Составной элемент (например,
      «Домашние задания») считается по своей линейной подформуле.
    </p>
    {course.gradingNote && <p>{course.gradingNote}</p>}
    {warnings.map((warning) => (
      <p key={warning} className="text-sm text-amber-900">{warning}</p>
    ))}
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
      {topLevelAssessments(data.assessments).map((root) => {
        const children = childrenOf(data.assessments, root.id)
        if (children.length === 0) {
          return (
            <AssessmentGradesForm
              key={root.id}
              assessment={root}
              state={data.states.get(root.id)}
              repository={repository}
              userId={userId}
              requiredScore={summary.requiredScoreByAssessment[root.id] ?? null}
              onSaved={applySavedState}
            />
          )
        }
        const composite = inputs.find((item) => item.id === root.id)
        return (
          <div key={root.id} className="space-y-3 rounded-lg border border-slate-200 p-4">
            <div>
              <h3 className="font-semibold">{root.title}</h3>
              <p className="text-sm text-slate-600">
                Вес в курсе {root.weightBps / 100}% · подформула из {children.length} подзадач
                {composite?.status === 'graded' && composite.actualScore !== null
                  ? ` · итого по подформуле ${composite.actualScore.toFixed(2)}`
                  : null}
              </p>
            </div>
            {children.filter((child) => leafIds.has(child.id)).map((child) => (
              <AssessmentGradesForm
                key={child.id}
                assessment={child}
                state={data.states.get(child.id)}
                repository={repository}
                userId={userId}
                requiredScore={null}
                onSaved={applySavedState}
              />
            ))}
          </div>
        )
      })}
    </>}
  </section>
}
