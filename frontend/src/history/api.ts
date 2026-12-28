import { ApiError, apiFetch, apiWrite } from '../api/client.ts'
import type { components } from '../api/schema.d.ts'
import { today } from '../day.ts'
import { isRefused } from '../editing/useSaved.ts'
import { MessageError } from '../errorText.ts'

// Temporary: these types are written by hand from the contract in plans/005-history/01-history-api.md. Once the API is
// merged, they come from the generated schema.
export type Snapshot = {
  date: string
  total: number
  change: number | null
  changePercent: number | null
  types: { type: components['schemas']['PortfolioType']; total: number }[]
}
export type GoalRequest = { amount: number; targetDate: string }
export type Goal = GoalRequest & { progressPercent: number | null; missing: number | null; daysLeft: number }
export type History = {
  /** Newest first. */
  snapshots: Snapshot[]
  summary: { firstDate: string; days: number; gain: number; growthPercent: number | null } | null
  goal: Goal | null
}
// End of the temporary types.

export type SavedToday = {
  history: History
  snapshot: Snapshot
  /** The snapshot that the change is counted from. */
  previous?: Snapshot
  /** What was saved earlier today and is gone now. */
  replaced?: Snapshot
}

export const loadHistory = () => apiFetch<History>('/api/history')

/** Saves today's total of the portfolio. The answer does not tell what it replaced, so the history is loaded first. */
export async function saveToday(): Promise<SavedToday> {
  const before = await loadHistory()
  let history: History
  try {
    history = await apiWrite<History>('PUT', '/api/snapshots/today')
  } catch (error) {
    if (error instanceof ApiError && error.status === 409) {
      throw new MessageError('Neuloženo. Portfolio nemá součet: buď je prázdné, nebo v něm chybí kurz.')
    }
    if (isRefused(error)) throw error
    throw new MessageError(
      'Server neodpovídá a není jisté, jestli se dnešní stav uložil. Zkuste to znovu, druhý řádek tím nevznikne.',
      { cause: error },
    )
  }
  // The import can leave a row with a typing error in the future, which would come first.
  const index = history.snapshots.findIndex(({ date }) => date <= today())
  const snapshot = history.snapshots[index]
  return {
    history,
    snapshot,
    previous: history.snapshots[index + 1],
    replaced: before.snapshots.find(({ date }) => date === snapshot.date),
  }
}

export const saveSnapshot = (date: string, total: number) =>
  apiWrite<History>('PUT', `/api/snapshots/${date}`, { total })

export const deleteSnapshot = (date: string) => apiWrite<History>('DELETE', `/api/snapshots/${date}`)

export const saveGoal = ({ amount, targetDate }: GoalRequest) =>
  apiWrite<History>('PUT', '/api/goal', { amount, targetDate })

export const deleteGoal = () => apiWrite<History>('DELETE', '/api/goal')
