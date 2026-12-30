// @vitest-environment happy-dom
import { act } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { hasUnsaved } from '../editing/unsaved.ts'
import {
  alerts, click, comeBack, confirm, control, endScreen, fetchMock, holdAnswers, loseAnswers, open, settle, startScreen,
  submit, text, type, waiting, writes,
} from '../testScreen.tsx'
import type { StockRequest } from './api.ts'
import { stubApi, type StoredStock } from './stubApi.ts'
import { writePrompt } from './writePrompt.ts'

vi.mock('@clerk/react', () => ({
  getToken: async () => 'test-token',
  ClerkLoading: () => null,
  ClerkFailed: () => null,
  Show: ({ when, children }: { when: string; children: React.ReactNode }) => (when === 'signed-in' ? children : null),
  UserButton: () => null,
  SignIn: () => null,
  Waitlist: () => null,
}))

const limits = { expensiveAbove: 200, reasonableFrom: 180, attractiveFrom: 160, veryAttractiveFrom: 140 }
/** What is saved. */
const aaa: StoredStock = { id: 'a', ticker: 'AAA', currency: 'USD', ...limits, price: 170, date: '2026-12-30', note: 'Stará poznámka' }
const bbb: StoredStock = { id: 'b', ticker: 'BBB', currency: 'EUR', ...limits, price: null, date: '2027-01-10', note: null }
/** What the LLM suggests. */
const newAaa: StockRequest = {
  ticker: 'AAA', currency: 'USD', expensiveAbove: 300, reasonableFrom: 280, attractiveFrom: 260, veryAttractiveFrom: 240,
  price: 250, date: '2027-01-14', note: 'Nová poznámka',
}
const newBbb: StockRequest = { ...newAaa, ticker: 'BBB', currency: 'EUR' }
const ccc: StockRequest = { ...newAaa, ticker: 'CCC', price: null, note: null }

const ANSWER = 'Celá odpověď AI'
let api: ReturnType<typeof stubApi>
const stored = (ticker: string) => api.store.stocks.filter((stock) => stock.ticker === ticker)
const plain = (element: Element) => element.textContent.replace(/\s/g, ' ')
const panel = () => document.querySelector('section')!
const cards = () => Array.from(panel().querySelectorAll('li'), plain)
const has = (name: string) => Array.from(document.querySelectorAll('button'), plain).some((label) => label.startsWith(name))
const methods = () => fetchMock.mock.calls.map(([, init]) => init?.method).filter(Boolean)
const offline = () => Promise.reject(new TypeError('Failed to fetch'))

async function paste(answer: string | object[]) {
  if (!document.querySelector('section')) await click('Navrhnout pomocí AI')
  await type(ANSWER, typeof answer === 'string' ? answer : JSON.stringify(answer))
}
async function save() {
  await click('Uložit')
  await settle()
}

const writeText = vi.fn<(text: string) => Promise<void>>()

beforeEach(() => {
  api = stubApi({ stocks: structuredClone([aaa, bbb]) })
  startScreen(api)
  vi.spyOn(navigator, 'clipboard', 'get').mockReturnValue({ writeText } as unknown as Clipboard)
  writeText.mockReset().mockResolvedValue()
})

afterEach(async () => {
  await endScreen()
  vi.restoreAllMocks()
})

test('the prompt is copied with the saved tickers and nothing else about the owner', async () => {
  await open('/pasma')
  await click('Navrhnout pomocí AI')
  expect(control('Tickery').value).toBe('AAA, BBB')
  expect(document.activeElement).toBe(control('Tickery'))
  await click('Zkopírovat zadání')
  expect(writeText.mock.calls).toEqual([[writePrompt('2027-01-15', ['AAA', 'BBB'])]])
  expect(text()).toContain('Zkopírováno.')

  await type('Tickery', ' ccc,ddd.x  CCC;eee ')
  expect(text()).not.toContain('Zkopírováno.')
  await click('Zkopírovat zadání')
  expect(writeText).toHaveBeenLastCalledWith(writePrompt('2027-01-15', ['CCC', 'DDD.X', 'EEE']))
  expect(hasUnsaved()).toBe(false)
})

