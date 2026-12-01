const APP_TIME_ZONE = 'Asia/Kolkata'
const IST_OFFSET_MINUTES = 5 * 60 + 30
const dateTimeLocalPattern = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/

function utcMillis(year, month, day, hour = 0, minute = 0, second = 0, millisecond = 0) {
  const date = new Date(Date.UTC(year, month - 1, day, hour, minute, second, millisecond))
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day
    || date.getUTCHours() !== hour || date.getUTCMinutes() !== minute
    || date.getUTCSeconds() !== second || date.getUTCMilliseconds() !== millisecond) {
    return null
  }
  return date.getTime()
}

export function parseDateTimeLocal(value) {
  if (typeof value !== 'string') return null
  const match = dateTimeLocalPattern.exec(value)
  if (!match) return null

  const [, yearText, monthText, dayText, hourText, minuteText] = match
  const localMillis = utcMillis(
    Number(yearText),
    Number(monthText),
    Number(dayText),
    Number(hourText),
    Number(minuteText),
  )
  if (localMillis === null) return null
  return new Date(localMillis - IST_OFFSET_MINUTES * 60 * 1000)
}

export function dateTimeLocalToSql(value) {
  return parseDateTimeLocal(value) ? `${value.replace('T', ' ')}:00` : null
}

export function parseDatabaseDateTime(value) {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value
  if (typeof value !== 'string') return null

  const match = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,6}))?)?$/.exec(value)
  if (!match) {
    if (!/(?:Z|[+-]\d{2}:\d{2})$/i.test(value)) return null
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? null : date
  }

  const [, yearText, monthText, dayText, hourText, minuteText, secondText = '0', fraction = '0'] = match
  const millisecondText = fraction.slice(0, 3).padEnd(3, '0')
  const parts = [yearText, monthText, dayText, hourText, minuteText, secondText, millisecondText].map(Number)
  const localMillis = utcMillis(...parts)
  if (localMillis === null) return null
  return new Date(localMillis - IST_OFFSET_MINUTES * 60 * 1000)
}

export function formatDate(value) {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return String(value)
    return new Intl.DateTimeFormat('en-GB', {
      timeZone: APP_TIME_ZONE,
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(value)
  }
  if (typeof value !== 'string' || value.length === 0) return '—'

  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  if (match) return `${match[3]}/${match[2]}/${match[1]}`
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: APP_TIME_ZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(date)
}

export function formatDateTime(value) {
  const date = parseDatabaseDateTime(value)
  if (!date) return typeof value === 'string' ? value : '—'
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: APP_TIME_ZONE,
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(date).map(({ type, value: partValue }) => [type, partValue]),
  )
  return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute} IST`
}

export function currentDateInTimeZone(now = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: APP_TIME_ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(now).map(({ type, value }) => [type, value]),
  )
  return `${parts.year}-${parts.month}-${parts.day}`
}
