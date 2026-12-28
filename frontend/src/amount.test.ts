import { expect, test } from 'vitest'
import { formatAmount, formatCzk, parseAmount } from './amount.ts'

test.each([
  ['1 234,50', 1234.5],
  ['-500', -500],
  ['−500', -500],
  ['- 500', -500],
  ['0', 0],
  ['1234.5', 1234.5],
  ['  1000000,05 ', 1000000.05],
  ['1\u00a0234\u00a0567,89', 1234567.89],
  ['−1\u202f234,50\u00a0Kč', -1234.5],
  ['999 999 999 999,99', 999999999999.99],
])('reads %j', (text, amount) => {
  expect(parseAmount(text)).toEqual({ amount })
})

test.each([1234.5, -1234567.89, 0, -0.05, 999999999999.99])('reads back %d as this app prints it', (amount) => {
  expect(parseAmount(formatAmount(amount))).toEqual({ amount })
  expect(parseAmount(formatCzk(amount))).toEqual({ amount })
})

test.each(['', ' ', '-', 'abc', '12a', '1,2,3', '1.234,50', ',5', '5,', '12 34', '1 2345', '--5', '5-', '1e3', '+-5', 'Kč'])(
  'refuses %j',
  (text) => {
    expect(parseAmount(text).error).toMatch(/jako číslo/)
  },
)

test.each(['1,234', '-0.001', '1 000,000'])('refuses more than two decimals in %j', (text) => {
  expect(parseAmount(text).error).toMatch(/dvě desetinná místa/)
})

test('refuses more than 12 digits before the decimals', () => {
  expect(parseAmount('1000000000000').error).toMatch(/příliš velká/)
})
