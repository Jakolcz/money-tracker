import { describe, expect, test } from 'vitest'
import type { Snapshot } from './api.ts'
import { amountScale, timeScale, toPoints } from './chartScale.ts'

const DAY = 24 * 60 * 60 * 1000
const snapshot = (date: string, total: number): Snapshot => ({ date, total, change: null, changePercent: null, types: [] })

/** The marks as they are written under the chart. */
function marks(from: string, to: string) {
  const { ticks, format } = timeScale(Date.parse(from), Date.parse(to))
  return ticks.map((tick) => format(tick).replace(/\s/g, ' '))
}

test('points go from the oldest and are as far apart as their dates', () => {
  const points = toPoints([snapshot('2027-01-15', 3), snapshot('2026-07-15', 2), snapshot('2026-07-08', 1)])
  expect(points.map(({ total }) => total)).toEqual([1, 2, 3])
  expect(points.map(({ time }) => (time - points[0].time) / DAY)).toEqual([0, 7, 191])
})

test('dots mark the newest point and those that stand apart, not the rest of a dense line', () => {
  const day = (days: number) => new Date(Date.parse('2024-01-01') + days * DAY).toISOString().slice(0, 10)
  const dots = (days: number[]) => toPoints(days.map((each) => snapshot(day(each), 1)).reverse()).map(({ dot }) => dot)
  const weeks = Array.from({ length: 40 }, (_, i) => i * 7)
  // Both ends of a long gap have one.
  expect(dots([...weeks, 400, 500])).toEqual([...weeks.slice(1).map(() => false), true, true, true])
  expect(dots(weeks)).toEqual([...weeks.slice(1).map(() => false), true])
  expect(dots([0, 100, 200])).toEqual([true, true, true])
  expect(dots([0])).toEqual([true])
})

describe('time axis', () => {
  test('ends at the first and the last snapshot', () => {
    const [from, to] = [Date.parse('2023-02-10'), Date.parse('2026-12-28')]
    expect(timeScale(from, to).domain).toEqual([from, to])
  })

  test.each([
    ['2023-02-10', '2026-12-28', ['2024', '2025', '2026']],
    ['1999-03-07', '2026-12-28', ['2000', '2010', '2020']],
    ['2024-01-01', '2027-01-01', ['2024', '2025', '2026', '2027']],
    ['2026-03-27', '2026-12-28', ['4/2026', '7/2026', '10/2026']],
    ['2025-12-20', '2026-04-03', ['1/2026', '2/2026', '3/2026', '4/2026']],
    // Too short for two first days of a month.
    ['2026-12-21', '2026-12-28', ['21. 12. 2026', '28. 12. 2026']],
    ['2026-12-28', '2026-12-28', ['28. 12. 2026']],
  ])('from %s to %s has marks at round dates', (from, to, expected) => {
    expect(marks(from, to)).toEqual(expected)
  })

  test('has two to five marks inside for any length', () => {
    const from = Date.parse('2023-02-10')
    for (let days = 1; days < 20000; days += 13) {
      const { ticks } = timeScale(from, from + days * DAY)
      expect(ticks.length).toBeGreaterThanOrEqual(2)
      expect(ticks.length).toBeLessThanOrEqual(5)
      expect(ticks.every((tick) => tick >= from && tick <= from + days * DAY)).toBe(true)
    }
  })

  test('a single snapshot is in the middle', () => {
    const time = Date.parse('2026-12-28')
    const { domain } = timeScale(time, time)
    expect(domain[0]).toBeLessThan(time)
    expect((domain[0] + domain[1]) / 2).toBe(time)
  })
})

describe('amount axis', () => {
  test.each([
    [[80_000, 100_000, 110_000], undefined, [0, 50_000, 100_000, 150_000]],
    [[1_000_000], undefined, [0, 250_000, 500_000, 750_000, 1_000_000]],
    [[0], undefined, [0, 0.25, 0.5, 0.75, 1]],
    [[110_000], 200_000, [0, 50_000, 100_000, 150_000, 200_000]],
  ])('for %j and the goal %s starts at 0 and has round marks', (totals, goal, expected) => {
    expect(amountScale(totals, goal).ticks).toEqual(expected)
  })

  test.each([
    [undefined, false],
    [50_000, true],
    [200_000, true],
    // The curve would have less than half of the height.
    [200_000.01, false],
    [50_000_000, false],
  ])('a goal of %s next to 100 000 is drawn: %s', (goal, inside) => {
    const { goalInside, ticks } = amountScale([80_000, 100_000], goal)
    expect(goalInside).toBe(inside)
    expect(ticks.at(-1)).toBe(goal === 200_000 ? 200_000 : 100_000)
  })
})
