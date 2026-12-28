import { getToken } from '@clerk/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { apiFetch, LIMIT_MS } from './client.ts'
import { enqueue } from './queue.ts'

vi.mock('@clerk/react', () => ({ getToken: vi.fn() }))

const fetchMock = vi.fn<typeof fetch>()
const never = () => new Promise<never>(() => {})

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('fetch', fetchMock.mockReset())
  vi.mocked(getToken).mockReset().mockResolvedValue('test-token')
})

afterEach(() => vi.useRealTimers())

/** Queues a load and notes when and how it ends. */
function load(name: string, ends: string[]) {
  const start = Date.now()
  void enqueue(() => apiFetch('/api/budgets/2027-01')).then(
    () => ends.push(`${name} ok ${Date.now() - start}`),
    () => ends.push(`${name} failed ${Date.now() - start}`),
  )
}

test('a hung token fails the waiting calls together, and later ones are sent again', async () => {
  vi.mocked(getToken).mockImplementationOnce(never)
  fetchMock.mockImplementation(async () => Response.json({}))
  const ends: string[] = []
  load('first', ends)
  load('second', ends)
  load('third', ends)

  await vi.advanceTimersByTimeAsync(LIMIT_MS)
  expect(ends).toEqual([`first failed ${LIMIT_MS}`, `second failed ${LIMIT_MS}`, `third failed ${LIMIT_MS}`])
  expect(fetchMock).not.toHaveBeenCalled()

  load('fourth', ends)
  await vi.advanceTimersByTimeAsync(0)
  expect(ends.at(-1)).toBe('fourth ok 0')
})

test('a timeout counts as one also when another error explains it', async () => {
  fetchMock.mockImplementationOnce(never)
  const ends: string[] = []
  const explained = enqueue(() =>
    apiFetch('/api/history').catch((cause: unknown) => {
      throw new Error('explained', { cause })
    }),
  )
  explained.catch(() => ends.push('explained'))
  load('second', ends)
  await vi.advanceTimersByTimeAsync(LIMIT_MS)
  expect(ends).toEqual(['explained', `second failed ${LIMIT_MS}`])
  expect(fetchMock).toHaveBeenCalledTimes(1)
})

test('the time in the queue does not count into the limit', async () => {
  const slow = LIMIT_MS - 1000
  fetchMock.mockImplementation(() => new Promise((resolve) => setTimeout(() => resolve(Response.json({})), slow)))
  const ends: string[] = []
  load('first', ends)
  load('second', ends)

  await vi.advanceTimersByTimeAsync(2 * slow)
  expect(ends).toEqual([`first ok ${slow}`, `second ok ${2 * slow}`])
})
