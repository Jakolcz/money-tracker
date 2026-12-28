import { useEffect, useRef, useState } from 'react'
import { ApiError, apiFetch } from '../api/client.ts'
import { enqueue } from '../api/queue.ts'
import { hasUnsaved } from './unsaved.ts'

/** Sends a change and shows the data from the answer. Rejects when the change was not saved. */
export type Save<T> = (request: (data: T) => Promise<T>) => Promise<void>

/** Only a 4xx is certain. After anything else, such as a lost answer, the change may have been saved. */
export const isRefused = (error: unknown) =>
  error instanceof ApiError && error.status !== undefined && error.status >= 400 && error.status < 500

/** Calls back when the page is looked at again, for example after a week in the background of a phone. */
export function useOnReturn(callback: () => void) {
  useEffect(() => {
    const onChange = () => {
      if (document.visibilityState === 'visible') callback()
    }
    document.addEventListener('visibilitychange', onChange)
    return () => document.removeEventListener('visibilitychange', onChange)
  })
}

/** Loads what a screen shows and edits, such as one budget. For another `path`, mount the component again. */
export function useSaved<T>(path: string) {
  const [state, setState] = useState<{ data?: T; error?: unknown }>({})
  const [attempt, setAttempt] = useState(0)
  const [pending, setPending] = useState(0)
  /** Loading it again failed, so what is shown may be old. */
  const [outdated, setOutdated] = useState(false)
  const latest = useRef<T>(undefined)
  /** The server may hold something newer than `latest`, from another device or from an answer that got lost. */
  const stale = useRef(false)
  /** How many saves have failed so far. Not a state, so that whoever waits for a save finds out right after it. */
  const failures = useRef(0)

  function show(data: T) {
    latest.current = data
    stale.current = false
    setOutdated(false)
    setState({ data })
  }

  useEffect(() => {
    const controller = new AbortController()
    enqueue(() => apiFetch<T>(path, { signal: controller.signal })).then(show, (error: unknown) => {
      if (!controller.signal.aborted) setState({ error })
    })
    return () => controller.abort()
  }, [path, attempt])

  function reload() {
    setState({})
    setAttempt((n) => n + 1)
  }

  /** Loads the data again and keeps showing the old one until then. */
  async function refresh() {
    setOutdated(false)
    try {
      await enqueue(async () => show(await apiFetch<T>(path)))
    } catch (error) {
      setOutdated(true)
      throw error
    }
  }

  useOnReturn(() => {
    stale.current = true
    // An unsaved form could disappear with its line. The next save loads the data instead.
    if (!hasUnsaved()) refresh().catch(() => {})
  })

  // The request is built only when its turn comes, from the answer to the previous one. Requests hold the whole line
  // or budget, so building it from older data would put back what has changed since.
  async function save(request: (data: T) => Promise<T>) {
    setPending((n) => n + 1)
    try {
      await enqueue(async () => {
        if (stale.current && latest.current) show(await apiFetch<T>(path))
        try {
          show(await request(latest.current!))
        } catch (error) {
          // A conflict means that the server has something else than this page.
          if (!isRefused(error) || (error as ApiError).status === 409) stale.current = true
          throw error
        }
      })
    } catch (error) {
      failures.current++
      throw error
    } finally {
      setPending((n) => n - 1)
    }
  }

  return { ...state, saving: pending > 0, failures, outdated, reload, refresh, save }
}

/**
 * For controls that save right away. Shows the chosen value until its save ends; then the server's answer shows or,
 * after a failure, the old value and an error. The error goes away when the value turns out to be saved after all.
 */
export function useChoice<T>(saved: T, send: (value: T) => Promise<void>) {
  const [choice, setChoice] = useState<{ value: T }>()
  const [failure, setFailure] = useState<{ value: T; error: unknown }>()
  if (failure && failure.value === saved) setFailure(undefined)

  async function choose(value: T) {
    const mine = { value }
    setChoice(mine)
    setFailure(undefined)
    try {
      await send(value)
      setFailure(undefined)
    } catch (error) {
      setFailure({ value, error })
    }
    setChoice((current) => (current === mine ? undefined : current))
  }

  return { value: choice ? choice.value : saved, error: failure?.error, choose }
}