test.each([
  ['refuses the clipboard', () => writeText.mockRejectedValue(new DOMException('denied', 'NotAllowedError'))],
  ['has no clipboard', () => vi.spyOn(navigator, 'clipboard', 'get').mockReturnValue(undefined as unknown as Clipboard)],
])('when the browser %s, the prompt is there to copy by hand', async (_, refuse) => {
  refuse()
  await open('/pasma')
  await click('Navrhnout pomocí AI')
  await click('Zkopírovat zadání')
  const field = control<HTMLTextAreaElement>('Prohlížeč kopírování nepovolil')
  expect(field.value).toBe(writePrompt('2027-01-15', ['AAA', 'BBB']))
  expect(document.activeElement).toBe(field)
  expect([field.selectionStart, field.selectionEnd]).toEqual([0, field.value.length])
  expect(text()).not.toContain('Zkopírováno.')
})

test.each([['', 'aspoň jeden ticker'], ['AAA, 1 200 Kč', 'Tohle není ticker: KČ']])('for the tickers %j nothing is copied', async (typed, message) => {
  await open('/pasma')
  await click('Navrhnout pomocí AI')
  await type('Tickery', typed)
  await click('Zkopírovat zadání')
  expect(alerts()).toEqual([expect.stringContaining(message)])
  expect(writeText).not.toHaveBeenCalled()
})

const pretty = JSON.stringify([newAaa, ccc], null, 2)
test.each([
  ['prose with source marks', `Společnost AAA zveřejnila výsledky [1][2]. U CCC jsem cenu nenašel [3].\n\n${pretty}\n\nZdroje:\n[1] https://example.com/a\n[2] https://example.org/b\n[3] https://example.net`],
  ['a fenced block', `## Shrnutí\n\n| Titul | Cena |\n| --- | --- |\n| AAA | 250 |\n\n\`\`\`json\n${pretty}\n\`\`\`\n\nChcete přidat další tituly?`],
  ['bare JSON', JSON.stringify([newAaa, ccc])],
  ['two decimals everywhere', pretty.replace(/: (\d+)(,?)$/gm, ': $1.00$2')],
])('an answer as %s gets into the list without the prompt being made first', async (_, answer) => {
  await open('/pasma')
  await paste(answer)
  expect(alerts()).toEqual([])
  expect(cards()).toHaveLength(2)
  await save()
  expect(stored('AAA')).toEqual([{ ...newAaa, id: 'a' }])
  expect(stored('CCC')).toEqual([{ ...ccc, id: 'new-1' }])
})

test('the preview shows what is saved next to what is suggested, and saves nothing by itself', async () => {
  await open('/pasma')
  await paste([newAaa, ccc])
  expect(text()).toContain('Odhad jazykového modelu, ne investiční doporučení. Ceny si ověřte.')
  const [first, second] = cards()
  expect(first).toMatch(/^AAAVynechat titul AAA.*UloženoNávrh/)
  for (const row of [
    'MěnaUSDUSD', 'Drahá nad200,00300,00', 'Rozumná od180,00280,00', 'Atraktivní od160,00260,00',
    'Velmi atraktivní od140,00240,00', 'Poslední cena170,00250,00', 'Datum30. 12. 202614. 1. 2027',
    'Uložená poznámka: Stará poznámka', 'Poznámka v návrhu: Nová poznámka',
  ]) expect(first).toContain(row)
  expect(second).toMatch(/^CCC · nový titul/)
  expect(second).toContain('Poslední cenabez ceny')
  expect(second).not.toContain('Uložen')
  expect(methods()).toEqual([])
})

test('saved stocks leave the preview, and the field is ready for another answer', async () => {
  await open('/pasma')
  await paste([newAaa, ccc])
  control('Uložit').focus()
  await save()
  expect(methods()).toEqual(['PUT', 'POST'])
  expect(writes()).toEqual([newAaa, ccc])
  expect(cards()).toEqual([])
  expect(control(ANSWER).value).toBe('')
  expect(text()).toContain('Uloženo: AAA, CCC.')
  expect(text()).not.toContain('Odhad jazykového modelu')
  expect(document.activeElement).toBe(panel().querySelector('h2'))
  expect(hasUnsaved()).toBe(false)

  await paste([newBbb])
  expect(text()).not.toContain('Uloženo: ')
  await save()
  expect(stored('BBB')).toEqual([{ ...newBbb, id: 'b' }])
})

