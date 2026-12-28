import { today } from '../day.ts'
import type { Portfolio } from '../portfolio/api.ts'
import type { GoalRequest, History, Snapshot } from './api.ts'

export type StoredSnapshot = Pick<Snapshot, 'date' | 'total' | 'types'>
type Store = {
  snapshots: StoredSnapshot[]
  goal: GoalRequest | null
  /** What `PUT /snapshots/today` saves the totals of. */
  portfolio: () => Portfolio
}

const DAY = 24 * 60 * 60 * 1000
const round = (number: number) => Number(number.toFixed(2))
const percentOf = (part: number, whole: number) => (whole === 0 ? null : round((part / whole) * 100))
const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / DAY
const isAmount = (value: unknown) => typeof value === 'number' && value >= 0 && value < 1e12 && round(value) === value
const isDate = (date: string) =>
  /^(?!0000)\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date)) &&
  new Date(date).toISOString().startsWith(date)

/**
 * The history API in memory, for tests and for looking at the screen without a backend. It refuses what the contract
 * in plans/005-history/01-history-api.md refuses.
 */
export function stubApi(store: Store) {
  function answer(): History {
    const snapshots = store.snapshots.toSorted((a, b) => b.date.localeCompare(a.date)).map((snapshot, i, all): Snapshot => {
      const previous = all[i + 1]
      const change = previous ? round(snapshot.total - previous.total) : null
      return { ...snapshot, change, changePercent: change === null ? null : percentOf(change, previous.total) }
    })
    const latest = snapshots.at(0)
    const first = snapshots.at(-1)
    const gain = latest && first ? round(latest.total - first.total) : 0
    const { goal } = store
    return {
      snapshots,
      summary: first
        ? { firstDate: first.date, days: daysBetween(first.date, today()), gain, growthPercent: percentOf(gain, first.total) }
        : null,
      goal: goal && {
        ...goal,
        // Rounded down, so that 100 means reached.
        progressPercent: latest ? Math.floor((latest.total * 10000) / goal.amount) / 100 : null,
        missing: latest ? Math.max(0, round(goal.amount - latest.total)) : null,
        daysLeft: daysBetween(today(), goal.targetDate),
      },
    }
  }

  function put(snapshot: StoredSnapshot) {
    store.snapshots = [...store.snapshots.filter(({ date }) => date !== snapshot.date), snapshot]
  }

  function handle(method: string, path: string, body: unknown): [status: number, body?: unknown] {
    if (path === '/api/history' && method === 'GET') return [200, answer()]
    if (path === '/api/goal') {
      if (method === 'DELETE') store.goal = null
      else {
        const { amount, targetDate } = body as GoalRequest
        if (!isAmount(amount) || amount === 0 || !isDate(targetDate) || targetDate < today()) return [400]
        store.goal = { amount, targetDate }
      }
      return [200, answer()]
    }

    const date = /^\/api\/snapshots\/([^/]+)$/.exec(path)?.[1]
    if (!date) return [404]
    if (date === 'today' && method === 'PUT') {
      const { total, types } = store.portfolio()
      if (total === null || types.length === 0) return [409]
      put({ date: today(), total, types: types.map((part) => ({ type: part.type, total: part.total! })) })
      return [200, answer()]
    }
    if (!isDate(date)) return [400]
    const saved = store.snapshots.find((snapshot) => snapshot.date === date)
    if (method === 'DELETE') {
      if (!saved) return [404]
      store.snapshots = store.snapshots.filter((snapshot) => snapshot !== saved)
      return [200, answer()]
    }
    const { total } = body as { total: number }
    if (date > today() || !isAmount(total)) return [400]
    put({ date, total, types: saved?.total === total ? saved.types : [] })
    return [200, answer()]
  }

  return {
    store,
    /** Stands in for the global `fetch`. */
    async fetch(url: RequestInfo | URL, init: RequestInit = {}) {
      init.signal?.throwIfAborted()
      const body: unknown = init.body ? JSON.parse(String(init.body)) : undefined
      if (body && new Headers(init.headers).get('Content-Type') !== 'application/json') return new Response(null, { status: 415 })
      const [status, result] = handle(init.method ?? 'GET', new URL(String(url)).pathname, body)
      return result ? Response.json(result, { status }) : new Response(null, { status })
    },
  }
}
