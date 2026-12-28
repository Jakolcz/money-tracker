import { ApiError, TimeoutError } from './client.ts'

let queue: Promise<unknown> = Promise.resolve()
let timeouts = 0

/**
 * Runs calls one after another. Every answer holds the whole budget or portfolio, so with two calls on the way the
 * one that arrives last could show a state without the other change.
 *
 * When a call times out, the ones already waiting fail with it. Otherwise each would wait for the same silence.
 */
export function enqueue<T>(call: () => Promise<T>): Promise<T> {
  const timeoutsBefore = timeouts
  const result = queue.then(() => {
    if (timeouts !== timeoutsBefore) throw new ApiError('Not sent, the call before it timed out')
    return call()
  })
  queue = result.catch((error: unknown) => {
    // It can also be the cause of an error that explains it to the user.
    if (error instanceof TimeoutError || (error instanceof Error && error.cause instanceof TimeoutError)) timeouts++
  })
  return result
}
