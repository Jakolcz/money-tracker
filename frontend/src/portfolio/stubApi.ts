import type { Currency } from '../amount.ts'
import type { Line, LineRequest, LineType, Portfolio, PurchaseRequest, Rate } from './api.ts'

export type StoredLine = Omit<Line, 'quantity' | 'value' | 'averagePrice'>

const TYPES: LineType[] = ['STOCKS', 'CRYPTO', 'REAL_ESTATE', 'CASH', 'BONDS']
const CURRENCIES: Currency[] = ['CZK', 'EUR', 'BTC']

const round = (number: number, decimals = 2) => Number(number.toFixed(decimals))
const sum = (numbers: number[], decimals = 2) => round(numbers.reduce((a, b) => a + b, 0), decimals)
/** The missing rate of one line is enough for a total to be missing. */
const total = (values: (number | null)[]) => (values.includes(null) ? null : sum(values as number[]))
const isNumber = (value: unknown, decimals: number, limit: number) =>
  typeof value === 'number' && value >= 0 && value < limit && round(value, decimals) === value

/**
 * The portfolio API in memory, for tests and for looking at the screen without a backend. It refuses what the
 * contract in plans/004-portfolio/02-portfolio-api.md refuses.
 */
export function stubApi(store: { lines: StoredLine[]; rates: Rate[] }) {
  let lastId = 0

  function answer(): Portfolio {
    const lines = store.lines.map((line): Line => {
      const rate = line.currency === 'CZK' ? 1 : store.rates.find(({ currency }) => currency === line.currency)?.czk
      const bought = sum(line.purchases.map((purchase) => purchase.quantity), 8)
      const quantity = sum([line.amount, bought], 8)
      return {
        ...line,
        quantity,
        value: rate === undefined ? null : round(quantity * rate),
        averagePrice: bought ? round(sum(line.purchases.map((purchase) => purchase.czk)) / bought) : null,
        purchases: line.purchases.toSorted((a, b) => b.date.localeCompare(a.date)),
      }
    })
    const all = total(lines.map((line) => line.value))
    const types = TYPES.flatMap((type) => {
      const own = lines.filter((line) => line.type === type)
      if (own.length === 0) return []
      const part = total(own.map((line) => line.value))
      // The contract gives the type once for the group. JSON leaves out what is undefined.
      const items = own.map((line) => ({ ...line, type: undefined }))
      return [{ type, total: part, share: all && part !== null ? round((part / all) * 100, 1) : null, items }]
    })
    return { total: all, types, rates: store.rates }
  }

  function validLine({ type, name, currency, amount, note }: LineRequest) {
    const valid =
      TYPES.includes(type) && CURRENCIES.includes(currency) && name.trim() && name.length <= 100 &&
      (note ?? '').length <= 500 && isNumber(amount, currency === 'CZK' ? 2 : 8, 1e10)
    return valid && { type, name, currency, amount, note: note?.trim() ? note : null }
  }

  function validPurchase({ date, czk, quantity }: PurchaseRequest) {
    const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Prague' })
    const valid =
      /^\d{4}-\d{2}-\d{2}$/.test(date) && date <= today &&
      czk > 0 && isNumber(czk, 2, 1e12) && quantity > 0 && isNumber(quantity, 8, 1e10)
    return valid && { date, czk, quantity }
  }

  function handle(method: string, path: string, body: unknown): [status: number, body?: unknown] {
    if (path === '/api/portfolio' && method === 'GET') return [200, answer()]
    if (path === '/api/portfolio/items' && method === 'POST') {
      const line = validLine(body as LineRequest)
      if (!line) return [400]
      store.lines.push({ ...line, id: `new-${++lastId}`, purchases: [] })
      return [201, answer()]
    }

    const purchaseId = /^\/api\/purchases\/([^/]+)$/.exec(path)?.[1]
    if (purchaseId && method === 'DELETE') {
      const owner = store.lines.find(({ purchases }) => purchases.some(({ id }) => id === purchaseId))
      if (!owner) return [404]
      owner.purchases = owner.purchases.filter(({ id }) => id !== purchaseId)
      return [200, answer()]
    }

    const [, id, purchases] = /^\/api\/portfolio\/items\/([^/]+)(\/purchases)?$/.exec(path) ?? []
    const line = store.lines.find((candidate) => candidate.id === id)
    if (!line) return [404]
    if (purchases && method === 'POST') {
      const purchase = validPurchase(body as PurchaseRequest)
      if (!purchase) return [400]
      if (line.currency === 'CZK') return [409]
      line.purchases.push({ ...purchase, id: `new-${++lastId}` })
      return [201, answer()]
    }
    if (!purchases && method === 'PUT') {
      const change = validLine(body as LineRequest)
      if (!change) return [400]
      if (change.currency !== line.currency && line.purchases.length > 0) return [409]
      Object.assign(line, change)
      return [200, answer()]
    }
    if (!purchases && method === 'DELETE') {
      store.lines.splice(store.lines.indexOf(line), 1)
      return [200, answer()]
    }
    return [405]
  }

  return {
    store,
    /** What `GET /portfolio` answers. */
    answer,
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
