import { type Currency, formatQuantity, parseUnsigned } from '../amount.ts'

/** A rate has more decimals than an amount in CZK, so it is read like EUR. */
export const parseRate = (text: string) => parseUnsigned(text, 'EUR')

/**
 * How much was bought, from the amount paid and the rate. The only money counted in the browser: it is just typed for
 * the user, who sees it and can change it before saving. Undefined until both numbers make sense.
 */
export function suggestQuantity(czk: string, rate: string, currency: Currency) {
  const paid = parseUnsigned(czk).amount
  const price = parseRate(rate).amount
  if (!paid || !price) return undefined
  return formatQuantity(Number((paid / price).toFixed(currency === 'BTC' ? 8 : 2)))
}
