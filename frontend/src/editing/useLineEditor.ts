import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { ApiError } from '../api/client.ts'

export const isGone = (error: unknown) => error instanceof ApiError && error.status === 404

type Options<L, R> = {
  line: L
  /** The row holds typed text of its own, outside the form. */
  typed?: boolean
  update: (change: Partial<R>) => Promise<void>
  remove: () => Promise<void>
  onDeleted: () => void
  /** The line was deleted elsewhere. */
  onGone: () => void
}

/** Opens a form in place of a line, and handles a line that was deleted elsewhere in the meantime. */
export function useLineEditor<L extends object, R extends object>(options: Options<L, R>) {
  const { line, typed, update, remove, onDeleted, onGone } = options
  /** Undefined until the first edit, so that the focus returns to the button only after one. */
  const [editing, setEditing] = useState<boolean>()
  const [gone, setGone] = useState(false)
  const deleting = useRef(false)

  // The answer to a change of another line can take this one away, with a form and its text.
  const onRemoved = useEffectEvent(() => {
    if ((editing || typed) && !deleting.current) onGone()
  })
  useEffect(() => () => onRemoved(), [])

  return {
    editing,
    edit: () => setEditing(true),
    form: {
      line,
      async onSave(fields: R) {
        // The rest may have been changed on another device since this form was opened.
        const changed = Object.entries(fields).filter(([field, value]) => value !== line[field as keyof L])
        try {
          await update(Object.fromEntries(changed) as Partial<R>)
          setEditing(false)
        } catch (error) {
          // Loading the list right away would take the form and its text away with the line.
          setGone(isGone(error))
          throw error
        }
      },
      async onDelete() {
        deleting.current = true
        try {
          await remove()
          onDeleted()
        } catch (error) {
          deleting.current = false
          if (!isGone(error)) throw error
          setEditing(false)
          onGone()
        }
      },
      onClose() {
        setEditing(false)
        if (gone) onGone()
      },
    },
  }
}
