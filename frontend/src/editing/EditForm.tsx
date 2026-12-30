import type { ReactNode, Ref } from 'react'
import { Button } from '../Button.tsx'
import { ErrorNote } from './ErrorNote.tsx'

type Props = {
  ref?: Ref<HTMLFormElement>
  label: string
  /** From `useEditForm`. */
  state: { unsaved: boolean; saving: boolean; errors: { save?: string }; run: (action: () => Promise<void>) => Promise<void> }
  /** Asked before a filled form for something new is closed. Missing when something saved is edited. */
  closeQuestion?: string
  onSubmit: (form: HTMLFormElement) => void
  onClose: () => void
  deleteQuestion?: string
  onDelete?: () => Promise<void>
  children: ReactNode
}

/** The error is under the fields, and in a long form that can be off the screen. Leaves the focus where it is. */
const scrollToError = (note: HTMLElement | null) => note?.scrollIntoView({ block: 'center' })

/** The frame of every form: what was typed, the error of the last save, and the buttons. */
export function EditForm(props: Props) {
  const { ref, label, state, closeQuestion, onSubmit, onClose, deleteQuestion, onDelete, children } = props
  const { unsaved, saving, errors, run } = state

  return (
    <form
      ref={ref}
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        onSubmit(event.currentTarget)
      }}
      aria-label={label}
      aria-busy={saving}
      data-unsaved={unsaved || undefined}
      className="my-3 space-y-4 rounded border border-neutral-400 p-3 aria-busy:opacity-60"
    >
      {children}
      {errors.save && (
        <div ref={scrollToError}>
          <ErrorNote>{errors.save}</ErrorNote>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" look="primary">
          {saving ? 'Ukládám…' : closeQuestion ? 'Přidat' : 'Uložit'}
        </Button>
        <Button
          disabled={saving}
          onClick={() => {
            if (!closeQuestion || !unsaved || window.confirm(closeQuestion)) onClose()
          }}
        >
          {closeQuestion ? 'Zavřít' : 'Zrušit'}
        </Button>
        {onDelete && (
          <span className="ml-auto">
            <Button disabled={saving} onClick={() => window.confirm(deleteQuestion) && void run(onDelete)}>
              Smazat
            </Button>
          </span>
        )}
      </div>
    </form>
  )
}
