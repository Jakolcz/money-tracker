import { formatAmount } from '../amount.ts'
import { Button } from '../Button.tsx'
import { formatDay } from '../day.ts'
import { ErrorNote } from '../editing/ErrorNote.tsx'
import type { Stock, StockRequest } from './api.ts'
import type { Suggestion } from './readAnswer.ts'

const labels: Record<keyof StockRequest, string> = {
  ticker: 'Ticker',
  currency: 'Měna',
  expensiveAbove: 'Drahá nad',
  reasonableFrom: 'Rozumná od',
  attractiveFrom: 'Atraktivní od',
  veryAttractiveFrom: 'Velmi atraktivní od',
  price: 'Poslední cena',
  date: 'Datum',
  note: 'Poznámka',
}
const columns = ['currency', 'expensiveAbove', 'reasonableFrom', 'attractiveFrom', 'veryAttractiveFrom', 'price', 'date'] as const

function show(stock: StockRequest, name: keyof StockRequest) {
  const value = stock[name]
  if (value == null) return name === 'price' ? 'bez ceny' : 'žádná'
  if (typeof value === 'number') return formatAmount(value)
  return name === 'date' ? formatDay(value) : value
}

/** The errors are above the button, and that can be off the screen. */
const scrollTo = (note: HTMLElement | null) => note?.scrollIntoView({ block: 'center' })

type Props = {
  suggestion: Suggestion
  /** Missing for a new stock. */
  saved?: Stock
  /** Why it was not saved. */
  failure?: string
  /** Whether to show the failure when it is off the screen. */
  scroll: boolean
  disabled: boolean
  onLeaveOut: () => void
}

/** What would be saved for one stock, next to what is saved now. Everything in it is foreign text, so it stays a text. */
export function SuggestionCard({ suggestion, saved, failure, scroll, disabled, onLeaveOut }: Props) {
  const { written, problems, stock } = suggestion
  /** What cannot be used is shown the way it is written. */
  const suggested = (name: keyof StockRequest) => (problems[name] ? written[name] || '—' : show(stock, name))
  const ticker = problems.ticker ? written.ticker || 'bez tickeru' : stock.ticker

  return (
    <li className="space-y-1 py-3 wrap-anywhere">
      <div className="flex items-center justify-between gap-2">
        <h3>
          <span className="font-semibold">{ticker}</span>
          {!saved && ' · nový titul'}
        </h3>
        <div className="shrink-0">
          <Button
            disabled={disabled}
            onClick={({ currentTarget }) => {
              const card = currentTarget.closest('li')!
              const next = card.nextElementSibling
              // The next card moves to the place of this one, so there is nothing to scroll to.
              const nearest = (next ?? card.previousElementSibling)?.querySelector('button')
              nearest?.focus({ preventScroll: !!next })
              onLeaveOut()
            }}
          >
            Vynechat<span className="sr-only"> titul {ticker}</span>
          </Button>
        </div>
      </div>
      {(Object.keys(labels) as (keyof StockRequest)[]).map(
        (name) =>
          problems[name] && (
            <ErrorNote key={name}>
              {labels[name]}: {problems[name]}
            </ErrorNote>
          ),
      )}
      {failure && (
        <div ref={scroll ? scrollTo : undefined}>
          <ErrorNote>{failure}</ErrorNote>
        </div>
      )}
      {/* Scrolls only with prices of many digits on a small phone. */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm wrap-normal tabular-nums">
          <thead>
            <tr className="text-right text-neutral-600">
              <td />
              {saved && <th className="pr-2 font-normal">Uloženo</th>}
              <th className="font-normal">Návrh</th>
            </tr>
          </thead>
          <tbody>
            {columns.map((name) => (
              <tr key={name} className="text-right">
                <th scope="row" className="py-0.5 pr-2 text-left font-normal">
                  {labels[name]}
                </th>
                {saved && <td className="pr-2">{show(saved, name)}</td>}
                <td className={problems[name] && 'wrap-anywhere'}>{suggested(name)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {saved && <p className="text-sm text-neutral-600">Uložená poznámka: {show(saved, 'note')}</p>}
      <p className="text-sm">Poznámka v návrhu: {suggested('note')}</p>
    </li>
  )
}
