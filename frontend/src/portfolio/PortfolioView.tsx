import { type ReactNode, type RefObject, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { formatCzk } from '../amount.ts'
import { AddNew } from '../editing/AddNew.tsx'
import { mayMoveFocus } from '../editing/focus.ts'
import { GoneNote } from '../editing/GoneNote.tsx'
import { OutdatedNote } from '../editing/OutdatedNote.tsx'
import { TotalBar } from '../editing/TotalBar.tsx'
import { useLeaveQuestion } from '../editing/unsaved.ts'
import type { Save } from '../editing/useSaved.ts'
import { daysSince, formatDay } from '../day.ts'
import { MessageError } from '../errorText.ts'
import { loadHistory, type SavedToday, saveToday } from '../history/api.ts'
import { SaveToday } from '../history/SaveToday.tsx'
import type { Draft } from './AmountForm.tsx'
import { addLine, type Line, linesOf, type LineRequest, loadPortfolio, type Portfolio } from './api.ts'
import { LineForm } from './LineForm.tsx'
import { LineRow } from './LineRow.tsx'
import { TypeHeader } from './TypeHeader.tsx'

/** Over holidays a rate is a few days old. Anything older means that the server cannot download it. */
const OLD_RATE_DAYS = 7

type Props = {
  portfolio: Portfolio
  saving: boolean
  /** How many saves have failed so far. */
  failures: RefObject<number>
  outdated: boolean
  save: Save<Portfolio>
  refresh: () => Promise<void>
}

/** Everything that a snapshot stores, for comparing. */
const totals = ({ total, types }: Portfolio) => JSON.stringify([total, types.map((part) => [part.type, part.total])])

export function PortfolioView({ portfolio, saving, failures, outdated, save, refresh }: Props) {
  /** What was typed over the amounts, by the id of the line. */
  const [drafts, setDrafts] = useState<Record<string, Draft | undefined>>({})
  /** Lines that turned out to be deleted elsewhere. */
  const [gone, setGone] = useState<Line[]>([])
  const total = useRef<HTMLParagraphElement>(null)
  const list = useRef<HTMLUListElement>(null)
  /** Called with what is on the screen when nothing is on its way any more. */
  const [onSettled, setOnSettled] = useState<{ call: (shown: Portfolio) => void }>()

  useLeaveQuestion()

  const lines = linesOf(portfolio)
  const unsaved = lines.filter(({ id }) => drafts[id] && !drafts[id].sending).length
  const withoutValue = lines.filter((line) => line.value === null)
  const missingRates = [...new Set(withoutValue.map((line) => line.currency))].join(' a ')

  const oldRates = portfolio.rates.filter(
    ({ currency, validAt }) => daysSince(validAt) > OLD_RATE_DAYS && lines.some((line) => line.currency === currency),
  )

  useEffect(() => {
    if (!saving) onSettled?.call(portfolio)
  }, [saving, onSettled, portfolio])

  const sendAmounts = () =>
    list.current!.querySelectorAll<HTMLFormElement>('form[data-amount-unsaved]').forEach((row) => row.requestSubmit())

  /** Runs `action` only when the server has the same totals as the screen. Otherwise shows the new ones. */
  async function ifUnchanged(shown: Portfolio, action = async () => {}) {
    let changed = false
    let before = ''
    await save(async () => {
      const latest = await loadPortfolio()
      changed = totals(latest) !== totals(shown)
      if (changed && shown.total !== null && shown.total !== latest.total) before = ` Předtím tu bylo ${formatCzk(shown.total)}.`
      if (!changed) await action()
      return latest
    })
    if (changed) {
      throw new MessageError(
        `Dnešní stav není uložený, protože se portfolio mezitím změnilo.${before} Zkontrolujte ho a stiskněte tlačítko znovu.`,
      )
    }
  }

  /**
   * Saves the typed amounts and then today's total, but only what the user has seen. A snapshot cannot be repaired
   * later, so after a failed change, or when something changed elsewhere, the user has to look and press again.
   */
  async function saveAll() {
    const failedBefore = failures.current
    const settled = () => new Promise<Portfolio>((resolve) => setOnSettled({ call: resolve }))
    const history = await loadHistory()
    // The answers to the amounts bring everything that has changed elsewhere. Later it could not be told apart.
    if (unsaved > 0) await ifUnchanged(await settled())
    sendAmounts()
    const shown = await settled()
    if (document.querySelector('form[data-unsaved]')) {
      throw new MessageError(
        'Dnešní stav není uložený, protože na stránce zůstalo něco neuloženého. Uložte to nebo zrušte a zkuste to znovu.',
      )
    }
    if (failures.current > failedBefore) {
      throw new MessageError(
        'Dnešní stav není uložený, protože se nepovedla změna před ním. Zkontrolujte portfolio a stiskněte tlačítko znovu.',
      )
    }
    let saved!: SavedToday
    await ifUnchanged(shown, async () => {
      saved = await saveToday(history)
    })
    return saved
  }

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
            sendAmounts()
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
        <GoneNote
          names={gone.map(({ name }) => `„${name}“`)}
          onHide={() => {
            setGone([])
            focusTotal()
          }}
        />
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

      {lines.length > 0 && (
        <div className="mt-8 border-t border-neutral-200 pt-4">
          <SaveToday save={saveAll} total={portfolio.total}>
            Zapíše součet portfolia do{' '}
            <Link to="/vyvoj" className="text-teal-800 underline">
              Vývoje
            </Link>
            .{unsaved > 0 && ` Nejdřív uloží i rozepsané částky (${unsaved}).`}
          </SaveToday>
        </div>
      )}
    </div>
  )
}
