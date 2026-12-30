import type { StockRequest } from './api.ts'
import { checkStock, type StockFields } from './checkStock.ts'

type Problems = ReturnType<typeof checkStock>['problems']

/** One stock from the answer. `stock` can be used only when none of the `problems` is filled. */
export type Suggestion = {
  /** The values as they are written in the answer. */
  written: StockFields
  problems: Problems
  stock: StockRequest
}

const kinds: Record<keyof StockRequest, 'text' | 'number'> = {
  ticker: 'text',
  currency: 'text',
  expensiveAbove: 'number',
  reasonableFrom: 'number',
  attractiveFrom: 'number',
  veryAttractiveFrom: 'number',
  price: 'number',
  date: 'text',
  note: 'text',
}

/** Turns numbers into texts with the same digits. As numbers, 1e3 would become 1000, and digits that do not fit are lost. */
const quoteNumbers = (json: string) =>
  json.replace(/("(?:[^"\\]|\\.)*")|-?\d[\d.eE+-]*/g, (number, text?: string) => text ?? `"${number}"`)

/** A date field cannot hold anything else, so the form does not check it. */
const isDay = (text: string) =>
  /^\d{4}-\d\d-\d\d$/.test(text) && !Number.isNaN(Date.parse(text)) && new Date(text).toISOString().startsWith(text)

/** `item` comes from the answer, `quoted` is the same with numbers as texts. */
function readStock(item: unknown, quoted: unknown): Suggestion {
  const values = (item ?? {}) as Record<string, unknown>
  const texts = (quoted ?? {}) as Record<string, string>
  const written = {} as StockFields
  const typed = {} as StockFields
  const wrong: Problems = {}

  for (const [name, kind] of Object.entries(kinds) as [keyof StockRequest, 'text' | 'number'][]) {
    const value = values[name]
    typed[name] = ''
    written[name] = value == null ? '' : typeof value === 'object' ? JSON.stringify(value) : String(texts[name])
    if (value === undefined) wrong[name] = 'V odpovědi chybí.'
    else if (value === null && (name === 'price' || name === 'note')) continue
    else if (kind === 'text') {
      if (typeof value === 'string') typed[name] = value
      else wrong[name] = 'V odpovědi to musí být text v uvozovkách.'
    } else if (typeof value === 'number' && !/e/i.test(texts[name])) {
      // The form reads a comma. With a dot, it would ask whether 102.885 means thousands.
      typed[name] = texts[name].replace('.', ',')
    } else wrong[name] = 'V odpovědi to musí být obyčejné číslo bez uvozovek, například 1234.5.'
  }
  if (typed.date && !isDay(typed.date)) wrong.date = 'V odpovědi to musí být den ve tvaru 2026-12-30.'

  const { problems, stock } = checkStock(typed)
  return { written, problems: { ...problems, ...wrong }, stock }
}

/** Finds the stocks in the whole answer of an LLM, with all the text around them. */
export function readAnswer(answer: string): { suggestions: Suggestion[]; error?: undefined } | { suggestions: []; error: string } {
  // Not every `[`, because a source mark such as [1] has it too.
  const start = answer.search(/\[\s*\{/)
  if (start < 0) {
    return { suggestions: [], error: 'V textu nejsou žádná data o pásmech. Vložte celou odpověď i s blokem kódu na konci.' }
  }
  for (let end = answer.lastIndexOf(']'); end > start; end = answer.lastIndexOf(']', end - 1)) {
    const json = answer.slice(start, end + 1)
    try {
      const items: unknown[] = JSON.parse(json)
      const quoted: unknown[] = JSON.parse(quoteNumbers(json))
      return { suggestions: items.map((item, index) => readStock(item, quoted[index])) }
    } catch {
      // Ends with a source mark, or the data are not whole.
    }
  }
  return { suggestions: [], error: 'Data v odpovědi nejsou celá nebo mají chybu. Zkopírujte celou odpověď, nebo si o data řekněte znovu.' }
}
