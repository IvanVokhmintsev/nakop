import { useEffect, useRef, useState } from 'react'
import { loadCourseSchedule } from '@/data/course-schedule'
import type { AdssRepository } from '@/data/repositories'
import { applyUniformScenario, computeGradeSummary } from '@/domain/grade-engine'
import type { Assessment, AssessmentInput, Course, UserAssessmentState } from '@/domain/types'
import { formatGrade, GradeSummaryPanel } from './GradeSummaryPanel'
import { InteractiveFormula } from './InteractiveFormula'
import {
  draftsEqual,
  persistableFromDraft,
  type AssessmentDraft,
} from './score-mode'

const AUTOSAVE_MS = 400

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
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [saveError, setSaveError] = useState('')
  const [uniform, setUniform] = useState(false)
  const statesRef = useRef<Map<string, UserAssessmentState>>(new Map())
  const goalSavedRef = useRef<number | null>(null)
  const onSavedRef = useRef(onSaved)
  onSavedRef.current = onSaved

  useEffect(() => {
    let active = true
    setLoadError(false)
    setData(null)
    setDrafts(new Map())
    async function load() {
      const [schedule, goal] = await Promise.all([
        loadCourseSchedule(repository, course.id, userId),
        repository.getGoal(userId, course.id),
      ])
      const states = await repository.listAssessmentStates(
        userId,
        schedule.assessments.map((item) => item.id),
      )
      if (active) {
        const stateMap = new Map(states.map((state) => [state.assessmentId, state]))
        statesRef.current = stateMap
        goalSavedRef.current = goal?.targetScore ?? null
        setData({
          assessments: schedule.assessments,
          dueDateByAssessmentId: schedule.dueDateByAssessmentId,
          target: goal?.targetScore ?? null,
          states: stateMap,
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

  useEffect(() => {
    if (!selectedWorkId) return
    const node = document.getElementById(`formula-term-${selectedWorkId}`)
    node?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [selectedWorkId, data])

  function applyDraft(draft: AssessmentDraft) {
    setDrafts((current) => {
      const prev = current.get(draft.assessmentId)
      if (prev && draftsEqual(prev, draft)) return current
      return new Map(current).set(draft.assessmentId, draft)
    })
    setSaveStatus('idle')
    setSaveError('')
  }

  // Autosave drafts
  useEffect(() => {
    if (!data || drafts.size === 0) return
    let cancelled = false
    const timer = window.setTimeout(() => {
      void (async () => {
        const pending = [...drafts.values()]
        if (pending.length === 0) return
        setSaveStatus('saving')
        try {
          for (const draft of pending) {
            if (cancelled) return
            const previous = statesRef.current.get(draft.assessmentId)
            const payload = persistableFromDraft(draft, previous)
            if (!payload) continue

            const [latest] = await repository.listAssessmentStates(userId, [draft.assessmentId])
            if ((latest?.updatedAt ?? null) !== (previous?.updatedAt ?? null)) {
              throw new Error('Данные обновились в другой вкладке. Обновите страницу.')
            }

            const unchanged =
              latest &&
              latest.status === payload.status &&
              latest.actualScore === payload.actualScore &&
              latest.expectedScore === payload.expectedScore
            if (unchanged) {
              setDrafts((current) => {
                const next = new Map(current)
                next.delete(draft.assessmentId)
                return next
              })
              continue
            }

            const saved = await repository.upsertAssessmentState(userId, payload)
            if (cancelled) return
            statesRef.current = new Map(statesRef.current).set(saved.assessmentId, saved)
            setData(
              (current) =>
                current && {
                  ...current,
                  states: new Map(current.states).set(saved.assessmentId, saved),
                },
            )
            setDrafts((current) => {
              const next = new Map(current)
              const still = next.get(draft.assessmentId)
              if (still && draftsEqual(still, draft)) next.delete(draft.assessmentId)
              return next
            })
            onSavedRef.current?.()
          }
          if (!cancelled) setSaveStatus('saved')
        } catch (err) {
          if (cancelled) return
          setSaveStatus('error')
          setSaveError(err instanceof Error ? err.message : 'Не удалось сохранить.')
        }
      })()
    }, AUTOSAVE_MS)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [drafts, data, repository, userId])

  // Autosave goal
  useEffect(() => {
    if (!data) return
    const trimmed = goalText.trim()
    if (trimmed === '') return
    const parsed = Number(trimmed)
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 10) return
    if (goalSavedRef.current === parsed) return

    let cancelled = false
    const timer = window.setTimeout(() => {
      void (async () => {
        setSaveStatus('saving')
        try {
          const goal = await repository.upsertGoal(userId, course.id, parsed)
          if (cancelled) return
          goalSavedRef.current = goal.targetScore
          setData((current) => current && { ...current, target: goal.targetScore })
          setSaveStatus('saved')
          onSavedRef.current?.()
        } catch {
          if (cancelled) return
          setSaveStatus('error')
          setSaveError('Не удалось сохранить цель.')
        }
      })()
    }, AUTOSAVE_MS)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [goalText, data, repository, userId, course.id])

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
      // Incomplete «сдано» without a score stays unknown for the live total.
      if (draft.status === 'graded' && draft.actualScore === null) {
        return {
          ...assessment,
          status: 'pending',
          actualScore: null,
          expectedScore: null,
        }
      }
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

  const formulaResult = !summary.valid
    ? '—'
    : summary.scenarioComplete
      ? formatGrade(summary.scenarioGrade)
      : `${formatGrade(summary.minPossible)} – ${formatGrade(summary.maxPossible)}`

  return (
    <section className="space-y-4" aria-label="Личные оценки">
      <GradeSummaryPanel summary={summary} sticky={stickySummary} />

      <div className="space-y-3 rounded-lg border border-slate-200 bg-white px-4 py-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <p className="text-sm text-slate-600">Проходной {course.passingScore} из 10</p>
          <p className="text-xs text-slate-500" role="status">
            {saveStatus === 'saving'
              ? 'Сохранение…'
              : saveStatus === 'saved'
                ? 'Сохранено'
                : saveStatus === 'error'
                  ? saveError
                  : 'Изменения сохраняются сами'}
          </p>
        </div>

        <label className="block text-sm text-slate-700">
          Моя цель по курсу
          <input
            type="number"
            min="0"
            max="10"
            step="any"
            className="ml-2 w-20 rounded border border-slate-300 px-2 py-1 tabular-nums"
            value={goalText}
            onChange={(event) => {
              setGoalText(event.target.value)
              setSaveStatus('idle')
              setSaveError('')
            }}
          />
        </label>

        {works.length > 0 ? (
          <>
            <InteractiveFormula
              assessments={works}
              dueDateByAssessmentId={data.dueDateByAssessmentId}
              drafts={drafts}
              states={data.states}
              selectedWorkId={selectedWorkId}
              requiredScoreByAssessment={summary.requiredScoreByAssessment}
              formulaResult={formulaResult}
              onChange={applyDraft}
            />
            <button
              type="button"
              aria-pressed={uniform}
              disabled={!summary.valid}
              className="rounded border border-slate-300 px-3 py-1.5 text-sm text-slate-700"
              onClick={() => setUniform((value) => !value)}
            >
              {uniform ? 'Отключить сценарий с семёрками' : 'Подставить 7 во все неизвестные'}
            </button>
            {uniform ? (
              <p className="text-xs text-slate-500">
                Пробный сценарий: пустые баллы приняты за 7 только для расчёта, в данные не пишутся.
              </p>
            ) : null}
          </>
        ) : (
          <p className="text-sm text-slate-600">
            Работ пока нет. Их добавляет владелец или редактор в разделе «Задания и дедлайны курса».
          </p>
        )}
      </div>
    </section>
  )
}
