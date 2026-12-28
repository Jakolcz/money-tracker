import { expect, test } from 'vitest'
import { suggestQuantity } from './suggestQuantity.ts'

test.each([
  ['2000', '25', 'EUR', '80,00'],
  ['2000', '25,3', 'EUR', '79,05'],
  ['1 000,00', '25,125 Kč', 'EUR', undefined],
  // A dot in a rate never separates thousands.
  ['1005', '25.125', 'EUR', '40,00'],
  ['1000', '2 000 000', 'BTC', '0,0005'],
  ['1000', '3000000', 'BTC', '0,00033333'],
  ['2000', '', 'EUR', undefined],
  ['', '25', 'EUR', undefined],
  ['2000', '0', 'EUR', undefined],
  ['2000', '-25', 'EUR', undefined],
  ['abc', '25', 'EUR', undefined],
] as const)('for %s Kč at a rate of %j %s it suggests %j', (czk, rate, currency, quantity) => {
  expect(suggestQuantity(czk, rate, currency)).toBe(quantity)
})
