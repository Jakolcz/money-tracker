import { apiFetch, apiWrite } from '../api/client.ts'
import type { components } from '../api/schema.d.ts'

type Schemas = components['schemas']
export type LineType = Schemas['PortfolioType']
export type LineRequest = Schemas['PortfolioItemRequest']
export type PurchaseRequest = Schemas['PurchaseRequest']
export type Purchase = Schemas['PurchaseResponse']
export type Rate = Schemas['RateResponse']
export type Portfolio = Schemas['PortfolioResponse']

/** A line together with its type, which the API gives only for the whole group. */
export type Line = Schemas['PortfolioItemResponse'] & { type: LineType }

export const linesOf = ({ types }: Portfolio): Line[] =>
  types.flatMap(({ type, items }) => items.map((item) => ({ ...item, type })))

export const loadPortfolio = () => apiFetch<Portfolio>('/api/portfolio')

export const addLine = (line: LineRequest) => apiWrite<Portfolio>('POST', '/api/portfolio/items', line)

export const updateLine = ({ id, type, name, currency, amount, note }: Line, change: Partial<LineRequest>) =>
  apiWrite<Portfolio>('PUT', `/api/portfolio/items/${id}`, { type, name, currency, amount, note, ...change })

export const deleteLine = (id: string) => apiWrite<Portfolio>('DELETE', `/api/portfolio/items/${id}`)

export const addPurchase = (lineId: string, purchase: PurchaseRequest) =>
  apiWrite<Portfolio>('POST', `/api/portfolio/items/${lineId}/purchases`, purchase)

export const deletePurchase = (id: string) => apiWrite<Portfolio>('DELETE', `/api/purchases/${id}`)
