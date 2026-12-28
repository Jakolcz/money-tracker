import { type SubmitEvent, useId, useState } from 'react'
import { formatAmount, parseAmount } from '../amount.ts'
import { Button } from '../Button.tsx'
import { saveErrorText } from '../errorText.ts'
import { AmountField } from './AmountField.tsx'
import type { Line, LineRequest } from './api.ts'
import { ErrorNote } from './ErrorNote.tsx'

/** `income` is missing when nothing says which it is: a zero has no sign. */
type Fields = { name: string; income?: boolean; amount: string; weekly: boolean; note: string }

type Props = {
  /** Missing for a new line. */
  line?: Line
  onSave: (fields: Omit<LineRequest, 'paid'>) => Promise<void>
  onDelete?: () => Promise<void>
  onClose: () => void
}

export function LineForm({ line, onSave, onDelete, onClose }: Props) {
  const id = useId()
  /** Only what was changed, so that the rest follows the line when it is loaded again. */
  const [draft, setDraft] = useState<Partial<Fields>>({})
  const [errors, setErrors] = useState<{ name?: string; kind?: string; amount?: string; save?: string }>({})
  const [saving, setSaving] = useState(false)

  const saved: Fields = {
    name: line?.name ?? '',
    income: line?.amount === 0 ? undefined : !!line && line.amount > 0,
    amount: line ? formatAmount(Math.abs(line.amount)) : '',
    weekly: line?.weekly ?? false,
    note: line?.note ?? '',
  }
  const fields = { ...saved, ...draft }
  const unsaved = Object.keys(draft).length > 0

  function change<F extends keyof Fields>(field: F, value: Fields[F]) {
    if (saving) return
    const next = { ...draft, [field]: value }
    // Typed and taken back is not a change.
    if (value === saved[field]) delete next[field]
    setDraft(next)
  }

  /** On success the parent takes this form away, so only a failure is left to handle. */
  async function run(action: () => Promise<void>) {
    setSaving(true)
    setErrors({})
    try {
      await action()
    } catch (failure) {
      setErrors({ save: saveErrorText(failure) })
      setSaving(false)
    }
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving) return
    const name = fields.name.trim()
    const parsed = parseAmount(fields.amount)
    // Taking the minus as an expense, or ignoring it, would both be a guess.
    const amountError = /^\s*[-−]/.test(fields.amount)
      ? 'Částku napište bez minusu a nad ní vyberte výdaj, nebo příjem.'
      : parsed.error
    const kindError = parsed.amount && fields.income === undefined ? 'Vyberte výdaj, nebo příjem.' : undefined
    if (!name || kindError || amountError || parsed.amount === undefined) {
      setErrors({ name: name ? undefined : 'Napište název.', kind: kindError, amount: amountError })
      const first = !name ? 'name' : kindError ? 'kind' : 'amount'
      event.currentTarget.querySelector<HTMLElement>(`[name=${first}]`)?.focus()
      return
    }
    const amount = fields.income ? parsed.amount : -parsed.amount
    void run(() => onSave({ name, amount, weekly: fields.weekly, note: fields.note.trim() || null }))
  }

  function close() {
    if (!line && unsaved && !window.confirm('Opravdu zahodit rozepsaný řádek?')) return
    onClose()
  }

  return (
    <form
      noValidate
      onSubmit={submit}
      aria-label={line ? `Upravit řádek ${line.name}` : 'Nový řádek'}
      aria-busy={saving}
      data-unsaved={unsaved || undefined}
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
          onChange={(event) => change('name', event.target.value)}
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={errors.name && `${id}-name-error`}
          className="mt-1 h-11 w-full rounded border border-neutral-500 px-3 aria-invalid:border-red-800"
        />
        {errors.name && <ErrorNote id={`${id}-name-error`}>{errors.name}</ErrorNote>}
      </div>
      <div>
        <div role="radiogroup" aria-label="Druh" aria-describedby={errors.kind && `${id}-kind-error`} className="flex gap-6">
          {[false, true].map((income) => (
            <label key={String(income)} className="flex min-h-11 items-center gap-2">
              <input
                type="radio"
                name="kind"
                checked={fields.income === income}
                onChange={() => change('income', income)}
                className="size-5 shrink-0 accent-teal-800"
              />
              {income ? 'Příjem' : 'Výdaj'}
            </label>
          ))}
        </div>
        {errors.kind && <ErrorNote id={`${id}-kind-error`}>{errors.kind}</ErrorNote>}
      </div>
      <AmountField
        label="Částka (Kč)"
        autoFocus={!!line}
        readOnly={saving}
        value={fields.amount}
        onChange={(amount) => change('amount', amount)}
        error={errors.amount}
      />
      <label className="flex min-h-11 items-center gap-3">
        <input
          type="checkbox"
          checked={fields.weekly}
          onChange={(event) => change('weekly', event.target.checked)}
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
          onChange={(event) => change('note', event.target.value)}
          className="mt-1 h-11 w-full rounded border border-neutral-500 px-3"
        />
      </div>
      {errors.save && <ErrorNote>{errors.save}</ErrorNote>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" look="primary">
          {saving ? 'Ukládám…' : line ? 'Uložit' : 'Přidat'}
        </Button>
        <Button onClick={close} disabled={saving}>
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
