import { type Dispatch, type Ref, type SetStateAction, type SubmitEvent, useRef, useState } from 'react'
import { parseAmount } from '../amount.ts'
import { Button } from '../Button.tsx'
import { AmountField } from '../editing/AmountField.tsx'
import { saveErrorText } from '../errorText.ts'

type Props = {
  saved: string
  /** What was typed and is not saved yet. */
  draft?: string
  onDraft: Dispatch<SetStateAction<string | undefined>>
  onSave: (balance: number | null) => Promise<void>
  /** Saving without a change says that the balance is right. */
  onConfirm: () => void
  inputRef: Ref<HTMLInputElement>
}

export function BalanceForm({ saved, draft, onDraft, onSave, onConfirm, inputRef }: Props) {
  const [error, setError] = useState<string>()
  const saveButton = useRef<HTMLButtonElement>(null)
  const unsaved = draft !== undefined

  function discard() {
    onDraft(undefined)
    setError(undefined)
  }

  async function submit(event: SubmitEvent) {
    event.preventDefault()
    if (!unsaved) return onConfirm()
    const parsed: { amount?: number | null; error?: string } = draft.trim() ? parseAmount(draft) : { amount: null }
    setError(parsed.error)
    if (parsed.amount === undefined) return
    try {
      await onSave(parsed.amount)
      // Something newer may have been typed while this was on its way.
      onDraft((current) => (current === draft ? undefined : current))
      setError(undefined)
    } catch (failure) {
      setError(saveErrorText(failure))
    }
  }

  return (
    <form noValidate onSubmit={submit} data-unsaved={unsaved || undefined}>
      <AmountField
        ref={inputRef}
        label="Zůstatek na účtu (Kč)"
        signed
        value={draft ?? saved}
        onChange={(text) => {
          if (text === saved) discard()
          else onDraft(text)
        }}
        error={error}
      >
        <Button ref={saveButton} type="submit" look={unsaved ? 'primary' : 'secondary'}>
          Uložit
        </Button>
      </AmountField>
      {unsaved && (
        <p className="text-sm text-neutral-600">
          Zatím neuloženo.{' '}
          <button
            type="button"
            className="min-h-8 underline"
            onClick={() => {
              discard()
              // This button goes away. The field would open the keyboard of a phone.
              saveButton.current?.focus()
            }}
          >
            Vrátit původní
          </button>
        </p>
      )}
    </form>
  )
}
