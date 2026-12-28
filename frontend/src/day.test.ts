import { afterEach, expect, test, vi } from 'vitest'
import { formatDay, formatDaysLeft, formatDuration, today } from './day.ts'

afterEach(() => vi.useRealTimers())

test('days are those of Prague, also just after midnight', () => {
  vi.useFakeTimers({ now: new Date('2026-12-31T23:30:00Z') })
  expect(today()).toBe('2027-01-01')
  expect(formatDay('2026-12-22T23:00:00Z')).toBe('23.\u00a012.\u00a02026')
})

test('a date without time stays the same day', () => {
  expect(formatDay('2026-11-02')).toBe('2.\u00a011.\u00a02026')
})

test.each([
  [368, 'za 368 dní'],
  [1, 'zítra'],
  [0, 'dnes'],
  [-1, 'včera'],
  [-5, 'před 5 dny'],
])('%d days left is %s', (days, expected) => {
  expect(formatDaysLeft(days)).toBe(expected)
})

test('a duration is always a number of days', () => {
  expect([88, 2, 1].map(formatDuration)).toEqual(['za 88 dní', 'za 2 dny', 'za 1 den'])
})
