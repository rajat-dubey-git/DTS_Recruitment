export const APP_TIME_ZONE = 'Asia/Kolkata'

type DateValue = string | Date | null | undefined

const dateOnlyPattern = /^(\d{4})-(\d{2})-(\d{2})/

function formatParts(date: Date, options: Intl.DateTimeFormatOptions) {
  return Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { timeZone: APP_TIME_ZONE, ...options })
      .formatToParts(date)
      .map(({ type, value }) => [type, value]),
  )
}

export function dateInputValue(value: DateValue) {
  if (!value) return ''
  const raw = value instanceof Date ? value.toISOString() : value
  const match = dateOnlyPattern.exec(raw)
  if (match) return `${match[1]}-${match[2]}-${match[3]}`

  const date = new Date(raw)
  if (Number.isNaN(date.getTime())) return ''
  const parts = formatParts(date, { year: 'numeric', month: '2-digit', day: '2-digit' })
  return `${parts.year}-${parts.month}-${parts.day}`
}

export function formatDate(value: DateValue) {
  if (!value) return '—'
  const raw = value instanceof Date ? value.toISOString() : value
  const match = dateOnlyPattern.exec(raw)
  if (match) return `${match[3]}/${match[2]}/${match[1]}`

  const date = new Date(raw)
  if (Number.isNaN(date.getTime())) return raw
  const parts = formatParts(date, { year: 'numeric', month: '2-digit', day: '2-digit' })
  return `${parts.day}/${parts.month}/${parts.year}`
}

export function formatDateTime(value: DateValue) {
  if (!value) return '—'
  const raw = value instanceof Date ? value.toISOString() : value
  const mysqlDateTime = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,6}))?)?$/.exec(raw)
  const explicitZone = /(?:Z|[+-]\d{2}:\d{2})$/i.test(raw)
  if (!mysqlDateTime && !explicitZone) return raw
  const mysqlWallTime = mysqlDateTime
    ? `${mysqlDateTime[1]}T${mysqlDateTime[2]}:${mysqlDateTime[3]}:${mysqlDateTime[4] ?? '00'}${mysqlDateTime[5] ? `.${mysqlDateTime[5].slice(0, 3).padEnd(3, '0')}` : ''}+05:30`
    : raw
  const date = new Date(mysqlWallTime)
  if (Number.isNaN(date.getTime())) return raw

  const parts = formatParts(date, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
  return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute} IST`
}

export function dateTimeTimestamp(value: DateValue) {
  if (!value) return Number.NaN
  const raw = value instanceof Date ? value.toISOString() : value
  const mysqlDateTime = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,6}))?)?$/.exec(raw)
  const explicitZone = /(?:Z|[+-]\d{2}:\d{2})$/i.test(raw)
  if (!mysqlDateTime && !explicitZone) return Number.NaN
  const mysqlWallTime = mysqlDateTime
    ? `${mysqlDateTime[1]}T${mysqlDateTime[2]}:${mysqlDateTime[3]}:${mysqlDateTime[4] ?? '00'}${mysqlDateTime[5] ? `.${mysqlDateTime[5].slice(0, 3).padEnd(3, '0')}` : ''}+05:30`
    : raw
  const date = new Date(mysqlWallTime)
  return date.getTime()
}

export function dateTimeInputValue(hoursFromNow = 0) {
  const date = new Date(Date.now() + hoursFromNow * 60 * 60 * 1000)
  const parts = formatParts(date, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`
}

export function todayDateInputValue() {
  return dateTimeInputValue().slice(0, 10)
}

export function addDaysToDateInput(value: string, days: number) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return value
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + days))
  return date.toISOString().slice(0, 10)
}
