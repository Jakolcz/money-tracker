import { useRef, useState } from 'react'
import { formatCzk, formatQuantity, unitOf } from '../amount.ts'
import { formatDay } from '../day.ts'
import { ApiError } from '../api/client.ts'
import { useLineEditor } from '../editing/useLineEditor.ts'
import type { Save } from '../editing/useSaved.ts'
import { MessageError } from '../errorText.ts'
import { AmountForm, type Draft } from './AmountForm.tsx'
import { deleteLine, type Line, type LineRequest, linesOf, type Portfolio, type Rate, updateLine } from './api.ts'
import { LineForm } from './LineForm.tsx'
import { Purchases } from './Purchases.tsx'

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

  /** The line that the amount in the form is typed for. */
  const opened = useRef(line)

  /** `typedFor` is the line as it was when the amount was typed. */
  async function update(change: Partial<LineRequest>, typedFor: Line) {
    try {
      await save((portfolio) => {
        const latest = linesOf(portfolio).find((other) => other.id === line.id) ?? line
        // In another currency, or next to purchases that were not there, the amount would mean something else.
        const otherMeaning =
          latest.currency !== typedFor.currency || (latest.purchases.length > 0 && typedFor.purchases.length === 0)
        if (otherMeaning && ('amount' in change || 'currency' in change)) {
          opened.current = latest
          throw new MessageError(
            'Neuloženo. Řádek má mezitím jinou měnu nebo nové nákupy. Zkontrolujte částku a uložte ji znovu.',
          )
        }
        return updateLine(latest, change)
      })
    } catch (error) {
      // Shows right away what is in the way, for example purchases that lock the currency.
      if (error instanceof ApiError && error.status === 409) await refresh().catch(() => {})
      throw error
    }
  }
  const { editing, refocus, edit, form } = useLineEditor<Line, LineRequest>({
    line,
    typed: draft !== undefined || showPurchases,
    async update(change) {
      await update(change, opened.current)
      if (change.currency === 'CZK') setShowPurchases(false)
    },
    remove: () => save(() => deleteLine(line.id)),
    onDeleted,
    onGone,
  })

  function togglePurchases() {
    const typed = purchases.current?.querySelector('[data-unsaved]')
    if (typed && !window.confirm('Opravdu zahodit rozepsaný nákup?')) return
    setShowPurchases(!showPurchases)
  }

  const unit = unitOf[line.currency]

  return (
    <li id={line.id} className="py-1">
      {editing ? (
        <LineForm {...form} />
      ) : (
        <AmountForm
          line={line}
          draft={draft}
          onDraft={onDraft}
          onSave={(amount, typedFor) => update({ amount }, typedFor)}
          onNext={onNext}
          onGone={onGone}
          onEdit={() => {
            opened.current = line
            edit()
          }}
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
