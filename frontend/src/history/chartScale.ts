import { formatDay } from '../day.ts'
import type { Snapshot } from './api.ts'

const DAY = 24 * 60 * 60 * 1000

/**
 * From the oldest. `time` puts every point at its date, however far apart the snapshots are. `dot` marks the newest
 * one and those that are not lost in a dense line, so that a line over an empty year does not look like measured data.
 */
export function toPoints(snapshots: Snapshot[]) {
  const points = snapshots.map(({ date, total }) => ({ date, total, time: Date.parse(date) })).reverse()
  const near = (points[points.length - 1].time - points[0].time) / 30
  const apart = (i: number) => i > 0 && i < points.length && points[i].time - points[i - 1].time > near
  return points.map((point, i) => ({ ...point, dot: i === points.length - 1 || apart(i) || apart(i + 1) }))
}

/** How many months can be between two marks. */
const MONTHS = [1, 3, 6, 12, 24, 60, 120]

/** From the first snapshot to the last one, with two to five marks, on the first days of months or years if possible. */
export function timeScale(from: number, to: number) {
  // A single point needs some width around it.
  if (from === to) return { domain: [from - DAY, to + DAY], ticks: [from], format: exactDay }
  const decade = Math.floor(new Date(from).getUTCFullYear() / 10) * 10
  for (const step of MONTHS) {
    const ticks: number[] = []
    for (let month = 0; Date.UTC(decade, month) <= to; month += step) {
      const time = Date.UTC(decade, month)
      if (time >= from) ticks.push(time)
    }
    if (ticks.length >= 2 && ticks.length <= 5) return { domain: [from, to], ticks, format: step < 12 ? month : year }
  }
  return { domain: [from, to], ticks: [from, to], format: exactDay }
}

const exactDay = (time: number) => formatDay(new Date(time).toISOString())
const month = (time: number) => `${new Date(time).getUTCMonth() + 1}/${new Date(time).getUTCFullYear()}`
const year = (time: number) => `${new Date(time).getUTCFullYear()}`

/**
 * From 0, so that the curve is as high against the goal as the progress says. A goal that would leave the curve less
 * than half of the height is not drawn, otherwise a distant one would press it flat.
 */
export function amountScale(totals: number[], goal?: number) {
  const highest = Math.max(...totals)
  const goalInside = goal !== undefined && goal <= 2 * highest
  const top = Math.max(highest, goalInside ? goal : 0) || 1
  const power = 10 ** Math.floor(Math.log10(top / 4))
  const step = [1, 2, 2.5, 5, 10].map((n) => n * power).find((n) => n * 4 >= top)!
  const ticks = Array.from({ length: Math.ceil(top / step) + 1 }, (_, i) => i * step)
  return { ticks, goalInside }
}
