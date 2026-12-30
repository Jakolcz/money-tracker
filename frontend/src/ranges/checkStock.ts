import { formatAmount, type ParsedAmount, parseUnsigned } from '../amount.ts'
import { pastDayProblem } from '../day.ts'
import type { StockRequest } from './api.ts'

/** What is typed, under the names from the API. */
export type StockFields = Record<keyof StockRequest, string>

export const TICKER = /^[A-Z0-9][A-Z0-9.-]{0,14}$/

function parsePrice(text: string): ParsedAmount {
  // `parseUnsigned` would leave it out, and the number would be saved in the currency of the stock.
  if (/Kč/i.test(text)) return { error: 'Napište jen číslo, bez měny.' }
  const parsed = parseUnsigned(text)
  return parsed.amount === 0 ? { error: 'Napište částku větší než 0.' } : parsed
}

function limitProblem(limit: ParsedAmount, above: ParsedAmount) {
  if (limit.error || above.error) return limit.error
  return limit.amount! >= above.amount! ? `Musí být nižší než hranice nad ní (${formatAmount(above.amount!)}).` : undefined
}

function currencyProblem(typed: string) {
  // In capitals, GBp would be saved as GBP, and 2 500 pence would become 2 500 pounds.
  if (/^[A-Z]{2}[a-z]$/.test(typed)) return 'Tohle jsou pence nebo centy. Napište hlavní měnu, například GBP, a ceny v ní.'
  return /^[A-Z]{3}$/i.test(typed) ? undefined : 'Napište měnu jako tři písmena, například USD.'
}

/** Reads the fields and says what is wrong with each of them. `stock` can be used only when nothing is. */
export function checkStock(fields: StockFields) {
  const ticker = fields.ticker.trim().toUpperCase()
  const currency = fields.currency.trim().toUpperCase()
  const expensive = parsePrice(fields.expensiveAbove)
  const reasonable = parsePrice(fields.reasonableFrom)
  const attractive = parsePrice(fields.attractiveFrom)
  const veryAttractive = parsePrice(fields.veryAttractiveFrom)
  const price = fields.price.trim() ? parsePrice(fields.price) : undefined
  const note = fields.note.trim()

  const problems: { [field in keyof StockFields]?: string } = {
    ticker: TICKER.test(ticker)
      ? undefined
      : 'Napište ticker: nejvýš 15 písmen bez diakritiky, číslic, teček a pomlček, na začátku písmeno nebo číslice.',
    currency: currencyProblem(fields.currency.trim()),
    expensiveAbove: expensive.error,
    reasonableFrom: limitProblem(reasonable, expensive),
    attractiveFrom: limitProblem(attractive, reasonable),
    veryAttractiveFrom: limitProblem(veryAttractive, attractive),
    price: price?.error,
    date: pastDayProblem(fields.date),
    note: note.length > 500 ? `Poznámka může mít nejvýš 500 znaků, teď jich má ${note.length}.` : undefined,
  }
  const stock: StockRequest = {
    ticker,
    currency,
    expensiveAbove: expensive.amount!,
    reasonableFrom: reasonable.amount!,
    attractiveFrom: attractive.amount!,
    veryAttractiveFrom: veryAttractive.amount!,
    price: price?.amount ?? null,
    date: fields.date,
    note: note || null,
  }
  return { problems, stock }
}
