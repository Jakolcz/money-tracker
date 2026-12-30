import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { readAnswer } from './readAnswer.ts'
import { writePrompt } from './writePrompt.ts'

const aaa = {
  ticker: 'AAA', currency: 'USD', expensiveAbove: 200, reasonableFrom: 180, attractiveFrom: 160, veryAttractiveFrom: 140,
  price: 170, date: '2026-12-30', note: 'Invented example',
}
const bbb = { ...aaa, ticker: 'BBB', price: null, note: null }
const json = JSON.stringify([aaa, bbb])

beforeEach(() => vi.useFakeTimers({ now: new Date('2027-01-15T12:00:00Z'), toFake: ['Date'] }))
afterEach(() => vi.useRealTimers())

const stocks = (answer: string) => readAnswer(answer).suggestions.map(({ stock }) => stock)
/** The problems of a stock written like this. */
function problems(text: string) {
  const { suggestions, error } = readAnswer(text)
  expect(error).toBeUndefined()
  return Object.entries(suggestions[0].problems).filter(([, problem]) => problem)
}
const written = (field: string, value?: string) =>
  `[{${Object.entries({ ...aaa, [field]: undefined }).filter(([, old]) => old !== undefined)
    .map(([name, old]) => `"${name}": ${JSON.stringify(old)}`).concat(value === undefined ? [] : `"${field}": ${value}`).join(', ')}}]`

test('the prompt holds the date and the tickers, and nothing else that changes', () => {
  const prompt = writePrompt('2027-01-15', ['CCC', 'DDD.X'])
  expect(prompt).toContain('Dnes je 2027-01-15. Navrhni cenová pásma pro nákup těchto akcií: CCC, DDD.X.\n')
  expect(prompt.replace('2027-01-15', '').replace('CCC, DDD.X', '')).toBe(writePrompt('', []))
})

test('the example in the prompt is an answer that can be read', () => {
  const { suggestions } = readAnswer(writePrompt('2027-01-15', ['CCC']))
  expect(suggestions.map(({ stock }) => stock)).toEqual([{ ...aaa, note: 'Proč zrovna tato pásma' }])
  expect(Object.values(suggestions[0].problems).filter(Boolean)).toEqual([])
})

test.each([
  ['bare JSON', json],
  ['a code block', `\`\`\`json\n${JSON.stringify([aaa, bbb], null, 2)}\n\`\`\``],
  ['text around it', `Tady jsou pásma:\n${json}\nHodně štěstí.`],
  ['source marks on both sides', `Tržby rostou [1][2].\n\n${json}\n\nZdroje: [1] example.com, [2] example.org`],
  ['a space after the bracket', json.replace('[{', '[\n  {')],
])('stocks are found in %s', (_, answer) => {
  expect(stocks(answer)).toEqual([aaa, bbb])
})

const block = (...items: object[]) => `\`\`\`json\n${JSON.stringify(items, null, 2)}\n\`\`\``

test.each([
  ['one block per stock', `### AAA\n${block(aaa)}\n\n### BBB\n${block(bbb)}\n`],
  ['a source mark between two blocks', `${block(aaa)}\nZdroj: [1]\n${block(bbb)}\n[2]`],
  ['two lists right behind each other', JSON.stringify([aaa]) + JSON.stringify([bbb])],
])('the stocks of every list are read, in their order: %s', (_, answer) => {
  expect(readAnswer(answer).error).toBeUndefined()
  expect(stocks(answer)).toEqual([aaa, bbb])
})

test.each([
  ['a good block followed by a cut-off one', `${block(aaa)}\n${block(bbb).slice(0, -40)}`],
  ['a cut-off block with a source mark behind', `${block(aaa)}\n${block(bbb).slice(0, -40)} [1]`],
  ['a broken block before a good one', `${block(bbb).replace('"currency"', 'currency')}\n${block(aaa)}`],
])('%s: the good stocks are read, and it says that others are missing', (_, answer) => {
  expect(stocks(answer)).toEqual([aaa])
  expect(readAnswer(answer).error).toContain('některé tituly chybí')
})

const bare = (stock: object) => `\`\`\`json\n${JSON.stringify(stock, null, 2)}\n\`\`\``
test.each<[string, string, object[]]>([
  ['a list and then an object without one', `${block(aaa)}\n${bare(bbb)}`, [aaa]],
  ['an object before a list', `${bare(bbb)}\n${block(aaa)}`, [aaa]],
  ['only objects without a list', `${bare(aaa)}\n${bare(bbb)}`, []],
  ['one ticker over another in the same object', block(aaa).replace('"ticker"', '"ticker": "BBB",\n"ticker"'), [aaa]],
])('%s: it says that stocks are missing', (_, answer, read) => {
  expect(stocks(answer)).toEqual(read)
  expect(readAnswer(answer).error).toContain('některé tituly chybí')
})

