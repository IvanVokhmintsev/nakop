import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'
import type { DayAllocation } from '@/domain/types'
import { availableMinutesSchema } from '@/domain/validation'
import { dayLabel } from './planner-date'

export interface CapacityChange {
  date: string
  minutes: number
}

interface Props {
  days: DayAllocation[]
  onSave: (changes: CapacityChange[]) => Promise<string[]>
  onClose: (saved: boolean) => void
}

export function CapacityEditor({ days, onSave, onClose }: Props) {
  const [date, setDate] = useState(days[0]!.date)
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [errorDate, setErrorDate] = useState('')
  const select = useRef<HTMLSelectElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const dayId = useId()
  const minutesId = useId()
  const hintId = useId()
  const errorId = useId()
  const selected = days.find((day) => day.date === date)!
  const value = drafts[date] ?? selected.availableMinutes?.toString() ?? ''

  useEffect(() => { select.current?.focus() }, [])
  useEffect(() => {
    if (error && !saving) input.current?.focus()
  }, [error, saving])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (saving) return
    const changes: CapacityChange[] = []
    for (const day of days) {
      const draft = drafts[day.date]?.trim()
      if (draft === undefined || draft === (day.availableMinutes?.toString() ?? '')) continue
      const parsed = availableMinutesSchema.safeParse(/^\d+$/.test(draft) ? Number(draft) : NaN)
      if (!parsed.success) {
        setDate(day.date)
        setErrorDate(day.date)
        setError(`${dayLabel(day.date)}. Введите целое число от 0 до 1440. Для дня без времени укажите 0.`)
        input.current?.focus()
        return
      }
      if (parsed.data !== day.availableMinutes) changes.push({ date: day.date, minutes: parsed.data })
    }
    if (changes.length === 0) {
      onClose(false)
      return
    }

    setSaving(true)
    setError('')
    try {
      const failed = await onSave(changes)
      if (failed.length === 0) {
        onClose(true)
        return
      }
      setDrafts(Object.fromEntries(failed.map((key) => [key, drafts[key]!])))
      setDate(failed[0]!)
      setErrorDate(failed[0]!)
      const saved = failed.length < changes.length ? 'Остальные изменения сохранены. ' : ''
      setError(`Не удалось сохранить время за ${failed.map(dayLabel).join(', ')}. ${saved}Повторите сохранение.`)
    } catch {
      setErrorDate(date)
      setError('Не удалось сохранить время. Проверьте соединение и повторите сохранение.')
    } finally {
      setSaving(false)
    }
  }

  const fieldClass = 'mt-1 block min-h-11 w-full rounded-md border border-slate-400 bg-white px-3 text-base text-slate-950 focus-visible:outline-indigo-700'
  return (
    <form className="mt-4 border-t border-slate-200 pt-4" aria-label="Моё время на учёбу" onSubmit={submit}>
      <p id={hintId} className="mb-3 text-sm text-slate-600">
        Можно изменить несколько дней и сохранить вместе. 0 означает день без времени на учёбу.
      </p>
      <fieldset disabled={saving} className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-3">
        <div>
          <label htmlFor={dayId} className="text-sm font-medium">День</label>
          <select id={dayId} ref={select} name="day" className={fieldClass} value={date} onChange={(event) => setDate(event.target.value)}>
            {days.map((day) => {
              const minutes = drafts[day.date] ?? day.availableMinutes?.toString()
              return <option key={day.date} value={day.date}>
                {dayLabel(day.date)} · {minutes ? `${minutes} мин` : 'не указано'}
              </option>
            })}
          </select>
        </div>
        <div>
          <label htmlFor={minutesId} className="text-sm font-medium">Минуты</label>
          <input id={minutesId} ref={input} name="minutes" inputMode="numeric" autoComplete="off" className={fieldClass}
            value={value} placeholder="Напр. 90" aria-invalid={Boolean(error && errorDate === date)}
            aria-describedby={error ? errorId : hintId}
            onChange={(event) => {
              const minutes = event.target.value
              setDrafts((current) => ({ ...current, [date]: minutes }))
              setError('')
            }} />
        </div>
      </fieldset>
      {error && <p id={errorId} role="alert" className="mt-3 text-sm text-red-800">{error}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button type="submit" disabled={saving}>{saving ? 'Сохраняем…' : 'Сохранить время'}</Button>
        <Button variant="ghost" disabled={saving} onClick={() => onClose(false)}>Отмена</Button>
      </div>
    </form>
  )
}
