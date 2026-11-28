import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { AdssRepository } from '@/data/repositories'
import type { Assessment, AssessmentStatus, UserAssessmentState } from '@/domain/types'

const statuses: Record<AssessmentStatus, string> = {
  pending: 'Ещё не начато',
  in_progress: 'В работе',
  submitted: 'Сдано, жду оценку',
  graded: 'Оценено',
  missed: 'Подтверждаю пропуск (0 баллов)',
}

export interface AssessmentDraft {
  assessmentId: string
  status: AssessmentStatus
  actualScore: number | null
  expectedScore: number | null
}

interface Props {
  assessment: Assessment
  state?: UserAssessmentState
  draft?: AssessmentDraft
  repository: AdssRepository
  userId: string
  requiredScore: number | null
  onSaved: (state: UserAssessmentState) => void
  onDraftChange?: (draft: AssessmentDraft) => void
}

function parseOptional(value: string) {
  return value.trim() === '' ? null : Number(value)
}

function draftFromFields(
  assessmentId: string,
  status: AssessmentStatus,
  actual: string,
  expected: string,
): AssessmentDraft {
  const closed = status === 'graded' || status === 'missed'
  return {
    assessmentId,
    status,
    actualScore: status === 'missed' ? 0 : status === 'graded' ? parseOptional(actual) : null,
    expectedScore: closed ? null : parseOptional(expected),
  }
}

export function AssessmentGradesForm({
  assessment,
  state,
  draft,
  repository,
  userId,
  requiredScore,
  onSaved,
  onDraftChange,
}: Props) {
  const [status, setStatus] = useState<AssessmentStatus>(
    () => draft?.status ?? state?.status ?? 'pending',
  )
  const [actual, setActual] = useState(() =>
    String((draft?.actualScore ?? state?.actualScore) ?? ''),
  )
  const [expected, setExpected] = useState(() =>
    String((draft?.expectedScore ?? state?.expectedScore) ?? ''),
  )
  const [minutes, setMinutes] = useState(String(state?.remainingMinutes ?? ''))
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const closed = status === 'graded' || status === 'missed'
  const onDraftChangeRef = useRef(onDraftChange)
  onDraftChangeRef.current = onDraftChange

  useEffect(() => {
    onDraftChangeRef.current?.(draftFromFields(assessment.id, status, actual, expected))
  }, [assessment.id, status, actual, expected])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    setError('')
    try {
      const [latest] = await repository.listAssessmentStates(userId, [assessment.id])
      if ((latest?.updatedAt ?? null) !== (state?.updatedAt ?? null)) {
        throw new Error('Данные обновились в другой вкладке. Обновите страницу перед сохранением.')
      }
      const draft = draftFromFields(assessment.id, status, actual, expected)
      const saved = await repository.upsertAssessmentState(userId, {
        assessmentId: assessment.id,
        status: draft.status,
        actualScore: draft.actualScore,
        expectedScore: draft.expectedScore,
        remainingMinutes: parseOptional(minutes),
        effortMinutesOverride: latest?.effortMinutesOverride ?? null,
      })
      setActual(String(saved.actualScore ?? ''))
      setExpected(String(saved.expectedScore ?? ''))
      onSaved(saved)
      setMessage('Сохранено')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить оценку. Повторите попытку.')
    } finally {
      setBusy(false)
    }
  }

  const field = 'mt-1 block w-full rounded border border-slate-300 px-2 py-1'
  return (
    <form onSubmit={save} aria-label={assessment.title} className="border-t border-slate-100 px-4 pb-4 pt-1">
      <p className="text-sm text-slate-600">
        Вес {assessment.weightBps / 100}%
        {assessment.isRequired ? ' · Обязательно' : ''}
        {assessment.blockingMinScore !== null ? ` · Минимум ${assessment.blockingMinScore}` : ''}
      </p>
      <fieldset
        disabled={busy}
        onChange={() => {
          setMessage('')
          setError('')
        }}
        className="mt-3 grid gap-3 text-sm sm:grid-cols-2"
      >
        <label>
          Статус
          <select
            className={field}
            value={status}
            onChange={(event) => setStatus(event.target.value as AssessmentStatus)}
          >
            {Object.entries(statuses).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {status === 'graded' ? (
          <label>
            Моя оценка
            <input
              className={field}
              type="number"
              min="0"
              max="10"
              step="any"
              required
              value={actual}
              onChange={(event) => setActual(event.target.value)}
            />
          </label>
        ) : null}
        {!closed ? (
          <label>
            Ожидаемый балл
            <input
              className={field}
              type="number"
              min="0"
              max="10"
              step="any"
              value={expected}
              onChange={(event) => setExpected(event.target.value)}
            />
          </label>
        ) : null}
        <label>
          Осталось минут
          <input
            className={field}
            type="number"
            min="0"
            max="2147483647"
            step="1"
            value={minutes}
            onChange={(event) => setMinutes(event.target.value)}
          />
        </label>
        {status === 'missed' ? <p>При сохранении пропуск будет учтён как 0 баллов.</p> : null}
        <button
          className="self-end justify-self-start rounded border border-slate-400 px-3 py-1.5"
          type="submit"
        >
          Сохранить работу
        </button>
      </fieldset>
      {requiredScore !== null ? (
        <p className="mt-2 text-sm">
          Для цели при текущем сценарии нужно{' '}
          {requiredScore.toLocaleString('ru-RU', { maximumFractionDigits: 2 })} из 10
          {requiredScore > 10 ? ' — недостижимо' : ''}.
        </p>
      ) : null}
      {error ? <p role="alert">{error}</p> : null}
      {message ? <p role="status">{message}</p> : null}
    </form>
  )
}
