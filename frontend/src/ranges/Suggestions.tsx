import { type ComponentProps, useEffect, useId, useRef, useState } from 'react'
import { apiFetch } from '../api/client.ts'
import { Button } from '../Button.tsx'
import { today } from '../day.ts'
import { ErrorNote } from '../editing/ErrorNote.tsx'
import { mayMoveFocus } from '../editing/focus.ts'
import { TextField } from '../editing/TextField.tsx'
import { isRefused, type Save } from '../editing/useSaved.ts'
import { MessageError, saveErrorText } from '../errorText.ts'
import { addStock, type Stock, type StockRanges, type StockRequest, updateStock } from './api.ts'
import { TICKER } from './checkStock.ts'
import { readAnswer } from './readAnswer.ts'
import { SuggestionCard } from './SuggestionCard.tsx'
import { writePrompt } from './writePrompt.ts'

type Props = { stocks: Stock[]; save: Save<StockRanges> }

/** Ranges from an LLM by copy and paste: the app writes the prompt, and reads the answer that the owner brings back. */
export function Suggestions(props: Props) {
  const [open, setOpen] = useState(false)
  const [closed, setClosed] = useState(false)

  if (open) {
    return (
      <Panel
        {...props}
        onClose={() => {
          setOpen(false)
          setClosed(true)
        }}
      />
    )
  }
  return (
    <Button autoFocus={closed} onClick={() => setOpen(true)}>
      Navrhnout pomocí AI
    </Button>
  )
}

function TextArea({ label, ...input }: ComponentProps<'textarea'> & { label: string }) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <textarea
        {...input}
        id={id}
        rows={6}
        autoComplete="off"
        spellCheck={false}
        className="mt-1 block w-full rounded border border-neutral-500 px-3 py-2"
      />
    </div>
  )
}

/** Whether the saved stock has all these values. */
const holds = (saved: Stock | undefined, values: StockRequest) =>
  !!saved && Object.entries(values).every(([field, value]) => saved[field as keyof Stock] === value)

