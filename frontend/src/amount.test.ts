import { expect, test } from 'vitest'
import { formatAmount, formatCzk, formatQuantity, parseAmount, parseUnsigned } from './amount.ts'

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

test.each([0.12345678, 0.00000001, 0.5, 25.125, 1234567.89])('reads back %d as a quantity of EUR or BTC', (quantity) => {
  expect(parseAmount(formatQuantity(quantity), 'BTC')).toEqual({ amount: quantity })
  expect(parseAmount(`${formatQuantity(quantity)} EUR`, 'EUR')).toEqual({ amount: quantity })
})

test.each([
  [0.12345678, '0,12345678'],
  [0.00000001, '0,00000001'],
  [0.5, '0,50'],
  [258, '258,00'],
])('shows %d with the decimals it has, but at least two', (quantity, text) => {
  expect(formatQuantity(quantity)).toBe(text)
})

test('EUR and BTC can have eight decimals, but not more', () => {
  expect(parseAmount('0.12345678', 'BTC')).toEqual({ amount: 0.12345678 })
  expect(parseAmount('0,123456789', 'EUR').error).toMatch(/osm desetinných míst/)
})

test('an amount with a unit of another currency is refused', () => {
  expect(parseAmount('100 EUR').error).toMatch(/jako číslo/)
  expect(parseAmount('100 Kč', 'EUR').error).toMatch(/jako číslo/)
})

test('a number that JavaScript would change is refused', () => {
  expect(parseAmount('1234567,12345678', 'BTC')).toEqual({ amount: 1234567.12345678 })
  expect(parseAmount('12345678,12345678', 'BTC').error).toMatch(/15 číslic/)
})

test.each(['-5', '−5', ' - 5'])('%j is refused where a minus makes no sense', (text) => {
  expect(parseUnsigned(text).error).toMatch(/bez minusu/)
})

test.each([
  ['12.500', 'EUR', '12\u00a0500, nebo 12,5 (bez čárky na klávesnici 12.5000)'],
  ['1.234', 'BTC', '1\u00a0234, nebo 1,234 (bez čárky na klávesnici 1.2340)'],
  ['1 234.567', 'EUR', '1\u00a0234\u00a0567, nebo 1\u00a0234,567 (bez čárky na klávesnici 1234.5670)'],
  ['12.500', 'CZK', '12\u00a0500, nebo 12,5'],
  ['1.234', 'CZK', '1\u00a0234, nebo částku s nejvýš dvěma desetinnými místy'],
  ['-12.500', 'CZK', '-12\u00a0500, nebo -12,5'],
  ['−12.500 Kč', 'CZK', '-12\u00a0500, nebo -12,5'],
] as const)('a dot that may separate thousands is refused: %j in %s', (text, currency, choices) => {
  const { error } = parseAmount(text, currency)
  expect(error).toContain(`Napište ${choices}.`)

  // Whatever is suggested can be typed, and never changes the sign.
  const suggested = error!.split('Napište')[1].match(/-?\d[\d\u00a0]*(?:[.,]\d+)?/g)!
  for (const suggestion of suggested) {
    expect(Math.sign(parseAmount(suggestion, currency).amount!)).toBe(/^[-−]/.test(text) ? -1 : 1)
  }
})

test.each([
  ['0.125', 0.125],
  ['12,500', 12.5],
  ['12.5', 12.5],
  ['12.5000', 12.5],
])('%j can only be a number with decimals', (text, amount) => {
  expect(parseUnsigned(text, 'EUR')).toEqual({ amount })
})
