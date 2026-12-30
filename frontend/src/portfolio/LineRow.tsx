import { useRef, useState } from 'react'
import { formatCzk, formatQuantity, unitOf } from '../amount.ts'
import { formatDay } from '../day.ts'
import { useLineEditor } from '../editing/useLineEditor.ts'
import type { Save } from '../editing/useSaved.ts'
import { MessageError } from '../errorText.ts'
import { AmountForm, type Draft } from './AmountForm.tsx'
import { deleteLine, type Line, type LineRequest, type Portfolio, type Rate, updateLine } from './api.ts'
import { LineForm } from './LineForm.tsx'
import { Purchases } from './Purchases.tsx'
import { isConflict, useTypedFor } from './useTypedFor.ts'

type Props = {
  line: Line
  /** Missing for CZK, and for a currency whose rate the server does not have. */
  rate?: Rate
  draft?: Draft
  onDraft: (change: (current?: Draft) => Draft | undefined) => void
  onNext: (input: HTMLInputElement) => void
  save: Save<Portfolio>
  refresh: () => Promise<void>
  onDeleted: () => void
  /** The line was deleted elsewhere. */
  onGone: () => void
}

export function LineRow({ line, rate, draft, onDraft, onNext, save, refresh, onDeleted, onGone }: Props) {
  const [showPurchases, setShowPurchases] = useState(false)
  const purchases = useRef<HTMLDivElement>(null)
  const purchasesButton = useRef<HTMLButtonElement>(null)
  const pencil = useRef<HTMLButtonElement>(null)
  /** For the amount in the list and for the form, because only one of them is there at a time. */
  const { startTyping, saveTyped } = useTypedFor(line, save)

  async function update(change: Partial<LineRequest>) {
    const typed = 'amount' in change || 'currency' in change
    try {
      await saveTyped({
        // The server refuses only another currency next to purchases. An amount in CZK is sent with its currency and
        // cannot be next to purchases, so a line in CZK needs no other call.
        load: typed && line.purchases.length === 0 && ('currency' in change || line.currency !== 'CZK'),
        // In another currency, or next to purchases that were not there, the amount would mean something else. And a
        // currency chosen alone is meant for the amount that was on the screen.
        refuse: (latest, asked) =>
          typed &&
          (latest.currency !== asked.currency ||
            (latest.purchases.length > 0 && asked.purchases.length === 0) ||
            (!('amount' in change) && latest.amount !== asked.amount)),
        request: (latest) => updateLine(latest, change),
      })
    } catch (error) {
      if (!isConflict(error)) throw error
      throw new MessageError(
        'Neuloženo. Řádek má mezitím jinou měnu, částku nebo nové nákupy. Zkontrolujte částku a uložte ji znovu.',
      )
    }
    if (change.currency === 'CZK') setShowPurchases(false)
  }
  const { editing, refocus, edit, form } = useLineEditor<Line, LineRequest>({
    line,
    typed: draft !== undefined || showPurchases,
    update,
    remove: () => save(() => deleteLine(line.id)),
    onDeleted,
    onGone,
  })

  function togglePurchases() {
    const typed = purchases.current?.querySelector('[data-unsaved]')
    if (typed && !window.confirm('Opravdu zahodit rozepsaný nákup?')) return
    setShowPurchases(!showPurchases)
    // The button that was pressed goes away.
    if (line.currency === 'CZK') (pencil.current ?? form.ref.current?.querySelector('button'))?.focus()
  }

  const unit = unitOf[line.currency]

  return (
    <li id={line.id} className="py-1">
      {editing ? (
        <LineForm {...form} onTyping={startTyping} />
      ) : (
        <AmountForm
          line={line}
          draft={draft}
          onDraft={(change) => {
            if (!draft) startTyping()
            onDraft(change)
          }}
          onSave={(amount) => update({ amount })}
          onNext={onNext}
          onGone={onGone}
          onEdit={edit}
          button={pencil}
          refocus={refocus}
        />
      )}
      {/* A purchase being typed must not vanish when the line gets CZK on another device. */}
      {(line.currency !== 'CZK' || showPurchases) && (
        <>
          {rate && (
            <p className="text-sm text-neutral-600">
              Kurz {formatQuantity(rate.czk)} Kč z {formatDay(rate.validAt)}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-x-2">
            <button
              ref={purchasesButton}
              type="button"
              aria-expanded={showPurchases}
              className="min-h-11 text-teal-800 underline"
              onClick={togglePurchases}
            >
              Nákupy<span className="sr-only"> řádku {line.name}</span> ({line.purchases.length}){' '}
              <span aria-hidden="true">{showPurchases ? '▴' : '▾'}</span>
            </button>
            <span className="font-semibold tabular-nums">
              {line.value === null ? `bez hodnoty, chybí kurz ${unit}` : formatCzk(line.value)}
            </span>
          </div>
          {showPurchases && (
            <div ref={purchases}>
              <Purchases
                line={line}
                save={save}
                refresh={refresh}
                onDeleted={() => purchasesButton.current?.focus({ preventScroll: true })}
              />
            </div>
          )}
        </>
      )}
    </li>
  )
}
