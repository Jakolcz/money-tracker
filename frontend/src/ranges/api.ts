import { apiWrite } from '../api/client.ts'

// shortcut: written by hand from the contract in plan 006-01, replace with the generated types once that API is on `main`

/** The range that the price falls into. */
export type Assessment = 'EXPENSIVE' | 'REASONABLE' | 'ATTRACTIVE' | 'VERY_ATTRACTIVE' | 'INVESTIGATE'

export type StockRequest = {
  ticker: string
  currency: string
  expensiveAbove: number
  reasonableFrom: number
  attractiveFrom: number
  veryAttractiveFrom: number
  price: number | null
  date: string
  note: string | null
}

export type Stock = StockRequest & { id: string; assessment: Assessment | null }

export type StockRanges = { stocks: Stock[] }

export const addStock = (stock: StockRequest) => apiWrite<StockRanges>('POST', '/api/stock-ranges', stock)

export function updateStock(latest: Stock, change: Partial<StockRequest>) {
  const { id, ticker, currency, expensiveAbove, reasonableFrom, attractiveFrom, veryAttractiveFrom, price, date, note } = latest
  const limits = { expensiveAbove, reasonableFrom, attractiveFrom, veryAttractiveFrom }
  const stock: StockRequest = { ticker, currency, ...limits, price, date, note, ...change }
  return apiWrite<StockRanges>('PUT', `/api/stock-ranges/${id}`, stock)
}

export const deleteStock = (id: string) => apiWrite<StockRanges>('DELETE', `/api/stock-ranges/${id}`)
