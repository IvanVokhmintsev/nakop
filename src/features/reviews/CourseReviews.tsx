import { useEffect, useId, useState, type FormEvent } from 'react'
import type { AdssRepository } from '@/data/repositories'
import {
  DIFFICULTY_MAX,
  DIFFICULTY_MIN,
  summarizeCourseReviews,
} from '@/domain/course-reviews'
import type { Course, CourseReview } from '@/domain/types'
import { difficultySchema, effortMinutesSchema } from '@/domain/validation'
import { ErrorBlock, LoadingBlock } from '@/components/StatusBlock'
import { buttonClass, fieldClass, labelClass, secondaryButtonClass } from '@/features/courses/ui'
import { difficultyHeadline, effortHeadline } from './course-review-copy'

export interface CourseReviewsProps {
  repository: AdssRepository
  userId: string
  course: Course
  /** Demo adapter shows synthetic historical reviews. */
  demoMode?: boolean
}

export function CourseReviews(props: CourseReviewsProps) {
  return <CourseReviewsView key={JSON.stringify([props.userId, props.course.id])} {...props} />
}

function CourseReviewsView({
  repository,
  userId,
  course,
  demoMode = false,
}: CourseReviewsProps) {
  const [reviews, setReviews] = useState<CourseReview[] | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [effortText, setEffortText] = useState('')
  const [difficultyText, setDifficultyText] = useState('')
  const [comment, setComment] = useState('')
  const formId = useId()

  async function reload() {
    const rows = await repository.listCourseReviews(course.id, userId)
    setReviews(rows)
    const mine = rows.find((row) => row.authorId === userId && row.assessmentId === null)
    setEffortText(mine?.effortMinutes?.toString() ?? '')
    setDifficultyText(mine?.difficulty?.toString() ?? '')
    setComment(mine?.comment ?? '')
  }

  useEffect(() => {
    let active = true
    setError('')
    setReviews(null)
    void repository.listCourseReviews(course.id, userId)
      .then((rows) => {
        if (!active) return
        setReviews(rows)
        const mine = rows.find((row) => row.authorId === userId && row.assessmentId === null)
        setEffortText(mine?.effortMinutes?.toString() ?? '')
        setDifficultyText(mine?.difficulty?.toString() ?? '')
        setComment(mine?.comment ?? '')
      })
      .catch((err: unknown) => {
        if (!active) return
        setError(err instanceof Error ? err.message : 'Не удалось загрузить отзывы')
      })
    return () => {
      active = false
    }
  }, [repository, course.id, userId])

  const summary = reviews ? summarizeCourseReviews(reviews) : null
  const mine = reviews?.find((row) => row.authorId === userId && row.assessmentId === null) ?? null

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (saving) return
    setFormError('')
    const effortParsed = parseOptionalInt(effortText, effortMinutesSchema.safeParse)
    const difficultyParsed = parseOptionalInt(difficultyText, difficultySchema.safeParse)
    if (effortParsed.error || difficultyParsed.error) {
      setFormError('Трудозатраты — целые минуты ≥ 0; сложность — целое от 1 до 5.')
      return
    }
    const trimmed = comment.trim()
    if (
      effortParsed.value === null
      && difficultyParsed.value === null
      && !trimmed
    ) {
      setFormError('Укажите трудозатраты, сложность или комментарий')
      return
    }
    setSaving(true)
    try {
      await repository.upsertCourseReview(userId, {
        id: mine?.id,
        courseId: course.id,
        assessmentId: null,
        effortMinutes: effortParsed.value,
        difficulty: difficultyParsed.value,
        comment: trimmed || null,
      })
      await reload()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Не удалось сохранить отзыв')
    } finally {
      setSaving(false)
    }
  }

  async function onDelete() {
    if (!mine || saving) return
    setSaving(true)
    setFormError('')
    try {
      await repository.deleteCourseReview(userId, mine.id)
      await reload()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Не удалось удалить отзыв')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section aria-labelledby={`${formId}-title`} className="space-y-4 border-t border-slate-200 pt-6">
      <div>
        <h2 id={`${formId}-title`} className="text-lg font-semibold tracking-tight">
          Сложность и нагрузка
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Отзывы группы не меняют веса и баллы. Это не рейтинг предмета и не прогноз проходного.
        </p>
        {demoMode ? (
          <p className="mt-2 text-sm text-amber-800">
            Синтетические демо-отзывы для проверки сценариев «нет данных / мало данных / медиана».
          </p>
        ) : null}
      </div>

      {error ? <ErrorBlock>{error}</ErrorBlock> : null}
      {!error && reviews === null ? <LoadingBlock>Загрузка отзывов…</LoadingBlock> : null}

      {summary ? (
        <div className="space-y-1 text-sm text-slate-800">
          <p>Всего отзывов: {summary.count}</p>
          <p>{effortHeadline(summary)}</p>
          <p>{difficultyHeadline(summary)}</p>
        </div>
      ) : null}

      {reviews && reviews.length > 0 ? (
        <ul className="space-y-3 text-sm text-slate-700">
          {reviews.map((row) => (
            <li key={row.id} className="border-b border-slate-100 pb-3 last:border-0">
              <p>
                {row.difficulty !== null ? `Сложность ${row.difficulty}/${DIFFICULTY_MAX}` : 'Сложность не указана'}
                {row.effortMinutes !== null ? ` · ${row.effortMinutes} мин` : ''}
                {row.authorId === userId ? ' · ваш отзыв' : ''}
              </p>
              {row.comment ? <p className="mt-1 whitespace-pre-wrap text-slate-600">{row.comment}</p> : null}
            </li>
          ))}
        </ul>
      ) : null}

      <form className="space-y-3" onSubmit={onSubmit}>
        <p className="text-sm font-medium text-slate-800">
          {mine ? 'Обновить свой отзыв по курсу' : 'Оставить отзыв по курсу'}
        </p>
        <label className={labelClass} htmlFor={`${formId}-effort`}>
          Трудозатраты за курс, минут
          <input
            id={`${formId}-effort`}
            className={fieldClass}
            inputMode="numeric"
            value={effortText}
            onChange={(event) => setEffortText(event.target.value)}
            placeholder="например 180"
          />
        </label>
        <label className={labelClass} htmlFor={`${formId}-difficulty`}>
          Сложность ({DIFFICULTY_MIN}…{DIFFICULTY_MAX})
          <input
            id={`${formId}-difficulty`}
            className={fieldClass}
            inputMode="numeric"
            value={difficultyText}
            onChange={(event) => setDifficultyText(event.target.value)}
            placeholder="1 — легко, 5 — очень тяжело"
          />
        </label>
        <label className={labelClass} htmlFor={`${formId}-comment`}>
          Комментарий (без персональных данных)
          <textarea
            id={`${formId}-comment`}
            className={`${fieldClass} min-h-20`}
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            maxLength={2000}
          />
        </label>
        {formError ? <p className="text-sm text-red-700" role="alert">{formError}</p> : null}
        <div className="flex flex-wrap gap-3">
          <button className={buttonClass} type="submit" disabled={saving}>
            {saving ? 'Сохранение…' : mine ? 'Сохранить отзыв' : 'Отправить отзыв'}
          </button>
          {mine ? (
            <button className={secondaryButtonClass} type="button" disabled={saving} onClick={() => void onDelete()}>
              Удалить мой отзыв
            </button>
          ) : null}
        </div>
      </form>
    </section>
  )
}

function parseOptionalInt(
  raw: string,
  parse: (value: number) => { success: true; data: number } | { success: false },
): { value: number | null; error: boolean } {
  const trimmed = raw.trim()
  if (!trimmed) return { value: null, error: false }
  if (!/^\d+$/.test(trimmed)) return { value: null, error: true }
  const result = parse(Number(trimmed))
  return result.success ? { value: result.data, error: false } : { value: null, error: true }
}
