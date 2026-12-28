import { type SubmitEvent, useState } from 'react'
import { formatAmount, parseAmount } from '../amount.ts'
import { Button } from '../Button.tsx'
import { errorText } from '../errorText.ts'
import { AmountField } from './AmountField.tsx'

type Props = { balance: number | null; onSave: (balance: number | null) => Promise<void> }

export function BalanceForm({ balance, onSave }: Props) {
  /** What was typed and is not saved yet. */
  const [draft, setDraft] = useState<string>()
  const [error, setError] = useState<string>()

  async function submit(event: SubmitEvent) {
    event.preventDefault()
    if (draft === undefined) return
    const parsed: { amount?: number | null; error?: string } = draft.trim() ? parseAmount(draft) : { amount: null }
    setError(parsed.error)
    if (parsed.amount === undefined) return
    try {
      await onSave(parsed.amount)
      // Something newer may have been typed while this was on its way.
      setDraft((current) => (current === draft ? undefined : current))
      setError(undefined)
    } catch (failure) {
      setError(`Neuloženo. ${errorText(failure)}`)
    }
  }

  const unsaved = draft !== undefined

  return (
    <form noValidate onSubmit={submit} data-unsaved={unsaved || undefined}>
      <AmountField
        label="Zůstatek na účtu (Kč)"
        value={draft ?? (balance == null ? '' : formatAmount(balance))}
        onChange={setDraft}
        error={error}
        hint={unsaved && !error ? 'Zatím neuloženo.' : undefined}
      >
        <Button type="submit" look={unsaved ? 'primary' : 'secondary'}>
          Uložit
        </Button>
      </AmountField>
    </form>
  )
}
