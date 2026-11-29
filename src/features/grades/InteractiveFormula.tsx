import { useEffect, useState } from 'react'
import { Lock } from 'lucide-react'
import type { Assessment } from '@/domain/types'
import {
  SCORE_MODE_LABELS,
  draftFromScoreMode,
  formatWeightFraction,
  scoreModeFromState,
  scoreValueFromState,
  type AssessmentDraft,
  type ScoreMode,
} from './score-mode'

const deadlineFormat = new Intl.DateTimeFormat('ru-RU', {
  timeZone: 'Europe/Moscow',
  day: 'numeric',
  month: 'short',
})

const fieldClass =
  'rounded border border-slate-300 bg-white px-1.5 py-1 text-sm tabular-nums focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-400'

type StateLike = {
  status: AssessmentDraft['status']
  actualScore: number | null
  expectedScore: number | null
}

export function InteractiveFormula({
  assessments,
  dueDateByAssessmentId,
  drafts,
  states,
  selectedWorkId,
  requiredScoreByAssessment,
  formulaResult,
  onChange,
}: {
  assessments: Assessment[]
  dueDateByAssessmentId: Map<string, string | null>
  drafts: Map<string, AssessmentDraft>
  states: Map<string, StateLike>
  selectedWorkId?: string | null
  requiredScoreByAssessment: Record<string, number | null>
  formulaResult: string
  onChange: (draft: AssessmentDraft) => void
}) {
  return (
    <section aria-label="Формула оценки" className="space-y-3">
      <div className="flex flex-col gap-3 sm:gap-2">
        {assessments.map((assessment, index) => (
          <FormulaTerm
            key={assessment.id}
            assessment={assessment}
            index={index}
            dueDate={dueDateByAssessmentId.get(assessment.id) ?? null}
            draft={drafts.get(assessment.id)}
            state={states.get(assessment.id)}
            selected={assessment.id === selectedWorkId}
            requiredScore={requiredScoreByAssessment[assessment.id] ?? null}
            onChange={onChange}
          />
        ))}
      </div>

      <p className="border-t border-slate-200 pt-3 text-lg font-semibold tabular-nums text-slate-900">
        = {formulaResult}
      </p>
    </section>
  )
}

function FormulaTerm({
  assessment,
  index,
  dueDate,
  draft,
  state,
  selected,
  requiredScore,
  onChange,
}: {
  assessment: Assessment
  index: number
  dueDate: string | null
  draft?: AssessmentDraft
  state?: StateLike
  selected: boolean
  requiredScore: number | null
  onChange: (draft: AssessmentDraft) => void
}) {
  const mode = scoreModeFromState(draft ?? state)
  const savedValue = scoreValueFromState(state, draft)
  const [text, setText] = useState(savedValue)

  useEffect(() => {
    if (!draft) setText(scoreValueFromState(state))
  }, [draft, state])

  const blocking = assessment.blockingMinScore !== null

  return (
    <div
      id={`formula-term-${assessment.id}`}
      className={`flex flex-wrap items-center gap-x-2 gap-y-2 rounded px-1 py-1 ${
        selected ? 'bg-slate-100 ring-1 ring-slate-300' : ''
      }`}
    >
      {/* Fixed operator+weight columns so row 1 (no visible «+») stays aligned with the rest. */}
      <span
        className={`inline-block w-4 min-w-4 shrink-0 overflow-hidden text-center font-medium text-slate-400 ${
          index === 0 ? 'invisible' : ''
        }`}
        aria-hidden="true"
      >
        +
      </span>
      <span className="inline-block w-10 shrink-0 text-right font-medium tabular-nums text-slate-900">
        {formatWeightFraction(assessment.weightBps)}
      </span>
      <span aria-hidden="true" className="text-slate-500">
        ×
      </span>
      <select
        className={`${fieldClass} min-w-[9.5rem] shrink-0`}
        aria-label={`Статус · ${assessment.title}`}
        value={mode}
        autoFocus={selected}
        onChange={(event) => {
          const nextMode = event.target.value as ScoreMode
          onChange(draftFromScoreMode(assessment.id, nextMode, text))
        }}
      >
        {(Object.keys(SCORE_MODE_LABELS) as ScoreMode[]).map((key) => (
          <option key={key} value={key}>
            {SCORE_MODE_LABELS[key]}
          </option>
        ))}
      </select>
      <input
        className={`${fieldClass} w-16 shrink-0`}
        aria-label={`Балл · ${assessment.title}`}
        type="number"
        min="0"
        max="10"
        step="any"
        inputMode="decimal"
        placeholder="балл"
        value={text}
        onChange={(event) => {
          const next = event.target.value
          setText(next)
          onChange(draftFromScoreMode(assessment.id, mode, next))
        }}
      />
      <div className="min-w-0 flex-1 basis-40">
        <p className="flex min-w-0 items-center gap-1 text-sm font-medium text-slate-900">
          {blocking ? (
            <Lock
              className="size-3.5 shrink-0 text-red-600"
              aria-hidden="true"
              strokeWidth={2.25}
            />
          ) : null}
          <span className="truncate">{assessment.title}</span>
          {blocking ? (
            <span className="sr-only">
              {`Блокирующий элемент, минимум ${assessment.blockingMinScore}`}
            </span>
          ) : null}
        </p>
        <p className="truncate text-xs text-slate-500">
          {dueDate
            ? `Срок ${deadlineFormat.format(new Date(dueDate + 'T00:00:00Z'))}`
            : 'Срок не указан'}
          {blocking ? ` · мин. ${assessment.blockingMinScore}` : ''}
          {requiredScore !== null
            ? ` · для цели ≈ ${requiredScore.toLocaleString('ru-RU', { maximumFractionDigits: 2 })}`
            : ''}
        </p>
      </div>
    </div>
  )
}
