const day = new Intl.DateTimeFormat('cs-CZ', { dateStyle: 'medium', timeZone: 'Europe/Prague' })

/** Today as the API writes it, `yyyy-MM-dd`, which is how Swedish dates look. */
export const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Prague' })

/** `23. 12. 2026` that does not wrap, for a date or for a moment. Midnight in Prague is still the day before in UTC. */
export const formatDay = (date: string) => day.format(new Date(date)).replaceAll(' ', '\u00a0')

export const daysSince = (moment: string) => (Date.now() - Date.parse(moment)) / (24 * 60 * 60 * 1000)
