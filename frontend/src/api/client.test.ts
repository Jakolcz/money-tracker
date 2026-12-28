import { getToken } from '@clerk/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { apiFetch, LIMIT_MS, TimeoutError } from './client'

vi.mock('@clerk/react', () => ({ getToken: vi.fn() }))

const fetchMock = vi.fn<typeof fetch>()

afterEach(() => vi.useRealTimers())

beforeEach(() => {
  vi.unstubAllEnvs()
  vi.stubGlobal('fetch', fetchMock.mockReset())
  vi.stubEnv('VITE_API_BASE_URL', 'https://api.test')
  vi.mocked(getToken).mockReset().mockResolvedValue('test-token')
})

test('sends the Clerk token and returns the parsed body', async () => {
  fetchMock.mockResolvedValue(Response.json({ userId: 'user_1' }))

  await expect(apiFetch('/api/me')).resolves.toEqual({ userId: 'user_1' })

  const [url, init] = fetchMock.mock.calls[0]
  expect(url).toBe('https://api.test/api/me')
  expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer test-token')
})

test('sends no Authorization header when nobody is signed in', async () => {
  vi.mocked(getToken).mockResolvedValue(null)
  fetchMock.mockResolvedValue(Response.json({ userId: 'user_1' }))

  await apiFetch('/api/me')

  expect(new Headers(fetchMock.mock.calls[0][1]?.headers).has('Authorization')).toBe(false)
})

test('a 4xx throws an error with the status', async () => {
  fetchMock.mockResolvedValue(new Response(null, { status: 401 }))

  await expect(apiFetch('/api/me')).rejects.toMatchObject({ name: 'ApiError', status: 401 })
})

test('a network failure throws an error without a status', async () => {
  const cause = new TypeError('Failed to fetch')
  fetchMock.mockRejectedValue(cause)

  await expect(apiFetch('/api/me')).rejects.toMatchObject({ name: 'ApiError', status: undefined, cause })
})

test('passes the method, headers and body on to fetch', async () => {
  fetchMock.mockResolvedValue(Response.json({}))

  await apiFetch('/api/x', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"a":1}' })

  const init = fetchMock.mock.calls[0][1]
  expect(init).toMatchObject({ method: 'POST', body: '{"a":1}' })
  expect(new Headers(init?.headers).get('Content-Type')).toBe('application/json')
})

test('a 204 returns undefined', async () => {
  fetchMock.mockResolvedValue(new Response(null, { status: 204 }))

  await expect(apiFetch('/api/x')).resolves.toBeUndefined()
})

test('a 200 with something other than JSON throws an error with the status', async () => {
  fetchMock.mockResolvedValue(new Response('<!doctype html>', { headers: { 'Content-Type': 'text/html' } }))

  await expect(apiFetch('/api/me')).rejects.toMatchObject({ name: 'ApiError', status: 200 })
})

test.each([undefined, ''])('in production, a base URL of %j sends nothing, not even the token', async (url) => {
  vi.stubEnv('DEV', false)
  vi.stubEnv('VITE_API_BASE_URL', url)

  await expect(apiFetch('/api/me')).rejects.toThrow('VITE_API_BASE_URL')

  expect(getToken).not.toHaveBeenCalled()
  expect(fetchMock).not.toHaveBeenCalled()
})

test('in development, the base URL defaults to the local backend', async () => {
  vi.stubEnv('VITE_API_BASE_URL', undefined)
  fetchMock.mockResolvedValue(Response.json({ userId: 'user_1' }))

  await apiFetch('/api/me')

  expect(fetchMock.mock.calls[0][0]).toBe('http://localhost:8080/api/me')
})

const never = () => new Promise<never>(() => {})

test.each([
  ['the token', () => vi.mocked(getToken).mockImplementation(never)],
  ['the answer', () => fetchMock.mockImplementation(never)],
])('gives up when %s does not come in time', async (_, hang) => {
  vi.useFakeTimers()
  hang()
  const failure = apiFetch('/api/x').catch((error: unknown) => error)
  let done = false
  void failure.then(() => (done = true))

  await vi.advanceTimersByTimeAsync(LIMIT_MS - 1)
  expect(done).toBe(false)
  await vi.advanceTimersByTimeAsync(1)
  expect(await failure).toBeInstanceOf(TimeoutError)
  for (const [, init] of fetchMock.mock.calls) expect(init?.signal?.aborted).toBe(true)
})

test('a token that comes too late sends nothing', async () => {
  vi.useFakeTimers()
  let arrive!: (token: string) => void
  vi.mocked(getToken).mockReturnValue(new Promise((resolve) => (arrive = resolve)))
  const failure = apiFetch('/api/x').catch((error: unknown) => error)
  await vi.advanceTimersByTimeAsync(LIMIT_MS)
  await failure
  arrive('test-token')
  await vi.advanceTimersByTimeAsync(0)

  // `fetch` refuses a signal that is already aborted.
  expect(fetchMock.mock.calls.every(([, init]) => init?.signal?.aborted)).toBe(true)
})

test.each(['before', 'during'])('stops when the caller aborts %s the call', async (when) => {
  fetchMock.mockImplementation(never)
  const controller = new AbortController()
  if (when === 'before') controller.abort()
  const failure = apiFetch('/api/x', { signal: controller.signal }).catch((error: unknown) => error)
  controller.abort()

  expect(await failure).toMatchObject({ name: 'ApiError', status: undefined })
  expect(await failure).not.toBeInstanceOf(TimeoutError)
})
