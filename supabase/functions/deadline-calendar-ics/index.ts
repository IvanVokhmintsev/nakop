/**
 * Public iCalendar feed for Apple Calendar / Yandex / Google subscriptions.
 * Auth: secret token query param (calendars do not send JWTs). verify_jwt=false.
 */
import { createClient } from 'jsr:@supabase/supabase-js@2'

interface FeedRow {
  assessment_id: string
  title: string
  due_date: string
  course_id: string
  course_title: string
  group_id: string
  group_name: string
}

const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders })
  }
  if (req.method !== 'GET') {
    return new Response('Method Not Allowed', { status: 405, headers: corsHeaders })
  }

  const url = new URL(req.url)
  const token = (url.searchParams.get('token') ?? '').trim().toLowerCase()
  if (!/^[0-9a-f]{64}$/.test(token)) {
    return new Response('Unauthorized', { status: 401, headers: corsHeaders })
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!supabaseUrl || !serviceKey) {
    return new Response('Server misconfigured', { status: 500, headers: corsHeaders })
  }

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  const { data, error } = await admin.rpc('calendar_feed_deadlines', { p_token: token })
  if (error) {
    const status = error.code === '42501' || /недействительн/i.test(error.message) ? 401 : 500
    return new Response(status === 401 ? 'Unauthorized' : 'Feed error', {
      status,
      headers: corsHeaders,
    })
  }

  const rows = (data ?? []) as FeedRow[]
  const ics = buildIcs(rows)
  return new Response(ics, {
    status: 200,
    headers: {
      ...corsHeaders,
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'inline; filename="adss-deadlines.ics"',
      'Cache-Control': 'no-cache, max-age=0',
    },
  })
})

function buildIcs(rows: FeedRow[]): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'CALSCALE:GREGORIAN',
    'PRODID:-//ADSS//nakop//RU',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:ADSS дедлайны',
    'X-PUBLISHED-TTL:PT1H',
  ]

  for (const row of rows) {
    const start = row.due_date.replaceAll('-', '')
    const end = nextDateValue(row.due_date)
    const description = escapeIcs(`${row.course_title}\\n${row.group_name}\\nДедлайн ADSS (срок включительно)`)
    lines.push(
      'BEGIN:VEVENT',
      `UID:adss-deadline-${row.assessment_id}@adss.local`,
      `DTSTAMP:${utcStamp()}`,
      `DTSTART;VALUE=DATE:${start}`,
      `DTEND;VALUE=DATE:${end}`,
      `SUMMARY:${escapeIcs(row.title)}`,
      `DESCRIPTION:${description}`,
      'STATUS:CONFIRMED',
      'TRANSP:TRANSPARENT',
      'END:VEVENT',
    )
  }

  lines.push('END:VCALENDAR', '')
  return lines.join('\r\n')
}

function nextDateValue(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  const next = new Date(Date.UTC(y!, (m ?? 1) - 1, (d ?? 1) + 1))
  const year = next.getUTCFullYear()
  const month = String(next.getUTCMonth() + 1).padStart(2, '0')
  const day = String(next.getUTCDate()).padStart(2, '0')
  return `${year}${month}${day}`
}

function utcStamp(): string {
  return new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')
}

function escapeIcs(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n')
}
