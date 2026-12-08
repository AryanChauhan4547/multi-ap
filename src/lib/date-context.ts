export function buildRuntimeDateContext(userTimezone?: string, now = new Date()): string {
  const fallbackTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  let tz = fallbackTz
  if (userTimezone && userTimezone.trim()) {
    try {
      Intl.DateTimeFormat(undefined, { timeZone: userTimezone.trim() })
      tz = userTimezone.trim()
    } catch {
      tz = fallbackTz
    }
  }

  const fullDate = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: tz,
  }).format(now)

  const localTime = new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
    timeZone: tz,
  }).format(now)

  const isoDate = new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: tz,
  }).format(now)

  return [
    `[Verified System Date & Time]`,
    `Today's date: ${fullDate} (ISO: ${isoDate})`,
    `Current time: ${localTime} (Timezone: ${tz})`,
    `Instructions:`,
    `- Always treat ${fullDate} (${isoDate}) as the exact current date. Never state or guess an older date such as May 21, 2024.`,
    `- Never fabricate claims about your training cutoff date or pretend offline guesses are live data.`,
    `- When [Live Web Sources] are provided, cite them as [1], [2], etc. and note retrieval timestamps or uncertainty when appropriate. If no live sources were retrieved for a real-time event, state honestly that live retrieval returned no sources.`,
  ].join('\n')
}
