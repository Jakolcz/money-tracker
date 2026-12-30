import { useRef } from 'react'
import { formatCzk, formatQuantity, unitOf } from '../amount.ts'
import { Button } from '../Button.tsx'
import { formatDay } from '../day.ts'
import { AddNew } from '../editing/AddNew.tsx'
import { ErrorNote } from '../editing/ErrorNote.tsx'
import { mayMoveFocus } from '../editing/focus.ts'
import { isGone } from '../editing/useLineEditor.ts'
import { type Save, useChoice } from '../editing/useSaved.ts'
import { errorText, MessageError } from '../errorText.ts'
import { addPurchase, deletePurchase, type Line, type Portfolio, type Purchase, type PurchaseRequest } from './api.ts'
import { PurchaseForm } from './PurchaseForm.tsx'
import { isConflict, useTypedFor } from './useTypedFor.ts'

type Props = {
  line: Line
  save: Save<Portfolio>
  refresh: () => Promise<void>
  /** Takes over the focus of a deleted purchase. */
  onDeleted: () => void
}

export function Purchases({ line, save, refresh, onDeleted }: Props) {
  const unit = unitOf[line.currency]

  const { typedFor, startTyping, saveTyped } = useTypedFor(line, save)

  const add = (purchase: PurchaseRequest) =>
    saveTyped({
      // The server does not learn what currency the quantity was typed in.
      load: true,
      // The form has checked the quantity for the currency on the screen, which may be a third one.
      refuse: ({ currency }, asked) => currency === 'CZK' || currency !== asked.currency || currency !== line.currency,
      request: () => addPurchase(line.id, purchase),
    })

  function explain(error: unknown): never {
    if (!isConflict(error)) throw error
    throw new MessageError(
      typedFor.current.currency === 'CZK'
        ? 'Neuloženo. Řádek je mezitím v Kč a k takovému se nákupy nezapisují.'
        : 'Neuloženo. Řádek má mezitím jinou měnu. Zkontrolujte množství a uložte nákup znovu.',
    )
  }

  return (
    <div className="mb-3 border-l-4 border-neutral-200 pl-3">
      {line.averagePrice !== null && (
        <p className="pb-3">
          Průměrná nákupní cena: <strong className="font-semibold tabular-nums">{formatCzk(line.averagePrice)}</strong> za 1{' '}
          {unit}
        </p>
      )}
      {line.purchases.length > 0 && line.amount > 0 && (
        <p className="pb-3">
          Mimo nákupy je na řádku ještě {formatQuantity(line.amount)} {unit}. Změníte to tužkou.
        </p>
      )}
      <AddNew
        what="nákup"
        add={add}
        refresh={refresh}
        form={({ onSave, ...props }) => (
          <PurchaseForm
            {...props}
            currency={line.currency}
            onTyping={startTyping}
            onSave={(purchase) => onSave(purchase).catch(explain)}
          />
        )}
      />
      {line.purchases.length > 0 && (
        <ul aria-label={`Nákupy řádku ${line.name}`} className="mt-2 divide-y divide-neutral-200">
          {line.purchases.map((purchase) => (
            <PurchaseRow
              key={purchase.id}
              purchase={purchase}
              unit={unit}
              remove={async () => {
                try {
                  await save(() => deletePurchase(purchase.id))
                } catch (error) {
                  if (!isGone(error)) throw error
                  // Deleted elsewhere in the meantime, so the list is old.
                  await refresh()
                }
              }}
              onDeleted={onDeleted}
            />
          ))}
        </ul>
      )}
    </div>
  )
}

type RowProps = { purchase: Purchase; unit: string; remove: () => Promise<void>; onDeleted: () => void }

function PurchaseRow({ purchase, unit, remove, onDeleted }: RowProps) {
  const { date, czk, quantity } = purchase
  const row = useRef<HTMLLIElement>(null)
  const removal = useChoice(false, async () => {
    await remove()
    if (mayMoveFocus(row.current)) onDeleted()
  })
  const question = `Opravdu smazat nákup z ${formatDay(date)} za ${formatCzk(czk)}?`

  return (
    <li ref={row} className="py-1">
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1">{formatDay(date)}</span>
        <span className="text-right tabular-nums">
          {formatQuantity(quantity)} {unit}
          <span className="block text-sm text-neutral-600">za {formatCzk(czk)}</span>
        </span>
        <Button
          aria-label={`Smazat nákup z ${formatDay(date)} za ${formatCzk(czk)}`}
          onClick={() => !removal.value && window.confirm(question) && void removal.choose(true)}
        >
          <span aria-hidden="true">{removal.value ? '…' : '✕'}</span>
        </Button>
      </div>
      {removal.error !== undefined && <ErrorNote>Nesmazáno. {errorText(removal.error)}</ErrorNote>}
    </li>
  )
}
