import { useRef, useState } from 'react'
import { formatCzk, formatQuantity, unitOf } from '../amount.ts'
import { formatDay } from '../day.ts'
import { useLineEditor } from '../editing/useLineEditor.ts'
import type { Save } from '../editing/useSaved.ts'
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

  const update = (change: Partial<LineRequest>) =>
    save((portfolio) => updateLine(linesOf(portfolio).find((other) => other.id === line.id) ?? line, change))
  const { editing, edit, form } = useLineEditor<Line, LineRequest>({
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
          onSave={(amount) => update({ amount })}
          onNext={onNext}
          onGone={onGone}
          onEdit={edit}
          edited={editing === false}
        />
      )}
      {line.currency !== 'CZK' && (
        <>
          <p className="text-sm text-neutral-600">
            Celkem {formatQuantity(line.quantity)} {unit}
            {rate && ` · kurz ${formatQuantity(rate.czk)} Kč z ${formatDay(rate.validAt)}`}
          </p>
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