function Panel({ stocks, save, onClose }: Props & { onClose: () => void }) {
  const title = useRef<HTMLHeadingElement>(null)
  const titleId = useId()

  const [typed, setTyped] = useState<string>()
  const tickerText = typed ?? stocks.map(({ ticker }) => ticker).join(', ')
  const [tickerProblem, setTickerProblem] = useState<string>()
  /** False when the browser has refused the clipboard. */
  const [copied, setCopied] = useState<boolean>()
  const tickers = [...new Set(tickerText.toUpperCase().split(/[\s,;]+/).filter(Boolean))]
  const prompt = writePrompt(today(), tickers)

  const [answer, setAnswer] = useState('')
  /** The saved stocks that the preview has been compared with. */
  const [seen, setSeen] = useState(stocks)
  /** Positions in the answer of what has been saved or left out. */
  const [done, setDone] = useState<number[]>([])
  const [saved, setSaved] = useState<string[]>([])
  const [failures, setFailures] = useState<{ [position: number]: string }>({})
  const [saving, setSaving] = useState(false)

  const { suggestions, error } = answer.trim() ? readAnswer(answer) : { suggestions: [] }
  const left = suggestions
    .map((suggestion, position) => ({ ...suggestion, position }))
    .filter(({ position }) => !done.includes(position))
    .map((suggestion, _, all) => {
      const twice = all.filter(({ stock }) => stock.ticker === suggestion.stock.ticker).length > 1
      const ticker = suggestion.problems.ticker ?? (twice ? 'V odpovědi je víckrát. Nechte jen jeden návrh, ostatní vynechte.' : undefined)
      return { ...suggestion, problems: { ...suggestion.problems, ticker } }
    })
  const ready = left.filter(({ problems }) => !Object.values(problems).some(Boolean))
  // With an error, stocks are missing, so the text stays and says so.
  if (suggestions.length > 0 && left.length === 0 && !error) setAnswer('')

  // The focused button goes away with a stock that is saved or left out, or with the last one that can be saved.
  useEffect(() => {
    if (done.length > 0 && mayMoveFocus()) title.current?.focus({ preventScroll: true })
  }, [done])

  async function copy() {
    const wrong = tickers.find((ticker) => !TICKER.test(ticker))
    const problem = wrong ? `Tohle není ticker: ${wrong}` : tickers.length === 0 ? 'Napište aspoň jeden ticker.' : undefined
    setTickerProblem(problem)
    if (problem) return
    try {
      await navigator.clipboard.writeText(prompt)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  /** Loads the list right before, because the server would overwrite whatever another device has saved. */
  async function saveStock(stock: StockRequest) {
    const isIt = ({ ticker }: Stock) => ticker === stock.ticker
    const shown = seen.find(isIt)
    let changed = false
    await save(async () => {
      const list = await apiFetch<StockRanges>('/api/stock-ranges')
      const latest = list.stocks.find(isIt)
      // Saved by a call whose answer got lost.
      if (holds(latest, stock)) return list
      changed = shown ? !holds(latest, shown) : !!latest
      if (!changed) return latest ? updateStock(latest, stock) : addStock(stock)
      setSeen((others) => [...others.filter((other) => !isIt(other)), ...(latest ? [latest] : [])])
      return list
    })
    if (changed) {
      throw new MessageError('Neuloženo. Uložené hodnoty titulu se mezitím změnily. Zkontrolujte je a uložte titul znovu.')
    }
  }

  async function saveAll() {
    if (saving) return
    setSaving(true)
    setFailures({})
    // All at once, so that after a timeout the queue does not wait for the same silence with each of them.
    await Promise.all(
      ready.map(async ({ stock, position }) => {
        try {
          await saveStock(stock)
          setSaved((others) => [...others, stock.ticker])
          setDone((others) => [...others, position])
        } catch (failure) {
          const known = failure instanceof MessageError || isRefused(failure)
          const text = known
            ? saveErrorText(failure)
            : 'Server neodpovídá a není jisté, jestli se titul uložil. Zkuste to znovu, dvakrát se neuloží.'
          setFailures((others) => ({ ...others, [position]: text }))
        }
      }),
    )
    setSaving(false)
  }

  return (
    <section
      aria-labelledby={titleId}
      aria-busy={saving}
      data-unsaved={answer !== '' || undefined}
      className="my-3 space-y-4 rounded border border-neutral-400 p-3 aria-busy:opacity-60"
    >
      <h2 ref={title} id={titleId} tabIndex={-1} className="font-semibold">
        Návrh pásem pomocí AI
      </h2>
      <TextField
        label="Tickery, ke kterým chcete pásma"
        autoFocus
        autoCapitalize="characters"
        spellCheck={false}
        value={tickerText}
        onChange={(text) => {
          setTyped(text)
          setCopied(undefined)
        }}
        error={tickerProblem}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => void copy()}>Zkopírovat zadání</Button>
        <span role="status">{copied && 'Zkopírováno. Vložte ho do AI, kterou používáte.'}</span>
      </div>
      {copied === false && (
        <TextArea
          label="Prohlížeč kopírování nepovolil. Zkopírujte zadání odtud:"
          readOnly
          autoFocus
          onFocus={(event) => event.target.select()}
          value={prompt}
        />
      )}

      <TextArea
        label="Celá odpověď AI"
        readOnly={saving}
        value={answer}
        onChange={(event) => {
          setAnswer(event.target.value)
          setSeen(stocks)
          setDone([])
          setSaved([])
          setFailures({})
        }}
      />
      {error && <ErrorNote>{error}</ErrorNote>}
      <p role="status">{saved.length > 0 && `Uloženo: ${saved.join(', ')}.`}</p>
      {left.length > 0 && (
        <>
          <p>Odhad jazykového modelu, ne investiční doporučení. Ceny si ověřte.</p>
          <ul className="divide-y divide-neutral-200 border-y border-neutral-200">
            {left.map(({ position, ...suggestion }) => (
              <SuggestionCard
                key={position}
                suggestion={suggestion}
                saved={stocks.find(({ ticker }) => ticker === suggestion.stock.ticker)}
                failure={failures[position]}
                scroll={position === Number(Object.keys(failures)[0])}
                disabled={saving}
                onLeaveOut={() => setDone([...done, position])}
              />
            ))}
          </ul>
        </>
      )}
      <div className="flex flex-wrap gap-2">
        {ready.length > 0 && (
          <Button look="primary" onClick={() => void saveAll()}>
            {saving ? 'Ukládám…' : 'Uložit'}
          </Button>
        )}
        <Button
          disabled={saving}
          onClick={() => {
            if (!answer || window.confirm('Opravdu zahodit vloženou odpověď?')) onClose()
          }}
        >
          Zavřít
        </Button>
      </div>
    </section>
  )
}
