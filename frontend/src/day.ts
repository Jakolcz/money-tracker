const day = new Intl.DateTimeFormat('cs-CZ', { dateStyle: 'medium', timeZone: 'Europe/Prague' })

/** Today as the API writes it, `yyyy-MM-dd`, which is how Swedish dates look. */
export const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Prague' })

/** `23. 12. 2026` that does not wrap, for a date or for a moment. Midnight in Prague is still the day before in UTC. */
export const formatDay = (date: string) => day.format(new Date(date)).replaceAll(' ', '\u00a0')

const fromToday = new Intl.RelativeTimeFormat('cs-CZ', { numeric: 'auto' })

/** `za 88 dní`, `zítra`, `dnes` or `před 5 dny` */
export const formatDaysFromToday = (days: number) => fromToday.format(days, 'day')

/** Catches a year such as 0202, which a date field accepts. Nobody has older data here, and there was no euro either. */
export const FIRST_DAY = '1999-01-01'

/** What is wrong with a typed date of something that has already happened. */
export function pastDayProblem(date: string) {
  if (!date) return 'Vyplňte datum.'
  if (date > today()) return 'Datum nemůže být v budoucnosti.'
  return date < FIRST_DAY ? 'Zkontrolujte rok, datum je před rokem 1999.' : undefined
}

export const daysSince = (moment: string) => (Date.now() - Date.parse(moment)) / (24 * 60 * 60 * 1000)