test('a stock that is missing next to one without a ticker is told, too', () => {
  const { ticker: _, ...nameless } = aaa
  expect(readAnswer(`${block(nameless)}\n${bare(bbb)}`).error).toContain('některé tituly chybí')
  expect(readAnswer(block(nameless, { ...aaa, ticker: null })).error).toBeUndefined()
})

test('a code block copied with non-breaking spaces is read', () => {
  expect(stocks(block(aaa, bbb).replaceAll('  ', '\u00a0\u00a0').replaceAll(': ', ':\u00a0'))).toEqual([aaa, bbb])
})

test('brackets, quotes and digits in a note do not matter', () => {
  const note = 'Podle [3] je "levná" [{1e3}] \\ 102.885 ]'
  const answer = `[1] ${JSON.stringify([{ ...aaa, note }])} [2]`
  expect(stocks(answer)).toEqual([{ ...aaa, note }])
  expect(readAnswer(answer).error).toBeUndefined()
})

test.each([
  ['cut off in the middle', json.slice(0, -60)],
  ['cut off, with a source mark behind', `${json.slice(0, -60)} [1]`],
  ['without the last bracket', json.slice(0, -1)],
  ['with typographic quotes', json.replaceAll('"', '“')],
])('an answer %s says that the data are not whole', (_, answer) => {
  expect(readAnswer(answer)).toEqual({ suggestions: [], error: expect.stringContaining('některé tituly chybí') })
})

test.each(['Nevím [1].', 'nic', '[]', 'Ticker: AAA'])('%j has no data', (answer) => {
  expect(readAnswer(answer)).toEqual({ suggestions: [], error: expect.stringContaining('nejsou žádná data') })
})

test.each([
  ['price', '102.885', 'nejvýš dvě desetinná místa'],
  ['price', '1.000', 'nejvýš dvě desetinná místa'],
  ['price', '170.000000000000001', 'nejvýš dvě desetinná místa'],
  ['price', '1e3', 'obyčejné číslo'],
  ['price', '17E1', 'obyčejné číslo'],
  ['price', '"170"', 'obyčejné číslo'],
  ['price', '{"number": 170}', 'obyčejné číslo'],
  ['price', '0', 'větší než 0'],
  ['price', '-170', 'bez minusu'],
  ['price', '1000000000000', 'příliš velká'],
  ['price', undefined, 'chybí'],
  ['expensiveAbove', 'null', 'obyčejné číslo'],
  ['reasonableFrom', '200', 'nižší než hranice nad ní (200,00)'],
  ['veryAttractiveFrom', '165', 'nižší než hranice nad ní (160,00)'],
  ['veryAttractiveFrom', undefined, 'chybí'],
  ['ticker', '"NASDAQ:AAA"', 'Napište ticker'],
  ['ticker', '7000', 'text v uvozovkách'],
  ['ticker', undefined, 'chybí'],
  ['currency', '"Kč"', 'tři písmena'],
  ['currency', '"GBp"', 'pence nebo centy'],
  ['currency', '"ZAc"', 'pence nebo centy'],
  ['date', '"2027-01-16"', 'v budoucnosti'],
  ['date', '"2026-02-30"', 've tvaru 2026-12-30'],
  ['date', '"30. 12. 2026"', 've tvaru 2026-12-30'],
  ['date', '"2026-12-30T10:00:00Z"', 've tvaru 2026-12-30'],
  ['date', 'null', 'text v uvozovkách'],
  ['date', '""', 'Vyplňte datum'],
  ['note', JSON.stringify('a'.repeat(501)), 'teď jich má 501'],
  ['note', undefined, 'chybí'],
])('%s written as %s is a problem', (field, value, message) => {
  expect(problems(written(field, value))).toEqual([[field, expect.stringContaining(message)]])
})

test.each([['102.88', 102.88], ['102.8', 102.8], ['0.5', 0.5], ['170.0', 170], ['999999999999.99', 999999999999.99]])(
  'the number %s is read as it is', (text, price) => {
    expect(problems(written('price', text).replace('"USD"', '"usd"'))).toEqual([])
    expect(stocks(written('price', text))[0].price).toBe(price)
  },
)

test.each(['usd', 'Usd', 'USD'])('the currency %s is USD', (currency) => {
  expect(problems(written('currency', `"${currency}"`))).toEqual([])
  expect(stocks(written('currency', `"${currency}"`))[0].currency).toBe('USD')
})

test('a value that cannot be used is kept as it is written', () => {
  const read = (field: string, value: string) => readAnswer(written(field, value)).suggestions[0].written[field as 'price']
  expect([read('price', '102.885'), read('price', '1e3'), read('ticker', '"<b>A</b>"')]).toEqual(['102.885', '1e3', '<b>A</b>'])
})

test('what is not a stock at all has problems too, and does not break the others', () => {
  const { suggestions } = readAnswer(`[${JSON.stringify(aaa)}, null, 5, "AAA", []]`)
  expect(suggestions.map(({ problems }) => Object.values(problems).filter(Boolean).length)).toEqual([0, 9, 9, 9, 9])
})
