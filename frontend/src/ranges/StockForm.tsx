import type { Ref } from 'react'
import { formatAmount } from '../amount.ts'
import { FIRST_DAY, today } from '../day.ts'
import { AmountField } from '../editing/AmountField.tsx'
import { EditForm } from '../editing/EditForm.tsx'
import { TextField } from '../editing/TextField.tsx'
import { useEditForm } from '../editing/useEditForm.ts'
import type { Stock, StockRequest } from './api.ts'
import { checkStock, type StockFields } from './checkStock.ts'

type Props = {
  ref?: Ref<HTMLFormElement>
  /** Missing for a new stock. */
  line?: Stock
  /** False when a new form opens while the user is typing somewhere else. */
  autoFocus?: boolean
  /** Whether another stock has the ticker. */
  taken: (ticker: string) => boolean
  onSave: (stock: StockRequest) => Promise<void>
  onDelete?: () => Promise<void>
  onClose: () => void
}

const typed = (amount?: number | null) => (amount ? formatAmount(amount) : '')

export function StockForm({ ref, line, autoFocus = true, taken, onSave, onDelete, onClose }: Props) {
  const state = useEditForm<StockFields>({
    ticker: line?.ticker ?? '',
    currency: line?.currency ?? '',
    expensiveAbove: typed(line?.expensiveAbove),
    reasonableFrom: typed(line?.reasonableFrom),
    attractiveFrom: typed(line?.attractiveFrom),
    veryAttractiveFrom: typed(line?.veryAttractiveFrom),
    price: typed(line?.price),
    date: line?.date ?? today(),
    note: line?.note ?? '',
  })
  const { fields, errors, saving, change, submit } = state

  function send(form: HTMLFormElement) {
    const { problems, stock } = checkStock(fields)
    if (taken(stock.ticker)) problems.ticker = `${stock.ticker} už v seznamu je. Upravte ho tam tužkou.`
    submit(form, problems, () => onSave(stock))
  }

  const field = (name: keyof StockFields) => ({
    name,
    readOnly: saving,
    value: fields[name],
    onChange: (value: string) => change({ [name]: value }),
    error: errors[name],
  })
  const code = { autoCapitalize: 'characters', spellCheck: false }

  return (
    <EditForm
      ref={ref}
      label={line ? `Upravit titul ${line.ticker}` : 'Nový titul'}
      state={state}
      closeQuestion={line ? undefined : 'Opravdu zahodit rozepsaný titul?'}
      onSubmit={send}
      onClose={onClose}
      deleteQuestion={`Opravdu smazat titul ${line?.ticker} i s jeho pásmy?`}
      onDelete={onDelete}
    >
      <TextField label="Ticker" autoFocus={autoFocus} {...code} {...field('ticker')} />
      <TextField label="Měna (například USD)" {...code} {...field('currency')} />
      <AmountField label="Drahá nad" {...field('expensiveAbove')} />
      <AmountField label="Rozumná od" {...field('reasonableFrom')} />
      <AmountField label="Atraktivní od" {...field('attractiveFrom')} />
      <AmountField
        label="Velmi atraktivní od"
        hint="Pod touhle cenou stojí za to prověřit větší nákup."
        {...field('veryAttractiveFrom')}
      />
      <AmountField label="Poslední známá cena (nepovinná)" {...field('price')} />
      <TextField label="Datum ceny a pásem" type="date" min={FIRST_DAY} max={today()} {...field('date')} />
      <TextField label="Poznámka (nepovinná)" {...field('note')} />
    </EditForm>
  )
}
