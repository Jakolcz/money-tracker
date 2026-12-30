import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { ApiError } from '../api/client.ts'
import { mayMoveFocus } from './focus.ts'

export const isGone = (error: unknown) => error instanceof ApiError && error.status === 404

type Options<L, R> = {
  line: L
  /** The row holds typed text of its own, outside the form. */
  typed?: boolean
  update: (change: Partial<R>) => Promise<void>
  remove: () => Promise<void>
  /** Takes over the focus of a deleted line. */
  onDeleted: () => void
  /** The line was deleted elsewhere. */
  onGone: () => void
}

/** Opens a form in place of a line, and handles a line that was deleted elsewhere in the meantime. */
export function useLineEditor<L extends object, R extends object>(options: Options<L, R>) {
  const { line, typed, update, remove, onDeleted, onGone } = options
  const [editing, setEditing] = useState(false)
  /** The form has just been closed, and the button that opened it gets the focus back. */
  const [refocus, setRefocus] = useState(false)
  const [gone, setGone] = useState(false)
  const deleting = useRef(false)
  const ref = useRef<HTMLFormElement>(null)

  // The answer to a change of another line can take this one away, with a form and its text.
  const onRemoved = useEffectEvent(() => {
    if ((editing || typed) && !deleting.current) onGone()
  })
  useEffect(() => () => onRemoved(), [])

  function close() {
    setRefocus(mayMoveFocus(ref.current))
    setEditing(false)
  }

  return {
    editing,
    refocus,
    edit: () => setEditing(true),
    form: {
      ref,
      line,
      async onSave(fields: R) {
        // The rest may have been changed on another device since this form was opened.
        const changed = Object.entries(fields).filter(([field, value]) => value !== line[field as keyof L])
        try {
          await update(Object.fromEntries(changed) as Partial<R>)
          close()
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
          if (mayMoveFocus(ref.current?.closest('li'))) onDeleted()
        } catch (error) {
          deleting.current = false
          if (!isGone(error)) throw error
          onGone()
          close()
        }
      },
      onClose() {
        // First, because it can move the focus. Closing would give it to a button that goes away with the line.
        if (gone) onGone()
        close()
      },
    },
  }
}
