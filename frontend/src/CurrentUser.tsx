import { useEffect, useState } from 'react'
import { ApiError, getMe } from './api/client.ts'

/** Shows the id from `/api/me`, which proves that the browser, Clerk and the backend work together. */
export function CurrentUser() {
  const [text, setText] = useState('Načítám…')

  useEffect(() => {
    const controller = new AbortController()
    getMe(controller.signal).then(
      (me) => setText(`Přihlášený uživatel: ${me.userId}`),
      (error: unknown) => {
        if (controller.signal.aborted) return
        const status = error instanceof ApiError ? error.status : undefined
        setText(
          status
            ? `Server vrátil chybu ${status}. Zkuste stránku načíst znovu.`
            : 'Server neodpovídá. Zkontrolujte připojení a zkuste stránku načíst znovu.',
        )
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
