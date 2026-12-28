import { apiFetch } from '../api/client.ts'

// TEMPORARY: written by hand from the contract in plans/003-budget/01-budget-api.md, while the backend is being
// built. Replace these four types with the generated ones from ../api/schema.d.ts.
export type LineRequest = { name: string; amount: number; weekly: boolean; paid: boolean; note: string | null }
export type Line = LineRequest & { id: string; planned: number; remaining: number }
export type BudgetRequest = { weeks: number; weeksLeft: number; balance: number | null }
export type Budget = BudgetRequest & { key: string; result: number; leftAfterPayments: number | null; items: Line[] }

// A call that hangs would block the ones waiting behind it, see `enqueue`.
const timeout = () => AbortSignal.timeout(15_000)

const write = (method: string, path: string, body?: LineRequest | BudgetRequest) =>
  apiFetch<Budget>(path, {
    method,
    headers: body && { 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
    signal: timeout(),
  })

export const getBudget = (key: string, signal: AbortSignal) =>
  apiFetch<Budget>(`/api/budgets/${key}`, { signal: AbortSignal.any([signal, timeout()]) })

export const createMonth = (month: string) => write('POST', `/api/budgets/${month}`)

export const updateBudget = ({ key, weeks, weeksLeft, balance }: Budget, change: Partial<BudgetRequest>) =>
  write('PUT', `/api/budgets/${key}`, { weeks, weeksLeft, balance, ...change })

export const addLine = (key: string, line: LineRequest) => write('POST', `/api/budgets/${key}/items`, line)

export const updateLine = ({ id, name, amount, weekly, paid, note }: Line, change: Partial<LineRequest>) =>
  write('PUT', `/api/budget-items/${id}`, { name, amount, weekly, paid, note, ...change })

export const deleteLine = (id: string) => write('DELETE', `/api/budget-items/${id}`)

let queue: Promise<unknown> = Promise.resolve()

/**
 * Runs budget calls one after another. Every answer holds the whole budget, so with two calls on the way the one
 * that arrives last could show a state without the other change.
 */
export function enqueue<T>(call: () => Promise<T>): Promise<T> {
  const result = queue.then(call)
  queue = result.catch(() => {})
  return result
}
