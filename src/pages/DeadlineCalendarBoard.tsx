import { useState } from 'react'
import { Link } from 'react-router-dom'
import { resolveCalendarFeed, type CalendarFeedLinks } from '@/data/calendar-feed'
import { httpUrlSchema } from '@/domain/validation'
import { buildDeadlineCalendarIcs } from '@/domain/deadline-ics'
import { downloadTextFile } from '@/lib/download-text-file'
import { EmptyBlock } from '@/components/StatusBlock'
import type { DashboardDeadline } from './load-dashboard-data'
import {
  buildDeadlineCalendarMonth,
  monthKeyFromDate,
  shiftMonth,
  WEEKDAY_LABELS,
} from './deadline-calendar'

function DeadlineTitle({ item }: { item: DashboardDeadline }) {
  if (item.canOpenCourse === false) return <span className="font-medium">{item.title}</span>
  return (
    <Link className="font-medium underline-offset-2 hover:underline" to={`/g/${item.groupId}/courses/${item.courseId}`}>
      {item.title}
    </Link>
  )
}

export function DeadlineCalendarBoard({
  today,
  nearest,
  following,
  userId,
  subtitle = 'Сегодня отмечено в сетке. Выберите день, чтобы увидеть работы со сроком.',
}: {
  today: string
  nearest: DashboardDeadline | null
  following: DashboardDeadline[]
  /** Needed for personal webcal subscription URL. */
  userId?: string
  subtitle?: string
}) {
  const allDeadlines = nearest ? [nearest, ...following] : []
  const [monthKey, setMonthKey] = useState(() => monthKeyFromDate(nearest?.dueDate ?? today))
  const [selectedDate, setSelectedDate] = useState(() => nearest?.dueDate ?? today)

  const calendar = buildDeadlineCalendarMonth({
    month: monthKey,
    today,
    items: allDeadlines,
  })
  const selectedCell = calendar.weeks.flat().find((cell) => cell.date === selectedDate)
  const selectedItems =
    selectedCell?.items ?? allDeadlines.filter((item) => item.dueDate === selectedDate)

  return (
    <section aria-labelledby="deadline-calendar-heading" className="mt-8">
      <h2 id="deadline-calendar-heading" className="text-lg font-semibold">
        Календарь дедлайнов
      </h2>
      <p className="mt-1 text-sm text-slate-600">{subtitle}</p>

      {nearest ? (
        <p className="mt-3 text-sm text-slate-700">
          Ближайший:{' '}
          <DeadlineTitle item={nearest} />
          {nearest.cohortWide && ' · Весь поток'}
          {nearest.groupName ? ` · ${nearest.groupName}` : ''}
          {' · '}
          <time dateTime={nearest.dueDate}>{formatDeadlineDate(nearest.dueDate, today)}</time>
          {' · '}
          {deadlineOffsetLabel(today, nearest.dueDate)}
        </p>
      ) : (
        <EmptyBlock className="mt-3" title="Ближайших дедлайнов нет">
          У заданий нет сроков начиная с сегодняшнего дня. Срок можно указать в структуре курса.
        </EmptyBlock>
      )}

      <div className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            className="rounded-md border border-slate-300 px-2.5 py-1.5 text-sm font-medium hover:bg-slate-50"
            onClick={() => setMonthKey((current) => shiftMonth(current, -1))}
          >
            Предыдущий
          </button>
          <div className="flex items-center gap-2">
            <p className="text-base font-semibold capitalize" aria-live="polite">
              {calendar.label}
            </p>
            {monthKey !== monthKeyFromDate(today) ? (
              <button
                type="button"
                className="rounded-md border border-slate-300 px-2 py-1 text-xs font-medium hover:bg-slate-50"
                onClick={() => {
                  setMonthKey(monthKeyFromDate(today))
                  setSelectedDate(today)
                }}
              >
                К сегодня
              </button>
            ) : null}
          </div>
          <button
            type="button"
            className="rounded-md border border-slate-300 px-2.5 py-1.5 text-sm font-medium hover:bg-slate-50"
            onClick={() => setMonthKey((current) => shiftMonth(current, 1))}
          >
            Следующий
          </button>
        </div>

        <div
          role="grid"
          aria-label={`Календарь на ${calendar.label}`}
          className="mt-3 grid grid-cols-7 gap-px overflow-hidden rounded-md border border-slate-200 bg-slate-200"
        >
          {WEEKDAY_LABELS.map((label) => (
            <div
              key={label}
              role="columnheader"
              className="bg-slate-50 px-1 py-2 text-center text-xs font-medium uppercase tracking-wide text-slate-500"
            >
              {label}
            </div>
          ))}
          {calendar.weeks.flat().map((cell) => {
            const selected = cell.date === selectedDate
            const hasDeadlines = cell.items.length > 0
            return (
              <button
                key={cell.date}
                type="button"
                role="gridcell"
                aria-selected={selected}
                aria-current={cell.isToday ? 'date' : undefined}
                aria-label={deadlineCellLabel(cell.date, cell.isToday, cell.items.length)}
                onClick={() => {
                  setSelectedDate(cell.date)
                  if (!cell.inCurrentMonth) setMonthKey(monthKeyFromDate(cell.date))
                }}
                className={[
                  'relative flex min-h-14 flex-col items-start gap-1 bg-white px-1.5 py-1.5 text-left sm:min-h-16 sm:px-2',
                  cell.inCurrentMonth ? 'text-slate-900' : 'text-slate-400',
                  selected ? 'bg-slate-100 ring-1 ring-inset ring-slate-400' : 'hover:bg-slate-50',
                ].join(' ')}
              >
                <span
                  className={[
                    'inline-flex h-7 w-7 items-center justify-center rounded-full text-sm font-medium',
                    cell.isToday ? 'bg-slate-900 text-white' : '',
                  ].join(' ')}
                >
                  {cell.dayOfMonth}
                </span>
                {hasDeadlines ? (
                  <span className="flex flex-wrap gap-0.5" aria-hidden="true">
                    {cell.items.slice(0, 3).map((entry) => (
                      <span key={entry.assessmentId} className="h-1.5 w-1.5 rounded-full bg-slate-700" />
                    ))}
                  </span>
                ) : null}
              </button>
            )
          })}
        </div>
        <p className="mt-2 text-xs text-slate-500">
          <span className="mr-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-[10px] font-medium text-white">
            {Number(today.slice(8, 10))}
          </span>
          — сегодняшний день
        </p>
      </div>

      <div className="mt-5">
        <h3 className="text-base font-semibold">
          {formatDeadlineDate(selectedDate, today)}
          {selectedDate === today ? ' · сегодня' : ''}
        </h3>
        {selectedItems.length > 0 ? (
          <ol className="mt-2 divide-y divide-slate-200 border-y border-slate-200">
            {selectedItems.map((item) => {
              const source = httpUrlSchema.safeParse(item.sourceUrl)
              return (
                <li
                  key={item.assessmentId}
                  className="flex flex-col gap-1 py-3 sm:flex-row sm:items-baseline sm:justify-between"
                >
                  <div className="min-w-0">
                    <DeadlineTitle item={item} />
                    <p className="text-sm text-slate-600">
                      {item.courseTitle}
                      {item.groupName ? ` · ${item.groupName}` : ''}
                      {item.cohortWide && ' · Весь поток'}
                    </p>
                    {item.sourceNote && <p className="mt-1 whitespace-pre-wrap break-words text-sm">{item.sourceNote}</p>}
                    {source.success && <a className="text-sm text-indigo-800 underline" href={source.data}
                      target="_blank" rel="noreferrer">Источник</a>}
                  </div>
                  <p className="shrink-0 text-sm text-slate-700">
                    {deadlineOffsetLabel(today, item.dueDate)}
                  </p>
                </li>
              )
            })}
          </ol>
        ) : (
          <p className="mt-2 text-sm text-slate-600">На этот день дедлайнов нет.</p>
        )}
      </div>

      <DeadlineCalendarExport items={allDeadlines} userId={userId} />
    </section>
  )
}

