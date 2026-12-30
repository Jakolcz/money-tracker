import { useRef, useState } from 'react'
import { ApiError } from '../api/client.ts'
import { AddNew } from '../editing/AddNew.tsx'
import { mayMoveFocus } from '../editing/focus.ts'
import { GoneNote } from '../editing/GoneNote.tsx'
import { OutdatedNote } from '../editing/OutdatedNote.tsx'
import { reserveRoom } from '../editing/reserveRoom.ts'
import { useLeaveQuestion } from '../editing/unsaved.ts'
import type { Save } from '../editing/useSaved.ts'
import { addStock, type Stock, type StockRanges, type StockRequest } from './api.ts'
import { StockForm } from './StockForm.tsx'
import { StockRow } from './StockRow.tsx'
import { Suggestions } from './Suggestions.tsx'

type Props = {
  stocks: Stock[]
  saving: boolean
  outdated: boolean
  save: Save<StockRanges>
  refresh: () => Promise<void>
  /** Takes over the focus of a stock that goes away. */
  focusTitle: () => void
}

export function RangesView({ stocks, saving, outdated, save, refresh, focusTitle }: Props) {
  /** Stocks that turned out to be deleted elsewhere. */
  const [gone, setGone] = useState<Stock[]>([])
  const page = useRef<HTMLDivElement>(null)

  useLeaveQuestion()

  const taken = (ticker: string, id?: string) => stocks.some((stock) => stock.ticker === ticker && stock.id !== id)

  const saveStock: Save<StockRanges> = async (request) => {
    try {
      await save(request)
    } catch (error) {
      // Shows right away what is in the way: another device has just added the ticker.
      if (error instanceof ApiError && error.status === 409) await refresh().catch(() => {})
      throw error
    }
  }

  function onGone(stock: Stock) {
    // The row may be going away with the whole page.
    if (!page.current) return
    setGone((others) => (others.some(({ id }) => id === stock.id) ? others : [...others, stock]))
    if (mayMoveFocus(document.getElementById(stock.id))) focusTitle()
    refresh().catch(() => {})
  }

  return (
    <div ref={page} data-unsaved={saving || undefined}>
      {/* Stays on top, so that the messages are seen wherever the list is scrolled to. */}
      <div ref={reserveRoom} className="sticky top-0 z-10 -mx-4 bg-white px-4">
        {outdated && (
          <p className="py-1 text-sm">
            <OutdatedNote refresh={refresh} />
          </p>
        )}
        <GoneNote
          names={gone.map(({ ticker }) => ticker)}
          onHide={() => {
            setGone([])
            focusTitle()
          }}
        />
      </div>

      {stocks.length === 0 ? (
        <p className="py-6">
          Tady uvidíte, jestli je akcie, kterou sledujete, drahá, nebo tak levná, že stojí za úvahu. Přidejte první titul:
          čtyři hranice, které oddělují jeho cenová pásma, a poslední cenu, kterou znáte. Aplikace ceny sama nestahuje.
        </p>
      ) : (
        <ul className="mt-2 divide-y divide-neutral-200">
          {stocks.map((stock) => (
            <StockRow
              key={stock.id}
              stock={stock}
              taken={(ticker) => taken(ticker, stock.id)}
              save={saveStock}
              onDeleted={focusTitle}
              onGone={() => onGone(stock)}
            />
          ))}
        </ul>
      )}

      <div className="mt-3">
        <AddNew
          what="titul"
          add={(stock: StockRequest) => saveStock(() => addStock(stock))}
          refresh={refresh}
          form={(props) => <StockForm {...props} taken={taken} />}
        />
      </div>
      <div className="mt-3">
        <Suggestions stocks={stocks} save={save} />
      </div>
    </div>
  )
}
