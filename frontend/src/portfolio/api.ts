import type { Currency } from '../amount.ts'
import { apiWrite } from '../api/client.ts'

// Temporary: written by hand from the contract in plans/004-portfolio/02-portfolio-api.md. Once the API is merged,
// these six types come from src/api/schema.d.ts.
export type LineType = 'STOCKS' | 'CRYPTO' | 'REAL_ESTATE' | 'CASH' | 'BONDS'
export type LineRequest = { type: LineType; name: string; currency: Currency; amount: number; note: string | null }
export type PurchaseRequest = { date: string; czk: number; quantity: number }
export type Purchase = PurchaseRequest & { id: string }
export type Rate = { currency: Currency; czk: number; validAt: string }
export type Portfolio = {
  total: number | null
  types: {
    type: LineType
    total: number | null
    share: number | null
    items: (Omit<LineRequest, 'type'> & {
      id: string
      quantity: number
      value: number | null
      averagePrice: number | null
      purchases: Purchase[]
    })[]
  }[]
  rates: Rate[]
}

/** A line together with its type, which the API gives only for the whole group. */
export type Line = Portfolio['types'][number]['items'][number] & { type: LineType }

export const linesOf = ({ types }: Portfolio): Line[] =>
  types.flatMap(({ type, items }) => items.map((item) => ({ ...item, type })))

export const addLine = (line: LineRequest) => apiWrite<Portfolio>('POST', '/api/portfolio/items', line)

export const updateLine = ({ id, type, name, currency, amount, note }: Line, change: Partial<LineRequest>) =>
  apiWrite<Portfolio>('PUT', `/api/portfolio/items/${id}`, { type, name, currency, amount, note, ...change })

export const deleteLine = (id: string) => apiWrite<Portfolio>('DELETE', `/api/portfolio/items/${id}`)

export const addPurchase = (lineId: string, purchase: PurchaseRequest) =>
  apiWrite<Portfolio>('POST', `/api/portfolio/items/${lineId}/purchases`, purchase)

export const deletePurchase = (id: string) => apiWrite<Portfolio>('DELETE', `/api/purchases/${id}`)
