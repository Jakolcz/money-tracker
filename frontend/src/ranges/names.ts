import { formatAmount } from '../amount.ts'
import type { Assessment, Stock } from './api.ts'

export const rangeNames: Record<Assessment, string> = {
  EXPENSIVE: 'Drahá',
  REASONABLE: 'Rozumná',
  ATTRACTIVE: 'Atraktivní',
  VERY_ATTRACTIVE: 'Velmi atraktivní',
  INVESTIGATE: 'Prověřit větší nákup',
}

/** The prices of all five ranges, from the highest. */
export function rangesOf(stock: Stock): [Assessment, string][] {
  const expensive = formatAmount(stock.expensiveAbove)
  const reasonable = formatAmount(stock.reasonableFrom)
  const attractive = formatAmount(stock.attractiveFrom)
  const veryAttractive = formatAmount(stock.veryAttractiveFrom)
  return [
    ['EXPENSIVE', `nad ${expensive}`],
    ['REASONABLE', `${reasonable}–${expensive}`],
    ['ATTRACTIVE', `${attractive}–${reasonable}`],
    ['VERY_ATTRACTIVE', `${veryAttractive}–${attractive}`],
    ['INVESTIGATE', `pod ${veryAttractive}`],
  ]
}
