import { type Ref, useId } from 'react'
import { type Currency, formatQuantity, parseUnsigned, unitOf } from '../amount.ts'
import { AmountField } from '../editing/AmountField.tsx'
import { EditForm } from '../editing/EditForm.tsx'
import { ErrorNote } from '../editing/ErrorNote.tsx'
import { TextField } from '../editing/TextField.tsx'
import { useEditForm } from '../editing/useEditForm.ts'
import type { Line, LineRequest, LineType } from './api.ts'
import { typeNames } from './names.ts'

type Fields = { type?: LineType; name: string; currency: Currency; amount: string; note: string }

type Props = {
  ref?: Ref<HTMLFormElement>
  /** Missing for a new line. */
  line?: Line
  /** False when a new form opens while the user is typing somewhere else. */
  autoFocus?: boolean
  /** The amount and the currency are about to be typed. */
  onTyping?: () => void
  onSave: (line: LineRequest) => Promise<void>
  onDelete?: () => Promise<void>
  onClose: () => void
}

export function LineForm({ ref, line, autoFocus = true, onTyping, onSave, onDelete, onClose }: Props) {
  const id = useId()
  const saved: Fields = {
    type: line?.type,
    name: line?.name ?? '',
    currency: line?.currency ?? 'CZK',
    amount: line ? formatQuantity(line.amount) : '',
    note: line?.note ?? '',
  }
  const state = useEditForm(saved)
  const { fields, errors, saving, submit } = state
  const bought = line?.purchases.length ?? 0
  // Purchases may have been added on another device after a currency was chosen here.
  const currency = line && bought > 0 ? line.currency : fields.currency

  let hint: string | undefined
  if (bought > 0) hint = 'Nákupy se k němu přičtou samy. Když mimo ně nic nemáte, napište 0.'
  else if (currency !== 'CZK') hint = 'Bez nákupů, ty se zapisují zvlášť a k částce se přičtou. Může být i 0.'

  function change(values: Partial<Fields>) {
    if (fields.amount === saved.amount && currency === saved.currency) onTyping?.()
    state.change(values)
  }

  function send(form: HTMLFormElement) {
    const { type } = fields
    const name = fields.name.trim()
    const parsed = parseUnsigned(fields.amount, currency, 10)
    const problems = {
      type: type ? undefined : 'Vyberte typ.',
      name: name ? undefined : 'Napište název.',
      amount: parsed.error,
    }
    submit(form, problems, () =>
      onSave({ type: type!, name, currency, amount: parsed.amount!, note: fields.note.trim() || null }),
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
      deleteQuestion={`Opravdu smazat řádek „${line?.name}“${bought > 0 ? ` i s jeho nákupy (${bought})` : ''}?`}
      onDelete={onDelete}
    >
      <div>
        <label htmlFor={`${id}-type`}>Typ</label>
        <select
          id={`${id}-type`}
          name="type"
          autoFocus={autoFocus}
          value={fields.type ?? ''}
          onChange={(event) => change({ type: event.target.value as LineType })}
          aria-invalid={errors.type ? true : undefined}
          aria-describedby={errors.type && `${id}-type-error`}
          className="mt-1 h-11 w-full rounded border border-neutral-500 bg-white px-3 aria-invalid:border-red-800"
        >
          {!fields.type && <option value="">Vyberte</option>}
          {Object.entries(typeNames).map(([type, name]) => (
            <option key={type} value={type}>
              {name}
            </option>
          ))}
        </select>
        {errors.type && <ErrorNote id={`${id}-type-error`}>{errors.type}</ErrorNote>}
      </div>
      <TextField
        label="Název"
        name="name"
        maxLength={100}
        readOnly={saving}
        value={fields.name}
        onChange={(name) => change({ name })}
        error={errors.name}
      />
      <div>
        <div role="radiogroup" aria-label="Měna" aria-describedby={bought > 0 ? `${id}-currency-hint` : undefined} className="flex gap-6">
          {(['CZK', 'EUR', 'BTC'] as const).map((option) => (
            <label key={option} className="flex min-h-11 items-center gap-2">
              <input
                type="radio"
                name="currency"
                disabled={bought > 0}
                checked={currency === option}
                onChange={() => change({ currency: option })}
                className="size-5 shrink-0 accent-teal-800"
              />
              {option}
            </label>
          ))}
        </div>
        {bought > 0 && (
          <p id={`${id}-currency-hint`} className="text-sm text-neutral-600">
            Měnu nejde změnit, dokud má řádek nákupy.
          </p>
        )}
      </div>
      <AmountField
        label={`${bought > 0 ? 'Množství mimo nákupy' : 'Částka'} (${unitOf[currency]})`}
        readOnly={saving}
        value={fields.amount}
        onChange={(amount) => change({ amount })}
        hint={hint}
        error={errors.amount}
      />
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
