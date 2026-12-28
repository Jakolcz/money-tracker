import { ApiError, apiFetch, apiWrite } from '../api/client.ts'
import type { components } from '../api/schema.d.ts'
import { isRefused } from '../editing/useSaved.ts'
import { MessageError } from '../errorText.ts'

type Schemas = components['schemas']
/** Its snapshots go from the newest. */
export type History = Schemas['HistoryResponse']
export type Snapshot = Schemas['SnapshotResponse']
export type Goal = Schemas['GoalResponse']
export type GoalRequest = Schemas['GoalRequest']

const DAY = 24 * 60 * 60 * 1000

export type SavedToday = {
  history: History
  snapshot: Snapshot
  /** The snapshot that the change is counted from. */
  previous?: Snapshot
  /** What was saved earlier today and is gone now. */
  replaced?: Snapshot
}

export const loadHistory = () => apiFetch<History>('/api/history')

/** Today on the server. By the clock of a device that is behind, a row saved a moment ago would be in the future. */
export const serverToday = ({ summary }: History) =>
  summary && new Date(Date.parse(summary.firstDate) + summary.days * DAY).toISOString().slice(0, 10)

/** Saves today's total of the portfolio. The answer does not tell what it replaced, so it needs the history `before`. */
export async function saveToday(before: History): Promise<SavedToday> {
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
  // Not always the first one: the import can leave a row with a typing error in the future.
  const index = history.snapshots.findIndex(({ date }) => date === serverToday(history))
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
