import { useRef, useState } from 'react'
import { formatAmount } from '../amount.ts'
import { Button } from '../Button.tsx'
import { formatDay } from '../day.ts'
import { useLineEditor } from '../editing/useLineEditor.ts'
import type { Save } from '../editing/useSaved.ts'
import { MessageError } from '../errorText.ts'
import { type Assessment, deleteStock, type Stock, type StockRanges, type StockRequest, updateStock } from './api.ts'
import { rangeNames, rangesOf } from './names.ts'
import { StockForm } from './StockForm.tsx'

/** The cheaper, the stronger. The name of the range says the same. */
const looks: Record<Assessment, string> = {
  EXPENSIVE: 'bg-neutral-100',
  REASONABLE: 'bg-neutral-100',
  ATTRACTIVE: 'bg-teal-100',
  VERY_ATTRACTIVE: 'bg-teal-200',
  INVESTIGATE: 'bg-teal-800 text-white',
}

type Props = {
  stock: Stock
  /** Whether another stock has the ticker. */
  taken: (ticker: string) => boolean
  save: Save<StockRanges>
  onDeleted: () => void
  /** The stock was deleted elsewhere. */
  onGone: () => void
}

export function StockRow({ stock, taken, save, onDeleted, onGone }: Props) {
  const { id, ticker, currency, price, assessment, date, note } = stock
  const [open, setOpen] = useState(false)
  /** The currency that the numbers in the form are typed in. */
  const typedIn = useRef(currency)
  const { editing, refocus, edit, form } = useLineEditor<Stock, StockRequest>({
    line: stock,
    update: (change) =>
      save(async ({ stocks }) => {
        const latest = stocks.find((other) => other.id === id) ?? stock
        const priced = 'currency' in change || Object.values(change).some((value) => typeof value === 'number')
        // In another currency the numbers would mean something else.
        if (priced && latest.currency !== typedIn.current) {
          typedIn.current = latest.currency
          throw new MessageError('Neuloženo. Titul má mezitím jinou měnu. Zkontrolujte čísla a uložte ho znovu.')
        }
        return updateStock(latest, change)
      }),
    remove: () => save(() => deleteStock(id)),
    onDeleted,
    onGone,
  })

  if (editing) {
    return (
      <li id={id}>
        <StockForm {...form} taken={taken} />
      </li>
    )
  }

  return (
    <li id={id} className="py-2">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-x-2">
            <span className="font-semibold">{ticker}</span>
            {assessment && <span className={`rounded px-2 py-0.5 ${looks[assessment]}`}>{rangeNames[assessment]}</span>}
          </div>
          <div className="flex flex-wrap items-center gap-x-2">
            <span className="tabular-nums">
              {price === null ? 'bez ceny' : `${formatAmount(price)} ${currency}`}{' '}
              <span className="text-sm text-neutral-600">k {formatDay(date)}</span>
            </span>
            <button
              type="button"
              aria-expanded={open}
              className="ml-auto min-h-11 text-sm text-teal-800 underline"
              onClick={() => setOpen(!open)}
            >
              Pásma<span className="sr-only"> titulu {ticker}</span> <span aria-hidden="true">{open ? '▴' : '▾'}</span>
            </button>
          </div>
        </div>
        <Button
          aria-label={`Upravit titul ${ticker}`}
          autoFocus={refocus}
          onClick={() => {
            typedIn.current = currency
            edit()
          }}
        >
          <span aria-hidden="true">✎</span>
        </Button>
      </div>
      {open && (
        <div className="mt-1 mb-2 border-l-4 border-neutral-200 pl-3">
          <dl>
            {rangesOf(stock).map(([range, prices]) => (
              <div
                key={range}
                className={`flex flex-wrap gap-x-2 py-1 ${range === assessment ? 'font-semibold' : ''}`}
              >
                <dt>
                  {rangeNames[range]}
                  {range === assessment && ' · poslední cena'}
                </dt>
                <dd className="ml-auto tabular-nums">{prices}</dd>
              </div>
            ))}
          </dl>
          {note && <p className="py-1 text-sm wrap-anywhere text-neutral-600">{note}</p>}
        </div>
      )}
    </li>
  )
}
