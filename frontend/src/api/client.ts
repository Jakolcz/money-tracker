import { getToken } from '@clerk/react'
import type { components } from './schema.d.ts'

/** A failed API call. `status` is undefined when no response arrived at all. */
export class ApiError extends Error {
  readonly status?: number

  constructor(message: string, status?: number, cause?: unknown) {
    super(message, { cause })
    this.name = 'ApiError'
    this.status = status
  }
}

/** Undefined when a production build lacks the setting; a default there would send tokens to a wrong address. */
export const apiBaseUrl = (): string | undefined =>
  import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV ? 'http://localhost:8080' : undefined)

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const baseUrl = apiBaseUrl()
  if (!baseUrl) throw new Error('VITE_API_BASE_URL is not set')
  let response: Response
  try {
    const token = await getToken()
    const headers = new Headers(init.headers)
    if (token) headers.set('Authorization', `Bearer ${token}`)
    response = await fetch(`${baseUrl}${path}`, { ...init, headers })
  } catch (cause) {
    throw new ApiError(`${path}: no response`, undefined, cause)
  }
  if (!response.ok) throw new ApiError(`${path}: ${response.status}`, response.status)
  if (response.status === 204) return undefined as T
  try {
    return await response.json()
  } catch (cause) {
    throw new ApiError(`${path}: unreadable response`, response.status, cause)
  }
}

export const getMe = (signal?: AbortSignal) =>
  apiFetch<components['schemas']['MeResponse']>('/api/me', { signal })
