import type { Ref } from 'react'
import { formatAmount, parseUnsigned } from '../amount.ts'
import { FIRST_DAY, formatDay, pastDayProblem, today } from '../day.ts'
import { AmountField } from '../editing/AmountField.tsx'
import { EditForm } from '../editing/EditForm.tsx'
import { TextField } from '../editing/TextField.tsx'
import { useEditForm } from '../editing/useEditForm.ts'
import type { Snapshot } from './api.ts'

type Fields = Pick<Snapshot, 'date' | 'total'>

type Props = {
  ref?: Ref<HTMLFormElement>
  /** Missing for a new snapshot. The date of a saved one cannot be changed. */
  line?: Snapshot
  /** False when a new form opens while the user is typing somewhere else. */
  autoFocus?: boolean
  /** Days that already have a snapshot. */
  taken?: (date: string) => boolean
  onSave: (fields: Fields) => Promise<void>
  onDelete?: () => Promise<void>
  onClose: () => void
}

export function SnapshotForm({ ref, line, autoFocus = true, taken, onSave, onDelete, onClose }: Props) {
  const state = useEditForm({ date: line?.date ?? '', total: line ? formatAmount(line.total) : '' })
  const { fields, errors, saving, change, submit } = state
  const title = line && `stav z ${formatDay(line.date)}`

  function send(form: HTMLFormElement) {
    const { date } = fields
    const { amount, error } = parseUnsigned(fields.total)
    const alreadyThere = taken?.(date) ? 'Tenhle den už v seznamu je. Opravte ho tam tužkou.' : undefined
    submit(form, { date: line ? undefined : (pastDayProblem(date) ?? alreadyThere), total: error }, () =>
      onSave({ date, total: amount! }),
    )
  }

  return (
    <EditForm
      ref={ref}
      label={title ? `Upravit ${title}` : 'Nový stav'}
      state={state}
      closeQuestion={line ? undefined : 'Opravdu zahodit rozepsaný stav?'}
      onSubmit={send}
      onClose={onClose}
      deleteQuestion={line && `Opravdu smazat ${title} (${formatAmount(line.total)} Kč)?`}
      onDelete={onDelete}
    >
      {!line && (
        <TextField
          label="Datum"
          name="date"
          type="date"
          min={FIRST_DAY}
          max={today()}
          autoFocus={autoFocus}
          readOnly={saving}
          value={fields.date}
          onChange={(date) => change({ date })}
          error={errors.date}
        />
      )}
      <AmountField
        label={`Celkem${line ? ` k ${formatDay(line.date)}` : ''} (Kč)`}
        name="total"
        autoFocus={line && autoFocus}
        readOnly={saving}
        value={fields.total}
        onChange={(total) => change({ total })}
        hint={line?.types.length ? 'Jiná částka smaže součty podle typů, protože by k ní neseděly.' : undefined}
        error={errors.total}
      />
    </EditForm>
  )
}
