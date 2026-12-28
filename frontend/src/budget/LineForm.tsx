import { type Ref, useId } from 'react'
import { formatAmount, parseAmount } from '../amount.ts'
import { AmountField } from '../editing/AmountField.tsx'
import { EditForm } from '../editing/EditForm.tsx'
import { ErrorNote } from '../editing/ErrorNote.tsx'
import { TextField } from '../editing/TextField.tsx'
import { useEditForm } from '../editing/useEditForm.ts'
import type { Line, LineRequest } from './api.ts'

/** `income` is missing when nothing says which it is: a zero has no sign. */
type Fields = { name: string; income?: boolean; amount: string; weekly: boolean; note: string }

type Props = {
  ref?: Ref<HTMLFormElement>
  /** Missing for a new line. */
  line?: Line
  /** False when a new form opens while the user is typing somewhere else. */
  autoFocus?: boolean
  onSave: (fields: Omit<LineRequest, 'paid'>) => Promise<void>
  onDelete?: () => Promise<void>
  onClose: () => void
}

export function LineForm({ ref, line, autoFocus = true, onSave, onDelete, onClose }: Props) {
  const id = useId()
  const state = useEditForm<Fields>({
    name: line?.name ?? '',
    income: line?.amount === 0 ? undefined : !!line && line.amount > 0,
    amount: line ? formatAmount(Math.abs(line.amount)) : '',
    weekly: line?.weekly ?? false,
    note: line?.note ?? '',
  })
  const { fields, errors, saving, change, submit } = state

  function send(form: HTMLFormElement) {
    const name = fields.name.trim()
    const parsed = parseAmount(fields.amount)
    const amount = parsed.amount ?? 0
    const problems = {
      name: name ? undefined : 'Napište název.',
      income: amount && fields.income === undefined ? 'Vyberte výdaj, nebo příjem.' : undefined,
      // Taking the minus as an expense, or ignoring it, would both be a guess.
      amount: /^\s*[-−]/.test(fields.amount)
        ? 'Částku napište bez minusu a nad ní vyberte výdaj, nebo příjem.'
        : parsed.error,
    }
    submit(form, problems, () =>
      onSave({ name, amount: fields.income ? amount : -amount, weekly: fields.weekly, note: fields.note.trim() || null }),
    )
  }

  return (
    <EditForm
      ref={ref}
      label={line ? `Upravit řádek ${line.name}` : 'Nový řádek'}
      state={state}
      closeQuestion={line ? undefined : 'Opravdu zahodit rozepsaný řádek?'}
      onSubmit={send}
      onClose={onClose}
      deleteQuestion={`Opravdu smazat řádek „${line?.name}“?`}
      onDelete={onDelete}
    >
      <TextField
        label="Název"
        name="name"
        maxLength={100}
        autoFocus={autoFocus && !line}
        readOnly={saving}
        value={fields.name}
        onChange={(name) => change({ name })}
        error={errors.name}
      />
      <div>
        <div role="radiogroup" aria-label="Druh" aria-describedby={errors.income && `${id}-kind-error`} className="flex gap-6">
          {[false, true].map((income) => (
            <label key={String(income)} className="flex min-h-11 items-center gap-2">
              <input
                type="radio"
                name="income"
                checked={fields.income === income}
                onChange={() => change({ income })}
                className="size-5 shrink-0 accent-teal-800"
              />
              {income ? 'Příjem' : 'Výdaj'}
            </label>
          ))}
        </div>
        {errors.income && <ErrorNote id={`${id}-kind-error`}>{errors.income}</ErrorNote>}
      </div>
      <AmountField
        label="Částka (Kč)"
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
          onChange={(event) => change({ weekly: event.target.checked })}
          className="size-6 shrink-0 accent-teal-800"
        />
        Platí se každý týden
      </label>
      <TextField
        label="Poznámka (nepovinná)"
        maxLength={500}
        readOnly={saving}
        value={fields.note}
        onChange={(note) => change({ note })}
      />
    </EditForm>
  )
}
