/**
 * Public iCalendar feed for Apple Calendar / Yandex / Google subscriptions.
 * Auth: secret token query param (calendars do not send JWTs). verify_jwt=false.
 */
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { buildDeadlineFeedIcs } from '../../../src/domain/deadline-feed-ics.ts'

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
  const ics = buildDeadlineFeedIcs(rows.map((row) => ({
    assessmentId: row.assessment_id,
    title: row.title,
    dueDate: String(row.due_date).slice(0, 10),
    courseTitle: row.course_title,
    groupName: row.group_name,
  })))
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

