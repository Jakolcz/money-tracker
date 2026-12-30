import type { Assessment, Stock, StockRanges, StockRequest } from './api.ts'

export type StoredStock = Omit<Stock, 'assessment'>

const isAmount = (value: unknown) =>
  typeof value === 'number' && value > 0 && value < 1e12 && Number(value.toFixed(2)) === value

function assess({ price, expensiveAbove, reasonableFrom, attractiveFrom, veryAttractiveFrom }: StoredStock): Assessment | null {
  if (price === null) return null
  if (price > expensiveAbove) return 'EXPENSIVE'
  if (price >= reasonableFrom) return 'REASONABLE'
  if (price >= attractiveFrom) return 'ATTRACTIVE'
  return price >= veryAttractiveFrom ? 'VERY_ATTRACTIVE' : 'INVESTIGATE'
}

/**
 * The API of buying ranges in memory, for tests and for looking at the screen without a backend. It refuses what the
 * contract in plans/006-buying-ranges/01-ranges-api.md refuses.
 */
export function stubApi(store: { stocks: StoredStock[] }) {
  let lastId = 0

  const answer = (): StockRanges => ({
    stocks: store.stocks
      .map((stock) => ({ ...stock, assessment: assess(stock) }))
      .toSorted((a, b) => (a.ticker < b.ticker ? -1 : 1)),
  })

  function valid({ ticker, currency, price, date, note, ...limits }: StockRequest) {
    const { expensiveAbove, reasonableFrom, attractiveFrom, veryAttractiveFrom } = limits
    const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Prague' })
    return (
      /^[A-Z0-9][A-Z0-9.-]{0,14}$/.test(ticker) && /^[A-Z]{3}$/.test(currency) &&
      [expensiveAbove, reasonableFrom, attractiveFrom, veryAttractiveFrom].every(isAmount) &&
      expensiveAbove > reasonableFrom && reasonableFrom > attractiveFrom && attractiveFrom > veryAttractiveFrom &&
      (price == null || isAmount(price)) &&
      /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= '0001-01-01' && date <= today && (note ?? '').length <= 500
    )
  }

  function handle(method: string, path: string, body: unknown): [status: number, body?: unknown] {
    const id = /^\/api\/stock-ranges\/([^/]+)$/.exec(path)?.[1]
    if (path === '/api/stock-ranges' && method === 'GET') return [200, answer()]
    const stock = store.stocks.find((candidate) => candidate.id === id)
    if (method === 'DELETE') {
      if (!stock) return [404]
      store.stocks.splice(store.stocks.indexOf(stock), 1)
      return [200, answer()]
    }
    if (method !== (id ? 'PUT' : 'POST')) return [405]

    const request = body as StockRequest
    if (!valid(request)) return [400]
    if (id && !stock) return [404]
    if (store.stocks.some((other) => other !== stock && other.ticker === request.ticker)) return [409]
    const saved = { ...request, price: request.price ?? null, note: request.note?.trim() ? request.note : null }
    if (stock) Object.assign(stock, saved)
    else store.stocks.push({ ...saved, id: `new-${++lastId}` })
    return [stock ? 200 : 201, answer()]
  }

  return {
    store,
    /** Stands in for the global `fetch`. */
    async fetch(url: RequestInfo | URL, init: RequestInit = {}) {
      init.signal?.throwIfAborted()
      const body: unknown = init.body ? JSON.parse(String(init.body)) : undefined
      if (body && new Headers(init.headers).get('Content-Type') !== 'application/json') return new Response(null, { status: 415 })
      const [status, result] = handle(init.method ?? 'GET', new URL(String(url)).pathname, body)
      return result ? Response.json(result, { status }) : new Response(null, { status })
    },
  }
}
