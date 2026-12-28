import { getToken } from '@clerk/react'

/** A failed API call. `status` is undefined when no response arrived at all. */
export class ApiError extends Error {
  readonly status?: number

  constructor(message: string, status?: number, cause?: unknown) {
    super(message, { cause })
    this.name = 'ApiError'
    this.status = status
  }
}

/** A call that was given up after `LIMIT_MS`. */
export class TimeoutError extends ApiError {}

/** For the whole call. Clerk can take minutes to give up on a token, so waiting for it counts too. */
export const LIMIT_MS = 15_000

/** Undefined when a production build lacks the setting; a default there would send tokens to a wrong address. */
export const apiBaseUrl = (): string | undefined =>
  import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV ? 'http://localhost:8080' : undefined)

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const baseUrl = apiBaseUrl()
  if (!baseUrl) throw new Error('VITE_API_BASE_URL is not set')
  // `AbortSignal.any` would join the limit with the caller's signal, but it needs Safari 17.4.
  const controller = new AbortController()
  let stop!: (error: ApiError) => void
  const stopped = new Promise<never>((_, reject) => {
    stop = (error) => {
      reject(error)
      controller.abort()
    }
  })
  const cancel = () => stop(new ApiError(`${path}: cancelled`))
  if (init.signal?.aborted) cancel()
  init.signal?.addEventListener('abort', cancel)
  const timer = setTimeout(() => stop(new TimeoutError(`${path}: no answer in time`)), LIMIT_MS)
  try {
    return await Promise.race([send<T>(baseUrl + path, { ...init, signal: controller.signal }), stopped])
  } finally {
    clearTimeout(timer)
    init.signal?.removeEventListener('abort', cancel)
  }
}

async function send<T>(url: string, init: RequestInit): Promise<T> {
  let response: Response
  try {
    const token = await getToken()
    const headers = new Headers(init.headers)
    if (token) headers.set('Authorization', `Bearer ${token}`)
    response = await fetch(url, { ...init, headers })
  } catch (cause) {
    throw new ApiError(`${url}: no response`, undefined, cause)
  }
  if (!response.ok) throw new ApiError(`${url}: ${response.status}`, response.status)
  if (response.status === 204) return undefined as T
  try {
    return await response.json()
  } catch (cause) {
    throw new ApiError(`${url}: unreadable response`, response.status, cause)
  }
}

/** Sends a change with an optional JSON body. */
export const apiWrite = <T>(method: string, path: string, body?: object) =>
  apiFetch<T>(path, {
    method,
    headers: body && { 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  })