test('a problem is shown at its stock, and the others can be saved', async () => {
  await open('/pasma')
  await paste(JSON.stringify([{ ...newAaa, price: 102.885 }, ccc]))
  expect(alerts()).toEqual([expect.stringContaining('Poslední cena: Částka může mít nejvýš dvě desetinná místa')])
  expect(cards()[0]).toContain('nejvýš dvě desetinná místa')
  expect(cards()[0]).toContain('Poslední cena170,00102.885')

  control('Uložit').focus()
  await save()
  expect(writes()).toEqual([ccc])
  expect(cards()).toEqual([expect.stringMatching(/^AAA/)])
  expect(has('Uložit')).toBe(false)
  expect(document.activeElement).toBe(panel().querySelector('h2'))
  expect(hasUnsaved()).toBe(true)
})

test('a ticker that is there twice is saved only after one of the two is left out', async () => {
  await open('/pasma')
  await paste([ccc, { ...ccc, ticker: 'ccc', currency: 'EUR' }, newAaa])
  expect(alerts()).toEqual(Array(2).fill(expect.stringContaining('Ticker: V odpovědi je víckrát')))
  await act(async () => panel().querySelector('li button')!.dispatchEvent(new MouseEvent('click', { bubbles: true })))
  expect(alerts()).toEqual([])
  await save()
  expect(writes()).toEqual([{ ...ccc, currency: 'EUR' }, newAaa])
})

test('a ticker in two lists is there twice, too', async () => {
  await open('/pasma')
  await paste(`${JSON.stringify([ccc])} [1] ${JSON.stringify([{ ...ccc, currency: 'EUR' }, newAaa])}`)
  expect(alerts()).toEqual(Array(2).fill(expect.stringContaining('Ticker: V odpovědi je víckrát')))
  await save()
  expect(writes()).toEqual([newAaa])
})

test('when one of the lists is cut off, the rest is saved and the message stays with the text', async () => {
  await open('/pasma')
  const answer = `${JSON.stringify([ccc])}\n${JSON.stringify([newAaa])}\n${JSON.stringify([newBbb]).slice(0, -20)}`
  await paste(answer)
  expect(alerts()).toEqual([expect.stringContaining('některé tituly chybí')])
  expect(cards()).toHaveLength(2)
  control('Uložit').focus()
  await save()
  expect(writes()).toEqual([ccc, newAaa])
  expect(cards()).toEqual([])
  expect(text()).toContain('Uloženo: CCC, AAA.')
  expect(alerts()).toEqual([expect.stringContaining('některé tituly chybí')])
  expect(control(ANSWER).value).toBe(answer)
  expect(hasUnsaved()).toBe(true)
  expect(document.activeElement).toBe(panel().querySelector('h2'))
})

test('a list and then a stock without one: the first is saved, and the text stays with the message', async () => {
  await open('/pasma')
  await paste(`${JSON.stringify([ccc])}\n${JSON.stringify(newAaa)}`)
  await save()
  expect(writes()).toEqual([ccc])
  expect(alerts()).toEqual([expect.stringContaining('některé tituly chybí')])
  expect(control(ANSWER).value).toContain('AAA')
})

test('after a stock is left out, the focus goes to the nearest one, and to the heading after the last one', async () => {
  await open('/pasma')
  await paste([newAaa, newBbb, ccc])
  const focus = vi.spyOn(HTMLElement.prototype, 'focus')
  for (const [ticker, next] of [['BBB', 'CCC'], ['CCC', 'AAA']]) {
    control(`Vynechat titul ${ticker}`).focus()
    await click(`Vynechat titul ${ticker}`)
    expect(document.activeElement).toBe(control(`Vynechat titul ${next}`))
  }
  // The next one takes the place of the one left out, but the one before it can be off the screen.
  expect(focus.mock.calls.filter(([options]) => options)).toEqual([[{ preventScroll: true }], [{ preventScroll: false }]])
  await click('Vynechat titul AAA')
  expect(document.activeElement).toBe(panel().querySelector('h2'))
})

