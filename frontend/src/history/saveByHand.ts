import { ApiError } from '../api/client.ts'
import type { Save } from '../editing/useSaved.ts'
import { type History, loadHistory, saveSnapshot, type Snapshot } from './api.ts'

/**
 * Saves a typed total, or the one that is there when `total` is undefined. The server would overwrite whatever another
 * device has saved for that day. So the history is loaded right before, and `problem` can refuse with a status; then
 * the screen shows what has been loaded.
 */
export async function saveByHand(
  save: Save<History>,
  date: string,
  total: number | undefined,
  problem: (latest?: Snapshot) => number | undefined,
) {
  let refused: number | undefined
  await save(async () => {
    const history = await loadHistory()
    const latest = history.snapshots.find((snapshot) => snapshot.date === date)
    refused = problem(latest)
    return refused ? history : saveSnapshot(date, total ?? latest!.total)
  })
  if (refused) throw new ApiError(`${date} has changed elsewhere`, refused)
}
