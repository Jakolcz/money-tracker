import { useEffect, useState } from 'react'
import { ApiError, getMe } from './api/client.ts'

function errorText(error: unknown) {
  const status = error instanceof ApiError ? error.status : undefined
  if (!status) return 'Server neodpovídá. Zkontrolujte připojení a zkuste stránku načíst znovu.'
  if (status < 400) return 'Server poslal odpověď, které aplikace nerozumí. Zkuste stránku načíst znovu.'
  return `Server vrátil chybu ${status}. Zkuste stránku načíst znovu.`
}

/** Shows the id from `/api/me`, which proves that the browser, Clerk and the backend work together. */
export function CurrentUser() {
  const [text, setText] = useState('Načítám…')

  useEffect(() => {
    const controller = new AbortController()
    getMe(controller.signal).then(
      (me) => setText(`Přihlášený uživatel: ${me.userId}`),
      (error: unknown) => {
        if (!controller.signal.aborted) setText(errorText(error))
      },
    )
    return () => controller.abort()
  }, [])

  return (
    <p role="status" className="mt-6 break-words">
      {text}
    </p>
  )
}
