import { useEffect, useRef, useState } from 'react'
import { type Budget, enqueue, getBudget } from './api.ts'

/** Sends a change and shows the budget from the answer. Rejects when the change was not saved. */
export type Save = (request: (budget: Budget) => Promise<Budget>) => Promise<void>

/** Loads one budget. For another `key`, mount the component again. */
export function useBudget(key: string) {
  const [state, setState] = useState<{ budget?: Budget; error?: unknown }>({})
  const [attempt, setAttempt] = useState(0)
  const [pending, setPending] = useState(0)
  const latest = useRef<Budget>(undefined)

  function show(budget: Budget) {
    latest.current = budget
    setState({ budget })
  }

  useEffect(() => {
    const controller = new AbortController()
    enqueue(() => getBudget(key, controller.signal)).then(show, (error: unknown) => {
      if (!controller.signal.aborted) setState({ error })
    })
    return () => controller.abort()
  }, [key, attempt])

  function reload() {
    setState({})
    setAttempt((n) => n + 1)
  }

  // The request is built only when its turn comes, from the answer to the previous one. Requests hold the whole line
  // or budget, so building it earlier would put back what the previous one changed.
  async function save(request: (budget: Budget) => Promise<Budget>) {
    setPending((n) => n + 1)
    try {
      await enqueue(async () => show(await request(latest.current!)))
    } finally {
      setPending((n) => n - 1)
    }
  }

  return { ...state, saving: pending > 0, reload, save }
}

/**
 * For controls that save right away. Shows the chosen value until its save ends; then the server's answer shows or,
 * after a failure, the old value and an error.
 */
export function useChoice<T>(saved: T, send: (value: T) => Promise<void>) {
  const [choice, setChoice] = useState<{ value: T }>()
  const [error, setError] = useState<unknown>()

  async function choose(value: T) {
    const mine = { value }
    setChoice(mine)
    setError(undefined)
    try {
      await send(value)
      setError(undefined)
    } catch (failure) {
      setError(failure)
    }
    setChoice((current) => (current === mine ? undefined : current))
  }

  return { value: choice ? choice.value : saved, error, choose }
}
