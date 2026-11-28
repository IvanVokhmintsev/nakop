import { useState, type FormEvent } from 'react'
import type { AdssRepository } from '@/data/repositories'
import { applyCourseImport } from '@/data/apply-course-import'
import { parseHseCourseImport, type HseCourseImportDraft } from '@/domain/hse-course-import'
import { formatModulesLabel } from '@/domain/hse-modules'
import { formatWeightPercent } from './weight-sum'
import { buttonClass, fieldClass, labelClass, secondaryButtonClass } from './ui'
import type { Course } from '@/domain/types'

export interface HseCourseImportProps {
  repository: AdssRepository
  userId: string
  groupId: string
  onImported: (course: Course) => void
}

export function HseCourseImport({
  repository,
  userId,
  groupId,
  onImported,
}: HseCourseImportProps) {
  const [sourceUrl, setSourceUrl] = useState('https://www.hse.ru/ba/bi/courses/')
  const [html, setHtml] = useState('')
  const [draft, setDraft] = useState<HseCourseImportDraft | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  function runParse(event?: FormEvent) {
    event?.preventDefault()
    setError('')
    try {
      const next = parseHseCourseImport(html, {
        sourceUrl: sourceUrl.trim() || null,
      })
      setDraft(next)
      if (!next.extract.title) {
        setError('Не удалось найти название курса — вставьте HTML карточки целиком')
      }
    } catch (err) {
      setDraft(null)
      setError(err instanceof Error ? err.message : 'Ошибка разбора')
    }
  }

  async function apply(event: FormEvent) {
    event.preventDefault()
    if (!draft) return
    setBusy(true)
    setError('')
    try {
      const applied = await applyCourseImport(repository, userId, groupId, draft)
      onImported(applied.course)
      setHtml('')
      setDraft(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Не удалось сохранить импорт')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="space-y-3 rounded-md border border-slate-200 p-4">
      <div>
        <h3 className="text-base font-semibold">Импорт с карточки HSE</h3>
        <p className="mt-1 text-sm text-slate-600">
          Откройте публичную страницу курса (например микроэкономику), сохраните HTML
          или скопируйте исходный код страницы и вставьте ниже. Браузер не может сам
          скачать hse.ru из‑за CORS — нужен HTML или CLI-скрипт.
        </p>
      </div>

      <form className="grid gap-3 md:grid-cols-2" onSubmit={runParse}>
        <label className={`${labelClass} md:col-span-2`}>
          URL источника
          <input
            className={fieldClass}
            value={sourceUrl}
            onChange={(event) => setSourceUrl(event.target.value)}
            placeholder="https://www.hse.ru/ba/bi/courses/1163603025.html"
          />
        </label>
        <label className={`${labelClass} md:col-span-2`}>
          HTML карточки курса
          <textarea
            className={`${fieldClass} min-h-36 font-mono text-xs`}
            value={html}
            onChange={(event) => setHtml(event.target.value)}
            placeholder="Вставьте HTML страницы курса HSE…"
            required
          />
        </label>
        <button type="submit" className={secondaryButtonClass} disabled={!html.trim()}>
          Разобрать
        </button>
      </form>

      {error ? <p className="text-sm text-red-700" role="alert">{error}</p> : null}

      {draft ? (
        <form className="space-y-3 border-t border-slate-200 pt-3" onSubmit={(e) => void apply(e)}>
          <div className="text-sm">
            <p>
              <span className="font-medium">{draft.course.title}</span>
              {' · '}
              {draft.course.term}
              {' · '}
              {formatModulesLabel(draft.course.modules)}
              {draft.course.teacherName ? ` · ${draft.course.teacherName}` : ''}
            </p>
            <p className="text-slate-600">
              Формула: {draft.course.gradingSupported ? 'поддерживается' : 'не поддерживается'}
              {draft.selectedFormula ? ` · ${draft.selectedFormula.periodLabel}` : ''}
            </p>
          </div>

          {draft.assessments.length > 0 ? (
            <ul className="space-y-1 text-sm">
              {draft.assessments.map((item) => (
                <li key={`${item.title}-${item.weightBps}`}>
                  {item.title}
                  {' — '}
                  {formatWeightPercent(item.weightBps)}
                  {item.module !== null ? ` · модуль ${item.module}` : ''}
                  {item.dueDate ? ` · до ${item.dueDate}` : ''}
                  {item.blockingMinScore !== null ? ' · блокирующий' : ''}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-600">Элементы контроля не будут созданы.</p>
          )}

          {draft.warnings.length > 0 ? (
            <ul className="list-disc space-y-1 pl-5 text-sm text-amber-800">
              {draft.warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          ) : null}

          <button
            type="submit"
            className={buttonClass}
            disabled={busy || !draft.importable}
          >
            {busy ? 'Сохранение…' : 'Создать курс в группе'}
          </button>
        </form>
      ) : null}
    </section>
  )
}
