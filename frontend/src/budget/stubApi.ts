import type { Budget, BudgetRequest, Line, LineRequest } from './api.ts'

type StoredLine = Omit<Line, 'planned' | 'remaining'>
type StoredBudget = Pick<Budget, 'weeks' | 'weeksLeft' | 'balance'> & { items: StoredLine[] }

const isAmount = (value: unknown) =>
  typeof value === 'number' && Math.abs(value) < 1e12 && Number(value.toFixed(2)) === value

/**
 * The budget API in memory, for tests and for looking at the screen without a backend. It refuses what the contract
 * in plans/003-budget/01-budget-api.md refuses.
 */
export function stubApi(budgets: Record<string, StoredBudget> = {}) {
  let lastId = 0
  budgets.template ??= { weeks: 4, weeksLeft: 4, balance: null, items: [] }

  function answer(key: string): Budget {
    const { weeks, weeksLeft, balance, items } = budgets[key]
    const lines = items.map((item): Line => {
      const planned = item.amount * (item.weekly ? weeks : 1)
      const remaining = item.paid ? 0 : item.amount * (item.weekly ? weeksLeft : 1)
      return { ...item, planned, remaining }
    })
    const sum = (numbers: number[]) => Math.round(numbers.reduce((a, b) => a + b, 0) * 100) / 100
    return {
      key, weeks, weeksLeft, balance,
      result: sum(lines.map((line) => line.planned)),
      leftAfterPayments: balance === null ? null : sum([balance, ...lines.map((line) => line.remaining)]),
      items: lines,
    }
  }

  function validLine(key: string, { name, amount, weekly, paid, note }: LineRequest) {
    const valid =
      name.trim() && name.length <= 100 && (note ?? '').length <= 500 && isAmount(amount) &&
      typeof weekly === 'boolean' && typeof paid === 'boolean' && !(key === 'template' && paid)
    return valid && { name, amount, weekly, paid, note: note?.trim() ? note : null }
  }

  function handle(method: string, path: string, body: unknown): [status: number, body?: unknown] {
    const [, collection, id, items] = /^\/api\/(budgets|budget-items)(?:\/([^/]+))?(\/items)?$/.exec(path) ?? []

    if (collection === 'budgets' && id) {
      if (!/^(template|\d{4}-\d{2})$/.test(id)) return [400]
      if (method === 'POST' && !items) {
        if (id in budgets) return [409]
        const { weeks, items: lines } = budgets.template
        budgets[id] = { weeks, weeksLeft: weeks, balance: null, items: lines.map((l) => ({ ...l, id: `new-${++lastId}` })) }
        return [201, answer(id)]
      }
      const budget = budgets[id]
      if (!budget) return [404]
      if (method === 'GET') return [200, answer(id)]
      if (method === 'POST') {
        const line = validLine(id, body as LineRequest)
        if (!line) return [400]
        budget.items.push({ ...line, id: `new-${++lastId}` })
        return [201, answer(id)]
      }
      const { weeks, weeksLeft, balance = null } = body as BudgetRequest
      const valid =
        weeks >= 0 && weeks <= 6 && weeksLeft >= 0 && weeksLeft <= weeks && (balance === null || isAmount(balance)) &&
        (id !== 'template' || (weeksLeft === weeks && balance === null))
      if (!valid) return [400]
      Object.assign(budget, { weeks, weeksLeft, balance })
      return [200, answer(id)]
    }

    const [key, budget] = Object.entries(budgets).find(([, { items: lines }]) => lines.some((l) => l.id === id)) ?? []
    if (collection !== 'budget-items' || !key || !budget) return [404]
    const index = budget.items.findIndex((line) => line.id === id)
    if (method === 'DELETE') {
      budget.items.splice(index, 1)
    } else {
      const line = validLine(key, body as LineRequest)
      if (!line) return [400]
      budget.items[index] = { ...line, id: budget.items[index].id }
    }
    return [200, answer(key)]
  }

  return {
    budgets,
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
