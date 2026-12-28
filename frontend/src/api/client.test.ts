import { getToken } from '@clerk/react'
import { beforeEach, expect, test, vi } from 'vitest'
import { getMe } from './client'

vi.mock('@clerk/react', () => ({ getToken: vi.fn() }))

const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock.mockReset())
  vi.stubEnv('VITE_API_BASE_URL', 'https://api.test')
  vi.mocked(getToken).mockReset().mockResolvedValue('test-token')
})

test('sends the Clerk token and returns the parsed body', async () => {
  fetchMock.mockResolvedValue(Response.json({ userId: 'user_1' }))

  await expect(getMe()).resolves.toEqual({ userId: 'user_1' })

  const [url, init] = fetchMock.mock.calls[0]
  expect(url).toBe('https://api.test/api/me')
  expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer test-token')
})

test('sends no Authorization header when nobody is signed in', async () => {
  vi.mocked(getToken).mockResolvedValue(null)
  fetchMock.mockResolvedValue(Response.json({ userId: 'user_1' }))

  await getMe()

  expect(new Headers(fetchMock.mock.calls[0][1]?.headers).has('Authorization')).toBe(false)
})

test('a 4xx throws an error with the status', async () => {
  fetchMock.mockResolvedValue(new Response(null, { status: 401 }))

  await expect(getMe()).rejects.toMatchObject({ name: 'ApiError', status: 401 })
})

test('a network failure throws an error without a status', async () => {
  const cause = new TypeError('Failed to fetch')
  fetchMock.mockRejectedValue(cause)

  await expect(getMe()).rejects.toMatchObject({ name: 'ApiError', status: undefined, cause })
})
