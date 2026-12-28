const name = new Intl.DateTimeFormat('cs-CZ', { month: 'long', year: 'numeric', timeZone: 'UTC' })

/** A month as the API writes it, `yyyy-MM`. */
export const isMonth = (text: string) => /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(text)

// Swedish dates are written as yyyy-MM-dd.
export const currentMonth = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Prague' }).slice(0, 7)

export function shiftMonth(month: string, by: number) {
  const date = new Date(`${month}-01`)
  date.setUTCMonth(date.getUTCMonth() + by)
  return date.toISOString().slice(0, 7)
}

/** `leden 2027` */
export const monthName = (month: string) => name.format(new Date(`${month}-01`))
