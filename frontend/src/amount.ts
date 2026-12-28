const plain = new Intl.NumberFormat('cs-CZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const czk = new Intl.NumberFormat('cs-CZ', { style: 'currency', currency: 'CZK' })

/** `1 234,50`, for lists and for text fields. */
export const formatAmount = (amount: number) => plain.format(amount)

/** `1 234,50 Kč` */
export const formatCzk = (amount: number) => czk.format(amount)

export type ParsedAmount = { amount: number; error?: undefined } | { amount?: undefined; error: string }

/**
 * Reads what a person types or pastes. A decimal point works too, because phones set to another language have no
 * comma on their number keyboard. Spaces must split the number into thousands: `12 34` is a typo, not 1234.
 */
export function parseAmount(text: string): ParsedAmount {
  // \s covers the non-breaking spaces that Intl prints.
  const normalized = text.replace(/\s+/g, ' ').replace(/ ?Kč ?$/i, '').trim()
  const match = /^([-−]?) ?(\d{1,3}(?: \d{3})+|\d+)(?:[.,](\d+))?$/.exec(normalized)
  if (!match) return { error: 'Napište částku jako číslo, například 1 234,50 nebo -500.' }

  const [, minus, spacedWhole, decimals = ''] = match
  const whole = spacedWhole.replaceAll(' ', '')
  if (decimals.length > 2) return { error: 'Částka může mít nejvýš dvě desetinná místa.' }
  if (whole.length > 12) return { error: 'Částka je příliš velká.' }
  return { amount: Number(`${minus && '-'}${whole}.${decimals || 0}`) }
}