test('a stock that is left out is not saved', async () => {
  await open('/pasma')
  await paste([newAaa, ccc])
  await click('Vynechat titul AAA')
  await save()
  expect(writes()).toEqual([ccc])
  expect(stored('AAA')).toEqual([aaa])
})

test('with the backend stopped in the middle, a second press saves the rest and nothing twice', async () => {
  await open('/pasma')
  await paste([ccc, newAaa, newBbb])
  const scrolled = vi.spyOn(HTMLElement.prototype, 'scrollIntoView')
  let running = true
  fetchMock.mockImplementation(async (url, init) => {
    if (!running) return offline()
    if (init?.method) running = false
    return api.fetch(url, init)
  })
  await save()
  expect(text()).toContain('Uloženo: CCC.')
  expect(cards()).toEqual([expect.stringMatching(/^AAA/), expect.stringMatching(/^BBB/)])
  expect(alerts()).toEqual(Array(2).fill(expect.stringContaining('Server neodpovídá')))
  expect(cards()[0]).toContain('Server neodpovídá')
  const scrolledTo = () => scrolled.mock.contexts.map((note) => (note as Element).textContent)
  expect(scrolledTo()).toEqual([alerts()[0]])
  expect(stored('AAA')).toEqual([aaa])

  // Still stopped: the error is shown as a new one.
  await save()
  expect(scrolledTo()).toEqual([alerts()[0], alerts()[0]])

  fetchMock.mockImplementation(api.fetch)
  await save()
  expect(text()).toContain('Uloženo: CCC, AAA, BBB.')
  expect(api.store.stocks).toEqual([{ ...newAaa, id: 'a' }, { ...newBbb, id: 'b' }, { ...ccc, id: 'new-1' }])
  expect(writes()).toEqual([ccc, newAaa, newBbb])
})

test('what was saved but whose answer got lost is not saved again', async () => {
  await open('/pasma')
  await paste([ccc, newAaa])
  loseAnswers(offline)
  await save()
  expect(alerts()).toEqual(Array(2).fill(expect.stringContaining('není jisté, jestli se titul uložil')))
  expect(cards()).toHaveLength(2)

  fetchMock.mockImplementation(api.fetch)
  const before = methods().length
  await save()
  expect(methods()).toHaveLength(before)
  expect(cards()).toEqual([])
  expect(alerts()).toEqual([])
  expect(stored('CCC')).toHaveLength(1)
})

test.each<[string, StockRequest, () => void, string]>([
  ['changed', newAaa, () => Object.assign(stored('AAA')[0], { note: 'Z telefonu' }), 'Uložená poznámka: Z telefonu'],
  ['deleted', newAaa, () => void api.store.stocks.shift(), 'nový titul'],
  ['added', ccc, () => void api.store.stocks.push({ ...aaa, id: 'c', ticker: 'CCC' }), 'Uložená poznámka: Stará poznámka'],
])('a stock %s on another device after the preview was shown is not overwritten silently', async (_, suggested, change, shown) => {
  await open('/pasma')
  await paste([suggested])
  change()
  const before = structuredClone(api.store.stocks)
  await save()
  expect(alerts()).toEqual([expect.stringContaining('Uložené hodnoty titulu se mezitím změnily')])
  expect(cards()[0]).toContain(shown)
  expect(api.store.stocks).toEqual(before)

  // Shown once is enough.
  await save()
  expect(cards()).toEqual([])
  expect(stored(suggested.ticker)).toEqual([expect.objectContaining(suggested)])
})

test('a change from another device is not overwritten silently even when another save has already shown it', async () => {
  await open('/pasma')
  await paste([newAaa])
  stored('AAA')[0].note = 'Z telefonu'
  await click('Upravit titul BBB')
  await type('Poznámka', 'moje')
  await submit('Poznámka')
  expect(cards()[0]).toContain('Uložená poznámka: Z telefonu')
  await save()
  expect(alerts()).toEqual([expect.stringContaining('Uložené hodnoty titulu se mezitím změnily')])
  expect(stored('AAA')[0].note).toBe('Z telefonu')
})