function DeadlineCalendarExport({
  items,
  userId,
}: {
  items: DashboardDeadline[]
  userId?: string
}) {
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [links, setLinks] = useState<CalendarFeedLinks | null>(null)

  function exportIcs() {
    setMessage('')
    if (items.length === 0) {
      setMessage('Нет предстоящих дедлайнов для экспорта.')
      return
    }
    try {
      const ics = buildDeadlineCalendarIcs(items)
      downloadTextFile('adss-deadlines.ics', ics, 'text/calendar;charset=utf-8')
      setMessage(`Снимок скачан · дедлайнов: ${items.length}`)
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Не удалось сформировать файл календаря')
    }
  }

  async function connectSubscription(rotate = false) {
    if (!userId) {
      setMessage('Войдите в аккаунт, чтобы получить ссылку подписки.')
      return
    }
    setBusy(true)
    setMessage('')
    const result = await resolveCalendarFeed(userId, { rotate })
    setBusy(false)
    if (!result.ok) {
      setLinks(null)
      setMessage(result.message)
      return
    }
    setLinks(result.links)
    setMessage(
      result.rotated
        ? 'Ссылка подписки создана. Календарь будет обновляться сам.'
        : 'Ссылка подписки готова. Календарь будет обновляться сам.',
    )
  }

  async function copyUrl(url: string) {
    try {
      await navigator.clipboard.writeText(url)
      setMessage('Ссылка скопирована')
    } catch {
      setMessage('Не удалось скопировать — выделите ссылку вручную')
    }
  }

  return (
    <div className="mt-8 border-t border-slate-200 pt-6">
      <h3 className="text-base font-semibold">Календарь iCloud / Яндекс</h3>
      <p className="mt-1 text-sm text-slate-600">
        Подписка по ссылке: Apple Календарь, Яндекс и Google сами подтягивают изменения дедлайнов.
        Разовый файл <span className="font-mono text-xs">.ics</span> — запасной вариант без
        автообновления.
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="rounded-md border border-slate-900 bg-slate-900 px-3 py-1.5 text-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
          disabled={busy || !userId}
          onClick={() => void connectSubscription(false)}
        >
          {busy ? 'Готовим ссылку…' : 'Получить ссылку подписки'}
        </button>
        <button
          type="button"
          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          disabled={items.length === 0}
          onClick={exportIcs}
        >
          Скачать снимок .ics
        </button>
      </div>

      {links ? (
        <div className="mt-4 space-y-2 rounded-md border border-slate-200 bg-slate-50 p-3">
          <label className="block text-xs font-medium uppercase tracking-wide text-slate-500">
            Ссылка для подписки
          </label>
          <input
            readOnly
            className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs text-slate-800"
            value={links.httpsUrl}
            onFocus={(event) => event.currentTarget.select()}
            aria-label="Ссылка подписки на календарь дедлайнов"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-sm font-medium hover:bg-slate-50"
              onClick={() => void copyUrl(links.httpsUrl)}
            >
              Копировать HTTPS
            </button>
            <button
              type="button"
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-sm font-medium hover:bg-slate-50"
              onClick={() => void copyUrl(links.webcalUrl)}
            >
              Копировать webcal
            </button>
            <a
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-sm font-medium hover:bg-slate-50"
              href={links.webcalUrl}
            >
              Открыть в календаре
            </a>
            <button
              type="button"
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              disabled={busy}
              onClick={() => void connectSubscription(true)}
            >
              Перевыпустить ссылку
            </button>
          </div>
          <p className="text-xs text-slate-500">
            Секрет в ссылке даёт доступ только к вашим дедлайнам. Не публикуйте её. После
            перевыпуска старая подписка перестанет обновляться.
          </p>
        </div>
      ) : null}

      {message ? (
        <p className="mt-3 text-sm text-slate-600" role="status">
          {message}
        </p>
      ) : null}

      <details className="mt-4 text-sm text-slate-600">
        <summary className="cursor-pointer font-medium text-slate-800">
          Как подключить iCloud или Яндекс
        </summary>
        <ul className="mt-2 list-disc space-y-2 pl-5">
          <li>
            <span className="font-medium text-slate-800">Apple Календарь / iCloud:</span> «Файл →
            Новая подписка на календарь…» (Mac) или на iPhone: Календари → «Добавить календарь по
            подписке» — вставьте HTTPS или webcal-ссылку.
          </li>
          <li>
            <span className="font-medium text-slate-800">Яндекс.Календарь:</span> настройки →
            «Импорт» / подписка по URL — вставьте ту же ссылку.
          </li>
          <li>
            <span className="font-medium text-slate-800">Google Календарь:</span> «Другие календари →
            По URL» — HTTPS-ссылка. Либо разово импортируйте файл .ics.
          </li>
        </ul>
        <p className="mt-3 text-xs text-slate-500">
          Подписка обновляется автоматически (обычно раз в час). Снимок .ics — разовый импорт без
          синхронизации.
        </p>
      </details>
    </div>
  )
}

function deadlineCellLabel(date: string, isToday: boolean, count: number): string {
  const base = formatDeadlineDate(date, date)
  const todayMark = isToday ? ', сегодня' : ''
  if (count === 0) return `${base}${todayMark}, без дедлайнов`
  return `${base}${todayMark}, дедлайнов: ${count}`
}

function formatDeadlineDate(dueDate: string, today: string): string {
  const [year, month, day] = dueDate.split('-').map(Number)
  return new Date(Date.UTC(year!, (month ?? 1) - 1, day ?? 1)).toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: dueDate.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric',
    timeZone: 'UTC',
  })
}

function deadlineOffsetLabel(today: string, dueDate: string): string {
  const days = Math.round(
    (Date.parse(`${dueDate}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000,
  )
  if (days <= 0) return 'сегодня'
  if (days === 1) return 'завтра'
  const mod10 = days % 10
  const mod100 = days % 100
  const word =
    mod10 === 1 && mod100 !== 11
      ? 'день'
      : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)
        ? 'дня'
        : 'дней'
  return `через ${days} ${word}`
}
