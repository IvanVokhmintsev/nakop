/** Build HTTPS + webcal URLs for a personal ADSS deadline feed. */
export function buildCalendarFeedUrls(supabaseUrl: string, token: string): {
  httpsUrl: string
  webcalUrl: string
} {
  const base = supabaseUrl.replace(/\/+$/, '')
  const httpsUrl = `${base}/functions/v1/deadline-calendar-ics?token=${encodeURIComponent(token)}`
  const webcalUrl = httpsUrl.replace(/^https:/i, 'webcal:').replace(/^http:/i, 'webcal:')
  return { httpsUrl, webcalUrl }
}

export function isCalendarFeedToken(value: string): boolean {
  return /^[0-9a-f]{64}$/i.test(value.trim())
}