test('what the list showed when the answer was pasted counts, not what it showed when the panel was opened', async () => {
  await open('/pasma')
  await click('Navrhnout pomocí AI')
  stored('AAA')[0].note = 'Z telefonu'
  await comeBack()
  await paste([newAaa])
  expect(cards()[0]).toContain('Uložená poznámka: Z telefonu')
  await save()
  expect(alerts()).toEqual([])
  expect(stored('AAA')).toEqual([{ ...newAaa, id: 'a' }])
})

test('an answer that arrives late does not take the focus from another form', async () => {
  await open('/pasma')
  await paste([newAaa, { ...ccc, price: 0 }])
  const letGo = holdAnswers()
  await click('Uložit')
  await click('Přidat titul')
  const field = document.activeElement
  expect(field?.getAttribute('name')).toBe('ticker')
  while (waiting.length) await letGo()
  expect(cards()).toEqual([expect.stringMatching(/^CCC/)])
  expect(document.activeElement).toBe(field)
})

test('a refusal of the server stays at its stock', async () => {
  await open('/pasma')
  await paste([newAaa, ccc])
  fetchMock.mockImplementation(async (url, init) =>
    init?.method === 'PUT' ? new Response(null, { status: 400 }) : api.fetch(url, init),
  )
  await save()
  expect(cards()).toEqual([expect.stringContaining('Neuloženo. Server údaje odmítl')])
  expect(stored('CCC')).toHaveLength(1)

  // It says nothing about a corrected answer.
  await paste([{ ...newAaa, note: 'Opravená' }])
  expect(alerts()).toEqual([])
})

test('a second press while saving does nothing', async () => {
  await open('/pasma')
  await paste([ccc])
  const letGo = holdAnswers()
  await click('Uložit')
  await click('Ukládám')
  expect(control<HTMLButtonElement>('Vynechat titul CCC').disabled).toBe(true)
  expect(control<HTMLButtonElement>('Zavřít').disabled).toBe(true)
  expect(control(ANSWER).readOnly).toBe(true)
  while (waiting.length) await letGo()
  // The list for the screen, the list right before saving, and the save.
  expect(fetchMock.mock.calls.map(([, init]) => init?.method)).toEqual([undefined, undefined, 'POST'])
  expect(cards()).toEqual([])
})

test('an answer without whole data says what to do', async () => {
  await open('/pasma')
  await paste('Nevím [1].')
  expect(alerts()).toEqual([expect.stringContaining('nejsou žádná data')])
  await paste(JSON.stringify([newAaa]).slice(0, -20))
  expect(alerts()).toEqual([expect.stringContaining('některé tituly chybí')])
  expect(has('Uložit')).toBe(false)
  await paste(' ')
  expect(alerts()).toEqual([])
})

test('a pasted answer is not lost by coming back, leaving or closing', async () => {
  const router = await open('/pasma')
  await paste([ccc])
  expect(hasUnsaved()).toBe(true)
  const calls = fetchMock.mock.calls.length
  await comeBack()
  expect(fetchMock.mock.calls).toHaveLength(calls)

  confirm.mockReturnValue(false)
  await click('Portfolio')
  await settle()
  expect(router.state.location.pathname).toBe('/pasma')
  await click('Zavřít')
  expect(cards()).toHaveLength(1)

  confirm.mockReturnValue(true)
  await click('Zavřít')
  expect(document.querySelector('section')).toBeNull()
  expect(document.activeElement).toBe(control('Navrhnout pomocí AI'))
  expect(hasUnsaved()).toBe(false)
})

test('foreign text stays a text', async () => {
  await open('/pasma')
  await paste([{ ...ccc, note: '<img src=x onerror=alert(1)> <a href="https://example.com">https://example.com</a>' }, { ...ccc, ticker: '<b>X</b>' }])
  expect(cards()[0]).toContain('<img src=x onerror=alert(1)> <a href="https://example.com">https://example.com</a>')
  expect(cards()[1]).toMatch(/^<b>X<\/b>/)
  expect(panel().querySelectorAll('a, img, b')).toHaveLength(0)
})

test('the first stocks can come from an answer', async () => {
  api.store.stocks = []
  await open('/pasma')
  await click('Navrhnout pomocí AI')
  expect(control('Tickery').value).toBe('')
  await paste([ccc])
  await save()
  expect(stored('CCC')).toHaveLength(1)
  expect(control('Tickery').value).toBe('CCC')
})
