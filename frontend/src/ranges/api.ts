import { apiWrite } from '../api/client.ts'
import type { components } from '../api/schema.d.ts'

type Schemas = components['schemas']
/** The range that the price falls into. */
export type Assessment = Schemas['Assessment']
export type StockRequest = Schemas['StockRangeRequest']
export type Stock = Schemas['StockRangeResponse']
export type StockRanges = Schemas['StockRangesResponse']

export const addStock = (stock: StockRequest) => apiWrite<StockRanges>('POST', '/api/stock-ranges', stock)

export function updateStock(latest: Stock, change: Partial<StockRequest>) {
  const { id, ticker, currency, expensiveAbove, reasonableFrom, attractiveFrom, veryAttractiveFrom, price, date, note } = latest
  const limits = { expensiveAbove, reasonableFrom, attractiveFrom, veryAttractiveFrom }
  const stock: StockRequest = { ticker, currency, ...limits, price, date, note, ...change }
  return apiWrite<StockRanges>('PUT', `/api/stock-ranges/${id}`, stock)
}

export const deleteStock = (id: string) => apiWrite<StockRanges>('DELETE', `/api/stock-ranges/${id}`)
