import assert from 'node:assert/strict'
import test from 'node:test'
import {
  dateTimeLocalToSql,
  currentDateInTimeZone,
  formatDate,
  formatDateTime,
  parseDateTimeLocal,
  parseDatabaseDateTime,
} from '../src/date-time.js'

test('formats database dates as day/month/year', () => {
  assert.equal(formatDate('2026-12-01'), '01/12/2026')
})

test('interprets database DATETIME values as Asia/Kolkata wall time', () => {
  const parsed = parseDatabaseDateTime('2026-12-01 10:00:00')

  assert.equal(parsed.toISOString(), '2026-12-01T04:30:00.000Z')
  assert.equal(formatDateTime('2026-12-01 10:00:00'), '01/12/2026 10:00 IST')
  assert.equal(formatDateTime('2026-12-01 10:00:00.123456'), '01/12/2026 10:00 IST')
})

test('formats UTC timestamps in Asia/Kolkata', () => {
  assert.equal(formatDateTime('2026-12-01T04:30:00.000Z'), '01/12/2026 10:00 IST')
})

test('derives business dates in Asia/Kolkata', () => {
  assert.equal(currentDateInTimeZone(new Date('2026-12-01T20:00:00.000Z')), '2026-12-02')
})

test('validates and stores datetime-local values as Asia/Kolkata wall time', () => {
  const parsed = parseDateTimeLocal('2026-12-01T10:00')

  assert.equal(parsed.toISOString(), '2026-12-01T04:30:00.000Z')
  assert.equal(dateTimeLocalToSql('2026-12-01T10:00'), '2026-12-01 10:00:00')
  assert.equal(parseDateTimeLocal('2026-02-30T10:00'), null)
  assert.equal(parseDateTimeLocal('2026-12-01T24:00'), null)
})
