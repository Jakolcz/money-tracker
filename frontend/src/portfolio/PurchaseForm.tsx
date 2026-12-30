import { type RefObject, useRef } from 'react'
import { type Currency, parseUnsigned, unitOf } from '../amount.ts'
import { ApiError } from '../api/client.ts'
import { FIRST_DAY, pastDayProblem, today } from '../day.ts'
import { AmountField } from '../editing/AmountField.tsx'
import { EditForm } from '../editing/EditForm.tsx'
import { TextField } from '../editing/TextField.tsx'
import { useEditForm } from '../editing/useEditForm.ts'
import { MessageError } from '../errorText.ts'
import type { PurchaseRequest } from './api.ts'
import { parseRate, suggestQuantity } from './suggestQuantity.ts'

/** `quantity` is missing until it is typed by hand. Until then the field shows what comes out of the rate. */
type Fields = { date: string; czk: string; rate: string; quantity?: string }

/** `typedIn` is the currency that the quantity was typed in. After a conflict it is the one that the line has now. */
export type TypedPurchase = PurchaseRequest & { typedIn: RefObject<Currency> }

type Props = { currency: Currency; autoFocus: boolean; onSave: (purchase: TypedPurchase) => Promise<void>; onClose: () => void }

const notAboveZero = (amount?: number) => (amount === 0 ? 'Napište částku větší než 0.' : undefined)

export function PurchaseForm({ currency, autoFocus, onSave, onClose }: Props) {
  const state = useEditForm<Fields>({ date: today(), czk: '', rate: '' })
  const { fields, errors, saving, submit } = state
  const typedIn = useRef(currency)
  const unit = unitOf[currency]
  const suggested = suggestQuantity(fields.czk, fields.rate, currency)
  const quantity = fields.quantity ?? suggested ?? ''
  // A quantity typed by hand comes from a statement, so it stays. An emptied one makes room for the suggestion again.
  const byHand = fields.quantity || undefined

  function change(values: Partial<Fields>) {
    // An empty form can stay open for long.
    if (!state.unsaved) typedIn.current = currency
    state.change(values)
  }

  async function save(purchase: PurchaseRequest) {
    try {
      await onSave({ ...purchase, typedIn })
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 409)) throw error
      throw new MessageError(
        typedIn.current === 'CZK'
          ? 'Neuloženo. Řádek je mezitím v Kč a k takovému se nákupy nezapisují.'
          : 'Neuloženo. Řádek má mezitím jinou měnu. Zkontrolujte množství a uložte nákup znovu.',
      )
    }
  }

  function send(form: HTMLFormElement) {
    const czk = parseUnsigned(fields.czk)
    const rate = parseRate(fields.rate)
    const bought = parseUnsigned(quantity, currency, 10)
    const problems = {
      date: pastDayProblem(fields.date),
      czk: czk.error ?? notAboveZero(czk.amount),
      // Only a helper, so it does not matter once the quantity is there.
      rate: fields.rate.trim() && !quantity ? (rate.error ?? notAboveZero(rate.amount)) : undefined,
      // For a line that is in CZK by now, no quantity is right. Saving explains it.
      quantity: currency === 'CZK' ? undefined : (bought.error ?? notAboveZero(bought.amount)),
    }
    submit(form, problems, () => save({ date: fields.date, czk: czk.amount!, quantity: bought.amount! }))
  }

  return (
    <EditForm
      label="Nový nákup"
      state={state}
      closeQuestion="Opravdu zahodit rozepsaný nákup?"
      onSubmit={send}
      onClose={onClose}
    >
      <TextField
        label="Datum"
        name="date"
        type="date"
        min={FIRST_DAY}
        max={today()}
        readOnly={saving}
        value={fields.date}
        onChange={(date) => change({ date })}
        error={errors.date}
      />
      <AmountField
        label="Zaplaceno (Kč)"
        name="czk"
        autoFocus={autoFocus}
        readOnly={saving}
        value={fields.czk}
        onChange={(czk) => change({ czk, quantity: byHand })}
        error={errors.czk}
      />
      <AmountField
        label={`Kurz (Kč za 1 ${unit}, nepovinný)`}
        name="rate"
        readOnly={saving}
        value={fields.rate}
        onChange={(rate) => change({ rate, quantity: byHand })}
        hint="Jen doplní množství, neukládá se."
        error={errors.rate}
      />
      <AmountField
        label={`Množství (${unit})`}
        name="quantity"
        readOnly={saving}
        value={quantity}
        onChange={(text) => change({ quantity: text })}
        hint={suggested && fields.quantity === undefined ? 'Spočítáno z kurzu. Podle výpisu ho můžete přepsat.' : undefined}
        error={errors.quantity}
      />
    </EditForm>
  )
}
