import { ApiError } from './api/client.ts'

/** Has a message for the user that says it all, for example when "Neuloženo" would not be true. */
export class MessageError extends Error {}

export const saveErrorText = (error: unknown) =>
  error instanceof MessageError ? error.message : `Neuloženo. ${errorText(error)}`

/** Says in Czech why an API call failed. */
export function errorText(error: unknown) {
  const status = error instanceof ApiError ? error.status : undefined
  if (!status) return 'Server neodpovídá. Zkontrolujte připojení a zkuste to znovu.'
  if (status < 400) return 'Server poslal odpověď, které aplikace nerozumí. Zkuste to znovu.'
  if (status === 400) return 'Server údaje odmítl. Zkontrolujte, co jste vyplnili.'
  if (status === 401) return 'Přihlášení vypršelo. Neuložený text si opište, načtěte stránku znovu a přihlaste se.'
  if (status === 404) return 'Na serveru už to není, nejspíš to mezitím někdo smazal.'
  if (status === 409) return 'Mezitím se to změnilo na jiném zařízení. Zkontrolujte, co je tu teď, a zkuste to znovu.'
  return `Server vrátil chybu ${status}. Zkuste to znovu.`
}
