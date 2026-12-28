import type { components } from './api/schema.d.ts'

export type Currency = components['schemas']['Currency']

const plain = new Intl.NumberFormat('cs-CZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const exact = new Intl.NumberFormat('cs-CZ', { minimumFractionDigits: 2, maximumFractionDigits: 8 })
const czk = new Intl.NumberFormat('cs-CZ', { style: 'currency', currency: 'CZK' })

/** `1 234,50`, for lists and for text fields. */
export const formatAmount = (amount: number) => plain.format(amount)

/** `0,12345678` or `1 234,50`: at least two decimals, and all that EUR and BTC can have. */
export const formatQuantity = (quantity: number) => exact.format(quantity)

/** `12 500`, `12,5`: the shortest way to write a number. */
const short = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 8 })

/** `1 234,50 Kč` */
export const formatCzk = (amount: number) => czk.format(amount)

const change = new Intl.NumberFormat('cs-CZ', { style: 'currency', currency: 'CZK', signDisplay: 'exceptZero' })
const size = new Intl.NumberFormat('cs-CZ', { style: 'currency', currency: 'CZK', signDisplay: 'never' })
const PERCENT = { style: 'unit', unit: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2 } as const
const percent = new Intl.NumberFormat('cs-CZ', PERCENT)
const percentChange = new Intl.NumberFormat('cs-CZ', { ...PERCENT, signDisplay: 'exceptZero' })
const rough = new Intl.NumberFormat('cs-CZ', { notation: 'compact', maximumFractionDigits: 2 })

/** `+1 234,50 Kč` */
export const formatChange = (amount: number) => change.format(amount)

/** `1 234,50 Kč` for a loss, too. Only next to a word that says that it is one. */
export const formatChangeSize = (amount: number) => size.format(amount)

/** `37,50 %` */
export const formatPercent = (number: number) => percent.format(number)

/** `+37,50 %` */
export const formatPercentChange = (number: number) => percentChange.format(number)

/** `1,25 mil.`, for the axis of a chart. */
export const formatRough = (amount: number) => rough.format(amount)

export const unitOf = { CZK: 'Kč', EUR: 'EUR', BTC: 'BTC' }

/** Units that can be left in the text. A pasted `100 EUR` must not become 100 Kč. */
const UNIT = { CZK: / ?Kč ?$/i, EUR: / ?(EUR|€) ?$/i, BTC: / ?BTC ?$/i }

export type ParsedAmount = { amount: number; error?: undefined } | { amount?: undefined; error: string }

/**
 * Reads what a person types or pastes. A decimal point works too, because phones set to another language have no
 * comma on their number keyboard. Spaces must split the number into thousands: `12 34` is a typo, not 1234. And
 * `12.500` can be either 12 500 or 12,5, so it is refused.
 */
export function parseAmount(text: string, currency: Currency = 'CZK', maxDigits = 12): ParsedAmount {
  // \s covers the non-breaking spaces that Intl prints.
  const normalized = text.replace(/\s+/g, ' ').replace(UNIT[currency], '').trim()
  const match = /^([-−]?) ?(\d{1,3}(?: \d{3})+|\d+)(?:([.,])(\d+))?$/.exec(normalized)
  if (!match) return { error: 'Napište částku jako číslo, například 1 234,50.' }

  const [, minus, spacedWhole, separator, decimals = ''] = match
  const whole = spacedWhole.replaceAll(' ', '')
  if (separator === '.' && decimals.length === 3 && Number(whole) > 0) {
    // Only numbers that this function accepts, and with the same sign.
    const sign = minus && '-'
    const thousands = sign + short.format(Number(whole + decimals))
    const tenths = sign + short.format(Number(`${whole}.${decimals}`))
    let other = `${tenths} (bez čárky na klávesnici ${sign}${whole}.${decimals}0)`
    if (currency === 'CZK') other = decimals.endsWith('0') ? tenths : 'částku s nejvýš dvěma desetinnými místy'
    return { error: `Není jasné, jestli tečka odděluje tisíce. Napište ${thousands}, nebo ${other}.` }
  }
  if (currency === 'CZK' && decimals.length > 2) return { error: 'Částka může mít nejvýš dvě desetinná místa.' }
  if (decimals.length > 8) return { error: 'Částka může mít nejvýš osm desetinných míst.' }
  if (whole.length > maxDigits) return { error: 'Částka je příliš velká.' }
  // A JavaScript number is exact only up to 15 digits. More would be saved as something else than what was typed.
  if (whole.length + decimals.length > 15) return { error: 'Částka může mít dohromady nejvýš 15 číslic.' }
  return { amount: Number(`${minus && '-'}${whole}.${decimals || 0}`) }
}

/** The same for what cannot be negative. */
export function parseUnsigned(...args: Parameters<typeof parseAmount>): ParsedAmount {
  if (/^\s*[-−]/.test(args[0])) return { error: 'Napište částku bez minusu.' }
  return parseAmount(...args)
}
