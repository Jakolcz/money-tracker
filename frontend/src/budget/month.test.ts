import { afterEach, expect, test, vi } from 'vitest'
import { currentMonth, isMonth, monthName, shiftMonth } from './month.ts'

afterEach(() => vi.useRealTimers())

test.each([
  ['2026-12-31T22:59:59Z', '2026-12'],
  ['2026-12-31T23:00:00Z', '2027-01'],
  ['2027-06-30T22:00:00Z', '2027-07'],
])('at %s it is %s in Prague', (now, month) => {
  vi.useFakeTimers({ now: new Date(now) })
  expect(currentMonth()).toBe(month)
})

test('moves over the end of a year in both directions', () => {
  expect(shiftMonth('2026-12', 1)).toBe('2027-01')
  expect(shiftMonth('2027-01', -1)).toBe('2026-12')
})

test('names the month in Czech', () => {
  expect(monthName('2027-01')).toBe('leden 2027')
})

test.each(['2027-13', '2027-00', '2027-1', '27-01', 'sablona', '2027-01-01', '0999-12'])('%s is not a month', (text) => {
  expect(isMonth(text)).toBe(false)
})
