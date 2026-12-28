import { ApiError } from './api/client.ts'

/** Says in Czech why an API call failed. */
export function errorText(error: unknown) {
  const status = error instanceof ApiError ? error.status : undefined
  if (!status) return 'Server neodpovídá. Zkontrolujte připojení a zkuste to znovu.'
  if (status < 400) return 'Server poslal odpověď, které aplikace nerozumí. Zkuste to znovu.'
  if (status === 400) return 'Server údaje odmítl. Zkontrolujte, co jste vyplnili.'
  if (status === 404) return 'Na serveru už to není, nejspíš to mezitím někdo smazal.'
  return `Server vrátil chybu ${status}. Zkuste to znovu.`
}
