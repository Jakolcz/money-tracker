import { type SubmitEvent, useId, useState } from 'react'
import { formatAmount, parseAmount } from '../amount.ts'
import { Button } from '../Button.tsx'
import { errorText } from '../errorText.ts'
import { AmountField } from './AmountField.tsx'
import type { Line, LineRequest } from './api.ts'
import { ErrorNote } from './ErrorNote.tsx'

type Props = {
  /** Missing for a new line. */
  line?: Line
  onSave: (fields: Omit<LineRequest, 'paid'>) => Promise<void>
  onDelete?: () => Promise<void>
  onClose: () => void
}

export function LineForm({ line, onSave, onDelete, onClose }: Props) {
  const id = useId()
  const [saved] = useState({
    name: line?.name ?? '',
    amount: line ? formatAmount(line.amount) : '',
    weekly: line?.weekly ?? false,
    note: line?.note ?? '',
  })
  const [fields, setFields] = useState(saved)
  const [errors, setErrors] = useState<{ name?: string; amount?: string; save?: string }>({})
  const [saving, setSaving] = useState(false)

  const change = (part: Partial<typeof fields>) => setFields((current) => ({ ...current, ...part }))

  /** On success the parent takes this form away, so only a failure is left to handle. */
  async function run(action: () => Promise<void>) {
    setSaving(true)
    setErrors({})
    try {
      await action()
    } catch (failure) {
      setErrors({ save: `Neuloženo. ${errorText(failure)}` })
      setSaving(false)
    }
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const name = fields.name.trim()
    const { amount, error } = parseAmount(fields.amount)
    if (!name || amount === undefined) {
      setErrors({ name: name ? undefined : 'Napište název.', amount: error })
      event.currentTarget.querySelector<HTMLElement>(`[name=${name ? 'amount' : 'name'}]`)?.focus()
      return
    }
    void run(() => onSave({ name, amount, weekly: fields.weekly, note: fields.note.trim() || null }))
  }

  return (
    <form
      noValidate
      onSubmit={submit}
      aria-label={line ? `Upravit řádek ${line.name}` : 'Nový řádek'}
      aria-busy={saving}
      data-unsaved={fields !== saved || undefined}
      className="my-3 space-y-4 rounded border border-neutral-400 p-3 aria-busy:opacity-60"
    >
      <div>
        <label htmlFor={`${id}-name`}>Název</label>
        <input
          id={`${id}-name`}
          name="name"
          maxLength={100}
          autoComplete="off"
          autoFocus={!line}
          readOnly={saving}
          value={fields.name}
          onChange={(event) => change({ name: event.target.value })}
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={errors.name && `${id}-name-error`}
          className="mt-1 h-11 w-full rounded border border-neutral-500 px-3 aria-invalid:border-red-800"
        />
        {errors.name && <ErrorNote id={`${id}-name-error`}>{errors.name}</ErrorNote>}
      </div>
      <AmountField
        label="Částka (Kč)"
        hint="Výdaj napište s minusem, příjem bez něj."
        autoFocus={!!line}
        readOnly={saving}
        value={fields.amount}
        onChange={(amount) => change({ amount })}
        error={errors.amount}
      />
      <label className="flex min-h-11 items-center gap-3">
        <input
          type="checkbox"
          checked={fields.weekly}
          onChange={(event) => !saving && change({ weekly: event.target.checked })}
          className="size-6 shrink-0 accent-teal-800"
        />
        Platí se každý týden
      </label>
      <div>
        <label htmlFor={`${id}-note`}>Poznámka (nepovinná)</label>
        <input
          id={`${id}-note`}
          maxLength={500}
          autoComplete="off"
          readOnly={saving}
          value={fields.note}
          onChange={(event) => change({ note: event.target.value })}
          className="mt-1 h-11 w-full rounded border border-neutral-500 px-3"
        />
      </div>
      {errors.save && <ErrorNote>{errors.save}</ErrorNote>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" look="primary">
          {saving ? 'Ukládám…' : line ? 'Uložit' : 'Přidat'}
        </Button>
        <Button onClick={onClose} disabled={saving}>
          {line ? 'Zrušit' : 'Zavřít'}
        </Button>
        {onDelete && (
          <span className="ml-auto">
            <Button
              disabled={saving}
              onClick={() => window.confirm(`Opravdu smazat řádek „${line?.name}“?`) && void run(onDelete)}
            >
              Smazat
            </Button>
          </span>
        )}
      </div>
    </form>
  )
}
