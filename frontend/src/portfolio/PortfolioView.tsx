import { type ReactNode, useRef, useState } from 'react'
import { formatCzk } from '../amount.ts'
import { AddNew } from '../editing/AddNew.tsx'
import { ErrorNote } from '../editing/ErrorNote.tsx'
import { mayMoveFocus } from '../editing/focus.ts'
import { OutdatedNote } from '../editing/OutdatedNote.tsx'
import { TotalBar } from '../editing/TotalBar.tsx'
import { useLeaveQuestion } from '../editing/unsaved.ts'
import type { Save } from '../editing/useSaved.ts'
import { daysSince, formatDay } from '../day.ts'
import type { Draft } from './AmountForm.tsx'
import { addLine, type Line, linesOf, type LineRequest, type Portfolio } from './api.ts'
import { LineForm } from './LineForm.tsx'
import { LineRow } from './LineRow.tsx'
import { TypeHeader } from './TypeHeader.tsx'

/** Over holidays a rate is a few days old. Anything older means that the server cannot download it. */
const OLD_RATE_DAYS = 7

type Props = {
  portfolio: Portfolio
  saving: boolean
  outdated: boolean
  save: Save<Portfolio>
  refresh: () => Promise<void>
}

export function PortfolioView({ portfolio, saving, outdated, save, refresh }: Props) {
  /** What was typed over the amounts, by the id of the line. */
  const [drafts, setDrafts] = useState<Record<string, Draft | undefined>>({})
  /** Lines that turned out to be deleted elsewhere. */
  const [gone, setGone] = useState<Line[]>([])
  const total = useRef<HTMLParagraphElement>(null)
  const list = useRef<HTMLUListElement>(null)

  useLeaveQuestion()

  const lines = linesOf(portfolio)
  const unsaved = lines.filter(({ id }) => drafts[id] && !drafts[id].sending).length
  const withoutValue = lines.filter((line) => line.value === null)
  const missingRates = [...new Set(withoutValue.map((line) => line.currency))].join(' a ')

  const oldRates = portfolio.rates.filter(
    ({ currency, validAt }) => daysSince(validAt) > OLD_RATE_DAYS && lines.some((line) => line.currency === currency),
  )

  const focusTotal = () => total.current?.focus({ preventScroll: true })

  /** Goes to the next amount in the list, and from the last one to the total. */
  function focusNext(input: HTMLInputElement) {
    const inputs = Array.from(list.current!.querySelectorAll<HTMLInputElement>('input[data-amount]'))
    const next = inputs[inputs.indexOf(input) + 1]
    if (next) next.focus()
    else focusTotal()
  }

  function onGone(line: Line) {
    // The row may be going away with the whole page.
    if (!total.current) return
    setGone((lines) => (lines.some(({ id }) => id === line.id) ? lines : [...lines, line]))
    if (mayMoveFocus(document.getElementById(line.id))) focusTotal()
    refresh().catch(() => {})
  }

  let note: ReactNode
  if (unsaved > 0) {
    note = (
      <>
        Neuložené částky: {unsaved}.{' '}
        <button
          type="button"
          aria-label="Uložit všechny neuložené částky"
          className="underline"
          onClick={() => {
            // This button goes away. A row with a mistake takes the focus over.
            focusTotal()
            list.current!.querySelectorAll<HTMLFormElement>('form[data-amount-unsaved]').forEach((row) => row.requestSubmit())
          }}
        >
          Uložit
        </button>
      </>
    )
  } else if (outdated) note = <OutdatedNote refresh={refresh} />
  else if (oldRates.length > 0) {
    note = `Starý kurz: ${oldRates.map(({ currency, validAt }) => `${currency} z ${formatDay(validAt)}`).join(', ')}`
  }

  return (
    <div data-unsaved={saving || undefined}>
      <TotalBar
        ref={total}
        label="Celkem"
        value={portfolio.total === null ? `chybí kurz ${missingRates}` : formatCzk(portfolio.total)}
        saving={saving}
        note={note}
      >
        {gone.length > 0 && (
          <div className="flex items-start justify-between gap-2 pb-1 text-sm wrap-anywhere">
            <ErrorNote>Na serveru už chybí {gone.map(({ name }) => `„${name}“`).join(', ')}.</ErrorNote>
            <button
              type="button"
              aria-label="Skrýt zprávu o chybějících řádcích"
              className="min-h-7 shrink-0 underline"
              onClick={() => {
                setGone([])
                focusTotal()
              }}
            >
              Skrýt
            </button>
          </div>
        )}
      </TotalBar>

      {portfolio.total === null && (
        <p className="mt-4 rounded border border-neutral-400 p-3 wrap-anywhere">
          Bez kurzu {missingRates} nemají hodnotu řádky: {withoutValue.map((line) => line.name).join(', ')}. Součet bez
          nich by byl špatně, proto tu není. Server stahuje kurzy sám několikrát za hodinu, takže stačí přijít později. Částky
          můžete upravovat i teď.
        </p>
      )}

      {lines.length === 0 ? (
        <p className="py-6">Portfolio je zatím prázdné. Přidejte první řádek, třeba spořicí účet nebo akciový fond.</p>
      ) : (
        // One list for all types. With a list for each, a line that gets another type would be built anew and forget
        // its form and what was typed.
        <ul ref={list} className="divide-y divide-neutral-200">
          {portfolio.types.flatMap(({ type, total: subtotal, share }) => [
            <TypeHeader key={type} type={type} total={subtotal} share={share} />,
            ...lines
              .filter((line) => line.type === type)
              .map((line) => (
                <LineRow
                  key={line.id}
                  line={line}
                  rate={portfolio.rates.find(({ currency }) => currency === line.currency)}
                  draft={drafts[line.id]}
                  onDraft={(change) => setDrafts((all) => ({ ...all, [line.id]: change(all[line.id]) }))}
                  onNext={focusNext}
                  save={save}
                  refresh={refresh}
                  onDeleted={focusTotal}
                  onGone={() => onGone(line)}
                />
              )),
          ])}
        </ul>
      )}

      <div className="mt-3">
        <AddNew
          what="řádek"
          add={(line: LineRequest) => save(() => addLine(line))}
          refresh={refresh}
          form={(props) => <LineForm {...props} />}
        />
      </div>
    </div>
  )
}
