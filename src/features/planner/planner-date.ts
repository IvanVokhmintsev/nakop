import { APP_TIMEZONE } from '@/domain/scheduling'

const formatter = new Intl.DateTimeFormat('ru-RU', { timeZone: APP_TIMEZONE, weekday: 'short', day: 'numeric', month: 'long' })
const deadlineFormat = new Intl.DateTimeFormat('ru-RU', { timeZone: APP_TIMEZONE, day: 'numeric', month: 'long' })

export function dayLabel(date: string) {
  return formatter.format(new Date(`${date}T00:00:00Z`))
}

export function formatDeadlines(message: string) {
  return message.replace(/\b\d{4}-\d{2}-\d{2}\b/g, (date) => deadlineFormat.format(new Date(`${date}T00:00:00Z`)))
}
