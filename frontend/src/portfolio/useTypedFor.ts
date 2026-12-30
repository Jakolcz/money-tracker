import { useRef } from 'react'
import { ApiError } from '../api/client.ts'
import type { Save } from '../editing/useSaved.ts'
import { type Line, linesOf, loadPortfolio, type Portfolio } from './api.ts'

type Typed = {
  /** Loads the portfolio right before. For what the server would accept although the line has changed. */
  load: boolean
  /** Whether the text means something else on the line as it is now than on the one that it was typed for. */
  refuse: (latest: Line, typedFor: Line) => boolean
  request: (latest: Line) => Promise<Portfolio>
}

export const isConflict = (error: unknown) => error instanceof ApiError && error.status === 409

/**
 * Remembers what a line was when a text was typed, because in another currency a number means something else. After a
 * refusal the screen shows the line as it is now, and the text is meant for that one, so the next try saves it.
 */
export function useTypedFor(line: Line, save: Save<Portfolio>) {
  const typedFor = useRef(line)

  /** For the start of typing. */
  function startTyping() {
    typedFor.current = line
  }

  /** A refusal is a conflict, no matter whether it comes from here or from the server. */
  async function saveTyped({ load, refuse, request }: Typed) {
    // Now, because a refusal that arrives while this one waits for its turn has not been seen yet.
    const asked = typedFor.current
    let refused = false
    await save(async (portfolio) => {
      const find = (from: Portfolio) => linesOf(from).find(({ id }) => id === line.id) ?? line
      let newest = load ? await loadPortfolio() : portfolio
      refused = refuse(find(newest), asked)
      if (!refused) {
        try {
          return await request(find(newest))
        } catch (error) {
          if (!isConflict(error)) throw error
          newest = await loadPortfolio()
          refused = true
        }
      }
      typedFor.current = find(newest)
      return newest
    })
    if (refused) throw new ApiError(`${line.id} has changed elsewhere`, 409)
  }

  return { typedFor, startTyping, saveTyped }
}
