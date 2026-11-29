/** Row shape of `calendar_feed_deadlines` after the date is normalized to YYYY-MM-DD. */
export interface DeadlineFeedRow {
  assessmentId: string
  title: string
  dueDate: string
  courseTitle: string
  groupName: string
}

/**
 * iCalendar document served to Apple Calendar, Yandex and Google.
 * All-day DATE values: DTEND is the exclusive next day, so the deadline stays
 * on the inclusive Europe/Moscow calendar date and does not shift by timezone.
 */
export function buildDeadlineFeedIcs(
  rows: readonly DeadlineFeedRow[],
  options: { now?: Date } = {},
): string {
  const stamp = utcStamp(options.now ?? new Date())
  const sorted = [...rows].sort(
    (left, right) =>
      left.dueDate.localeCompare(right.dueDate)
      || left.title.localeCompare(right.title, 'ru')
      || left.assessmentId.localeCompare(right.assessmentId),
  )

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'CALSCALE:GREGORIAN',
    'PRODID:-//ADSS//nakop//RU',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:ADSS дедлайны',
    'X-PUBLISHED-TTL:PT1H',
  ]

  for (const row of sorted) {
    const dueDate = row.dueDate.slice(0, 10)
    const description = escapeIcs(
      [row.courseTitle, row.groupName, 'Дедлайн ADSS (срок включительно)'].join('\n'),
    )
    lines.push(
      'BEGIN:VEVENT',
      `UID:adss-deadline-${row.assessmentId}@adss.local`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${dueDate.replaceAll('-', '')}`,
      `DTEND;VALUE=DATE:${nextDateValue(dueDate)}`,
      `SUMMARY:${escapeIcs(row.title)}`,
      `DESCRIPTION:${description}`,
      'STATUS:CONFIRMED',
      'TRANSP:TRANSPARENT',
      'END:VEVENT',
    )
  }

  lines.push('END:VCALENDAR', '')
  return foldIcsLines(lines.join('\r\n'))
}

function nextDateValue(isoDate: string): string {
  const [yearText, monthText, dayText] = isoDate.split('-')
  const next = new Date(Date.UTC(Number(yearText), Number(monthText) - 1, Number(dayText) + 1))
  const month = String(next.getUTCMonth() + 1).padStart(2, '0')
  const day = String(next.getUTCDate()).padStart(2, '0')
  return `${next.getUTCFullYear()}${month}${day}`
}

function utcStamp(now: Date): string {
  return now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')
}

function escapeIcs(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n')
}

/** RFC 5545: a content line should stay within 75 octets. */
function foldIcsLines(text: string): string {
  const encoder = new TextEncoder()
  const decoder = new TextDecoder()
  return text
    .split('\r\n')
    .flatMap((line) => {
      const bytes = encoder.encode(line)
      if (bytes.length <= 75) return [line]
      const parts: string[] = []
      let offset = 0
      let first = true
      while (offset < bytes.length) {
        const budget = first ? 75 : 74
        let end = Math.min(offset + budget, bytes.length)
        while (end > offset && (bytes[end]! & 0xc0) === 0x80) end -= 1
        if (end === offset) end = Math.min(offset + budget, bytes.length)
        const chunk = decoder.decode(bytes.subarray(offset, end))
        parts.push(first ? chunk : ` ${chunk}`)
        offset = end
        first = false
      }
      return parts
    })
    .join('\r\n')
}
