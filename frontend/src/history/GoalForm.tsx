import type { Ref } from 'react'
import { formatAmount, parseUnsigned } from '../amount.ts'
import { today } from '../day.ts'
import { AmountField } from '../editing/AmountField.tsx'
import { EditForm } from '../editing/EditForm.tsx'
import { TextField } from '../editing/TextField.tsx'
import { useEditForm } from '../editing/useEditForm.ts'
import type { GoalRequest } from './api.ts'

type Props = {
  ref: Ref<HTMLFormElement>
  /** Empty for a new goal. */
  line: Partial<GoalRequest>
  onSave: (goal: GoalRequest) => Promise<void>
  onDelete?: () => Promise<void>
  onClose: () => void
}

function dateProblem(date: string) {
  if (!date) return 'Vyplňte datum.'
  return date < today() ? 'Vyberte dnešek nebo pozdější den.' : undefined
}

export function GoalForm({ ref, line: goal, onSave, onDelete, onClose }: Props) {
  const state = useEditForm({
    amount: goal.amount === undefined ? '' : formatAmount(goal.amount),
    targetDate: goal.targetDate ?? '',
  })
  const { fields, errors, saving, change, submit } = state

  function send(form: HTMLFormElement) {
    const { amount, error } = parseUnsigned(fields.amount)
    const problems = {
      amount: error ?? (amount === 0 ? 'Napište částku větší než 0.' : undefined),
      targetDate: dateProblem(fields.targetDate),
    }
    submit(form, problems, () => onSave({ amount: amount!, targetDate: fields.targetDate }))
  }

  return (
    <EditForm
      ref={ref}
      label="Cíl"
      state={state}
      onSubmit={send}
      onClose={onClose}
      deleteQuestion="Opravdu smazat cíl? Uložené stavy zůstanou."
      onDelete={onDelete}
    >
      <AmountField
        label="Kolik chcete mít (Kč)"
        autoFocus
        readOnly={saving}
        value={fields.amount}
        onChange={(amount) => change({ amount })}
        error={errors.amount}
      />
      <TextField
        label="Do kdy"
        name="targetDate"
        type="date"
        min={today()}
        max="9999-12-31"
        readOnly={saving}
        value={fields.targetDate}
        onChange={(targetDate) => change({ targetDate })}
        error={errors.targetDate}
      />
    </EditForm>
  )
}
