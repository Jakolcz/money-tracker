// @vitest-environment happy-dom
import { act } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { hasUnsaved } from '../editing/unsaved.ts'
import {
  alerts, click, comeBack, confirm, control, endScreen, fetchMock, holdAnswers, loseAnswers, open, settle, startScreen,
  submit, text, type, waiting, writes,
} from '../testScreen.tsx'
import type { StockRanges } from './api.ts'
import { stubApi, type StoredStock } from './stubApi.ts'

vi.mock('@clerk/react', () => ({
  getToken: async () => 'test-token',
  ClerkLoading: () => null,
  ClerkFailed: () => null,
  Show: ({ when, children }: { when: string; children: React.ReactNode }) => (when === 'signed-in' ? children : null),
  UserButton: () => null,
  SignIn: () => null,
  Waitlist: () => null,
}))

/** The example from the contract. */
const aaa: StoredStock = {
  id: 'a', ticker: 'AAA', currency: 'USD', expensiveAbove: 200, reasonableFrom: 180, attractiveFrom: 160,
  veryAttractiveFrom: 140, price: 170, date: '2026-12-30', note: 'Invented example',
}
const bbb: StoredStock = {
  id: 'b', ticker: 'BBB', currency: 'EUR', expensiveAbove: 4000, reasonableFrom: 3000, attractiveFrom: 2000,
  veryAttractiveFrom: 1000, price: null, date: '2027-01-10', note: null,
}

let api: ReturnType<typeof stubApi>
const stored = (id: string) => api.store.stocks.find((stock) => stock.id === id)
const plain = (element: Element) => element.textContent.replace(/\s/g, ' ')
const rows = () => Array.from(document.querySelectorAll('li'), plain)
const ranges = () => Array.from(document.querySelectorAll('dl > div'), plain)
const value = (name: string) => control(name).value.replace(/\s/g, ' ')
const title = () => document.querySelector('h1')

async function fill(fields: Record<string, string>) {
  for (const [name, typed] of Object.entries(fields)) await type(name, typed)
}
const filled = {
  Ticker: 'CCC', Měna: 'USD', 'Drahá nad': '100', 'Rozumná od': '80', 'Atraktivní od': '60', 'Velmi atraktivní od': '40',
}

beforeEach(() => {
  api = stubApi({ stocks: structuredClone([bbb, aaa]) })
  startScreen(api)
})

afterEach(endScreen)

test('the stub answers the example from the contract', async () => {
  const response = await api.fetch('https://api.test/api/stock-ranges')
  expect(((await response.json()) as StockRanges).stocks[0]).toEqual({ ...aaa, assessment: 'ATTRACTIVE' })
})

test.each([
  [200.01, 'EXPENSIVE'], [200, 'REASONABLE'], [180, 'REASONABLE'], [179.99, 'ATTRACTIVE'], [160, 'ATTRACTIVE'],
  [159.99, 'VERY_ATTRACTIVE'], [140, 'VERY_ATTRACTIVE'], [139.99, 'INVESTIGATE'], [null, null],
])('the stub assesses the price %s as %s', async (price, assessment) => {
  stored('a')!.price = price
  const response = await api.fetch('https://api.test/api/stock-ranges')
  expect(((await response.json()) as StockRanges).stocks[0].assessment).toBe(assessment)
})

test('the stub refuses and stores what the contract says', async () => {
  const send = (method: string, path: string, body: object) =>
    api.fetch(`https://api.test/api/stock-ranges${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const { id: _id, price: _price, note: _note, ...rest } = aaa
  expect((await send('PUT', '/unknown', rest)).status).toBe(404)
  expect((await send('PUT', '/b', rest)).status).toBe(409)
  expect((await send('PUT', '/a', rest)).status).toBe(200)
  expect(stored('a')).toEqual({ ...aaa, price: null, note: null })
  expect((await send('PUT', '/a', { ...rest, note: ' \n' })).status).toBe(200)
  expect(stored('a')?.note).toBeNull()
})

test('every stock shows its last price with the date and names its range', async () => {
  await open('/pasma')
  expect(rows()).toEqual([
    expect.stringMatching(/^AAAAtraktivní170,00 USD k 30\. 12\. 2026Pásma/),
    expect.stringMatching(/^BBBbez ceny k 10\. 1\. 2027Pásma/),
  ])
})

test('the range is the one from the API, not one computed from the price', async () => {
  const answer: StockRanges = await (await api.fetch('https://api.test/api/stock-ranges')).json()
  answer.stocks[0].assessment = 'INVESTIGATE'
  fetchMock.mockImplementation(async () => Response.json(answer))
  await open('/pasma')
  await click('Pásma titulu AAA')
  expect(rows()[0]).toMatch(/^AAAPrověřit větší nákup/)
  expect(ranges()[2]).toBe('Atraktivní160,00–180,00')
  expect(ranges()[4]).toBe('Prověřit větší nákup · poslední cenapod 140,00')
})

test('a row opens to its ranges with the current one marked by words, and to the note', async () => {
  await open('/pasma')
  expect(text()).not.toContain('Invented example')
  expect(control('Pásma titulu AAA').getAttribute('aria-expanded')).toBe('false')

  await click('Pásma titulu AAA')
  expect(control('Pásma titulu AAA').getAttribute('aria-expanded')).toBe('true')
  expect(ranges()).toEqual([
    'Drahánad 200,00',
    'Rozumná180,00–200,00',
    'Atraktivní · poslední cena160,00–180,00',
    'Velmi atraktivní140,00–160,00',
    'Prověřit větší nákuppod 140,00',
  ])
  expect(text()).toContain('Invented example')

  await click('Pásma titulu AAA')
  expect(ranges()).toEqual([])
  await click('Pásma titulu BBB')
  expect(ranges()).toHaveLength(5)
  expect(text()).not.toContain('· poslední cena')
})

test('an empty list says what the screen is for, and the first stock can be added', async () => {
  api.store.stocks = []
  await open('/pasma')
  expect(text()).toContain('Tady uvidíte, jestli je akcie, kterou sledujete, drahá')

  await click('Přidat titul')
  expect(document.activeElement).toBe(control('Ticker'))
  await fill({ ...filled, Ticker: ' ccc.d-1 ', Měna: 'usd', 'Drahá nad': '1 000,50', Poznámka: ' první odhad ' })
  await submit('Ticker')
  expect(writes()).toEqual([
    {
      ticker: 'CCC.D-1', currency: 'USD', expensiveAbove: 1000.5, reasonableFrom: 80, attractiveFrom: 60,
      veryAttractiveFrom: 40, price: null, date: '2027-01-15', note: 'první odhad',
    },
  ])
  expect(rows()).toEqual([expect.stringMatching(/^CCC\.D-1bez ceny k 15\. 1\. 2027/)])
  // The next one can be typed right away.
  expect(value('Ticker')).toBe('')
  expect(document.activeElement).toBe(control('Ticker'))
})

test('an empty form names everything that is missing, and only that', async () => {
  await open('/pasma')
  await click('Přidat titul')
  await submit('Ticker')
  expect(alerts()).toEqual([
    expect.stringContaining('Napište ticker'),
    expect.stringContaining('Napište měnu'),
    ...Array(4).fill(expect.stringContaining('jako číslo')),
  ])
  expect(document.activeElement).toBe(control('Ticker'))
  expect(writes()).toEqual([])
})

test.each([
  ['Ticker', 'AB C', 'Napište ticker'],
  ['Ticker', '.AB', 'na začátku písmeno'],
  ['Ticker', 'ABCDEFGHIJKLMNOP', 'nejvýš 15'],
  ['Ticker', 'aaa', 'AAA už v seznamu je'],
  ['Měna', 'Kč', 'tři písmena'],
  ['Měna', 'GBp', 'pence nebo centy'],
  ['Měna', 'ZAc ', 'pence nebo centy'],
  ['Drahá nad', '80', undefined],
  ['Rozumná od', '100', 'nižší než hranice nad ní (100,00)'],
  ['Atraktivní od', '80', 'nižší než hranice nad ní (80,00)'],
  ['Velmi atraktivní od', '600', 'nižší než hranice nad ní (60,00)'],
  ['Velmi atraktivní od', '0', 'větší než 0'],
  ['Velmi atraktivní od', '-40', 'bez minusu'],
  ['Drahá nad', '100,123', 'dvě desetinná místa'],
  ['Drahá nad', '1000000000000', 'příliš velká'],
  ['Poslední známá cena', '0', 'větší než 0'],
  ['Poslední známá cena', '70 USD', 'jako číslo'],
  ['Poslední známá cena', '3 500 Kč', 'bez měny'],
  ['Drahá nad', '3 500 kč', 'bez měny'],
  ['Velmi atraktivní od', '40Kč', 'bez měny'],
  ['Datum', '2027-01-16', 'budoucnosti'],
  ['Datum', '', 'Vyplňte datum'],
  ['Datum', '0202-01-15', 'Zkontrolujte rok'],
  ['Poznámka', 'a'.repeat(501), 'teď jich má 501'],
])('for %s, %j is explained at the field and not sent', async (name, typed, message) => {
  await open('/pasma')
  await click('Přidat titul')
  await fill({ ...filled, [name]: typed })
  await submit('Ticker')

  // A dearest limit that is too low shows at the one below it.
  const field = control(message ? name : 'Rozumná od')
  expect(alerts()).toEqual([expect.stringContaining(message ?? 'nižší než hranice nad ní (80,00)')])
  expect(document.getElementById(field.getAttribute('aria-describedby')!.split(' ').at(-1)!)?.getAttribute('role')).toBe('alert')
  expect(document.activeElement).toBe(field)
  expect(control(name).value).toBe(typed)
  expect(writes()).toEqual([])
})

test('an edit sends only what was changed, over what another device has saved', async () => {
  await open('/pasma')
  await click('Upravit titul AAA')
  expect(['Drahá nad', 'Poslední známá cena', 'Datum', 'Poznámka'].map(value)).toEqual(['200,00', '170,00', '2026-12-30', 'Invented example'])
  await type('Poslední známá cena', '150')
  Object.assign(stored('a')!, { ticker: 'AAA.X', expensiveAbove: 210, note: 'nová poznámka' })
  await comeBack()
  await submit('Poslední známá cena')

  expect(stored('a')).toEqual({ ...aaa, ticker: 'AAA.X', expensiveAbove: 210, note: 'nová poznámka', price: 150 })
  expect(rows()[0]).toMatch(/^AAA\.XVelmi atraktivní.*150,00 USD/)
  expect(document.activeElement).toBe(control('Upravit titul AAA.X'))
  expect(alerts()).toEqual([])
})

test('a price and a note can be taken away', async () => {
  await open('/pasma')
  await click('Upravit titul AAA')
  await fill({ 'Poslední známá cena': '', Poznámka: ' ' })
  await submit('Ticker')
  expect(stored('a')).toEqual({ ...aaa, price: null, note: null })
  expect(rows()[0]).toContain('bez ceny')
})

test('its own ticker is not taken, the one of another stock is', async () => {
  await open('/pasma')
  await click('Upravit titul AAA')
  await type('Ticker', 'bbb')
  await submit('Ticker')
  expect(alerts()).toEqual([expect.stringContaining('BBB už v seznamu je')])

  await type('Ticker', 'aaa')
  await submit('Ticker')
  expect(stored('a')).toEqual(aaa)
  expect(document.activeElement).toBe(control('Upravit titul AAA'))
})

test('a ticker that another device has just added is refused, and then explained at the field', async () => {
  await open('/pasma')
  await click('Přidat titul')
  await fill(filled)
  api.store.stocks.push({ ...aaa, id: 'c', ticker: 'CCC' })
  await submit('Ticker')
  expect(alerts()).toEqual([expect.stringContaining('změnilo na jiném zařízení')])
  expect(rows()[2]).toMatch(/^CCC/)

  await submit('Ticker')
  expect(alerts()).toEqual([expect.stringContaining('CCC už v seznamu je')])
  expect(value('Drahá nad')).toBe('100')
  expect(api.store.stocks).toHaveLength(3)
})

test('numbers typed in one currency are not saved in another', async () => {
  await open('/pasma')
  await click('Upravit titul AAA')
  await type('Poslední známá cena', '150')
  stored('a')!.currency = 'CZK'
  await comeBack()
  await submit('Ticker')
  expect(alerts()).toEqual([expect.stringContaining('jinou měnu')])
  expect(stored('a')?.price).toBe(170)
  expect([value('Měna'), value('Poslední známá cena')]).toEqual(['CZK', '150'])

  // Explained once is enough.
  await submit('Ticker')
  expect(stored('a')).toMatchObject({ currency: 'CZK', price: 150 })
})

test('numbers are not saved in another currency even when another save has already shown it', async () => {
  await open('/pasma')
  await click('Upravit titul AAA')
  await type('Poslední známá cena', '150')
  const { form } = control('Ticker')
  await click('Upravit titul BBB')
  stored('a')!.currency = 'CZK'
  await comeBack()
  await act(async () => Array.from(document.querySelectorAll('form')).find((other) => other !== form)!.requestSubmit())
  await settle()
  expect(value('Měna')).toBe('CZK')

  await submit('Ticker')
  expect(alerts()).toEqual([expect.stringContaining('jinou měnu')])
  expect(stored('a')?.price).toBe(170)
  // Explained once is enough.
  await submit('Ticker')
  expect(stored('a')).toMatchObject({ currency: 'CZK', price: 150 })
})

test('a form opened after the currency has changed is saved at the first press', async () => {
  await open('/pasma')
  stored('a')!.currency = 'CZK'
  await comeBack()
  await click('Upravit titul AAA')
  await type('Poslední známá cena', '150')
  await submit('Ticker')
  expect(alerts()).toEqual([])
  expect(stored('a')).toMatchObject({ currency: 'CZK', price: 150 })
})

test('a limit that no longer fits those from another device is explained after the first refusal', async () => {
  await open('/pasma')
  await click('Upravit titul AAA')
  await type('Atraktivní od', '170')
  Object.assign(stored('a')!, { expensiveAbove: 100, reasonableFrom: 90, attractiveFrom: 80, veryAttractiveFrom: 70 })
  await comeBack()
  await submit('Ticker')
  expect(alerts()).toEqual([expect.stringContaining('Server údaje odmítl')])
  expect(value('Rozumná od')).toBe('90,00')

  await submit('Ticker')
  expect(alerts()).toEqual([expect.stringContaining('nižší než hranice nad ní (90,00)')])
  expect(value('Atraktivní od')).toBe('170')
})

test('a failed save keeps everything that was typed', async () => {
  await open('/pasma')
  await click('Upravit titul AAA')
  await fill({ 'Poslední známá cena': '150', Poznámka: 'po výsledcích' })
  fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))
  await submit('Ticker')
  expect(alerts()).toEqual([expect.stringContaining('Neuloženo. Server neodpovídá')])
  expect([value('Poslední známá cena'), value('Poznámka')]).toEqual(['150', 'po výsledcích'])
  expect(hasUnsaved()).toBe(true)

  await submit('Ticker')
  expect(stored('a')).toEqual({ ...aaa, price: 150, note: 'po výsledcích' })
  expect(hasUnsaved()).toBe(false)
})

test('a failed save is scrolled into view every time, and the focus stays', async () => {
  const seen = vi.spyOn(HTMLElement.prototype, 'scrollIntoView')
  await open('/pasma')
  await click('Upravit titul AAA')
  fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
  for (const times of [1, 2]) {
    control('Drahá nad').focus()
    await submit('Drahá nad')
    expect(seen).toHaveBeenCalledTimes(times)
    expect((seen.mock.contexts.at(-1) as HTMLElement).textContent).toBe(alerts()[0])
    expect(document.activeElement).toBe(control('Drahá nad'))
  }
  // Typing under the message must not scroll back to it.
  await type('Poznámka', 'nová')
  expect(seen).toHaveBeenCalledTimes(2)
  seen.mockRestore()
})

test('a new stock whose answer got lost is not added twice', async () => {
  await open('/pasma')
  await click('Přidat titul')
  await fill(filled)
  loseAnswers(() => Promise.reject(new TypeError('Failed to fetch')))
  await submit('Ticker')
  expect(alerts()).toEqual([expect.stringContaining('Není jisté, jestli se titul uložil')])
  expect(rows()[2]).toMatch(/^CCC/)

  await submit('Ticker')
  expect(alerts()).toEqual([expect.stringContaining('CCC už v seznamu je')])
  expect(api.store.stocks).toHaveLength(3)
})

test('a stock is deleted only after a confirmation', async () => {
  confirm.mockReturnValue(false)
  await open('/pasma')
  await click('Upravit titul AAA')
  await click('Smazat')
  expect(confirm.mock.calls[0][0]).toBe('Opravdu smazat titul AAA i s jeho pásmy?')
  expect(api.store.stocks).toHaveLength(2)

  confirm.mockReturnValue(true)
  await click('Smazat')
  await settle()
  expect(stored('a')).toBeUndefined()
  expect(rows()).toHaveLength(1)
  expect(document.activeElement).toBe(title())
  expect(alerts()).toEqual([])
})

test('a stock deleted elsewhere keeps its form until it is closed, and is then named on top', async () => {
  await open('/pasma')
  await click('Upravit titul AAA')
  await type('Poslední známá cena', '150')
  api.store.stocks.pop()
  await submit('Ticker')
  expect(alerts()).toEqual([expect.stringContaining('Na serveru už to není')])
  expect(value('Poslední známá cena')).toBe('150')

  await click('Zrušit')
  await settle()
  expect(alerts()).toEqual(['⚠ Na serveru už chybí AAA.'])
  expect(document.querySelector('[role=alert]')?.closest('.sticky')).not.toBeNull()
  expect(rows()).toHaveLength(1)
  expect(document.activeElement).toBe(title())

  control('Skrýt zprávu').focus()
  await click('Skrýt zprávu')
  expect(alerts()).toEqual([])
  expect(document.activeElement).toBe(title())
})

test('deleting a stock that was deleted elsewhere moves the focus to the title before the list is loaded again', async () => {
  await open('/pasma')
  await click('Upravit titul AAA')
  api.store.stocks.pop()
  const letGo = holdAnswers()
  await click('Smazat')
  await letGo()
  expect(rows()).toHaveLength(2)
  expect(document.activeElement).toBe(title())
  expect(alerts()).toEqual(['⚠ Na serveru už chybí AAA.'])

  await letGo()
  expect(rows()).toHaveLength(1)
  expect(document.activeElement).toBe(title())
})

test('an open form whose stock disappears with another answer is not lost silently', async () => {
  await open('/pasma')
  await click('Přidat titul')
  await fill(filled)
  const { form } = control('Ticker')
  await click('Upravit titul AAA')
  api.store.stocks.pop()
  await act(async () => form!.requestSubmit())
  await settle()
  expect(rows()).toEqual([expect.stringMatching(/^BBB/), expect.stringMatching(/^CCC/)])
  expect(alerts()).toEqual(['⚠ Na serveru už chybí AAA.'])
})

test('a late answer does not take the focus from another form', async () => {
  await open('/pasma')
  await click('Upravit titul AAA')
  await type('Poznámka', 'nová')
  const letGo = holdAnswers()
  await submit('Ticker')
  await click('Přidat titul')
  const field = document.activeElement
  expect(field?.getAttribute('name')).toBe('ticker')
  await letGo()
  expect(waiting).toHaveLength(0)
  expect(stored('a')?.note).toBe('nová')
  expect(document.activeElement).toBe(field)
})

test('leaving with something typed asks first', async () => {
  confirm.mockReturnValue(false)
  const router = await open('/pasma')
  await click('Upravit titul AAA')
  await type('Poznámka', 'nová')
  await click('Portfolio')
  await settle()
  expect(confirm).toHaveBeenCalledTimes(1)
  expect(router.state.location.pathname).toBe('/pasma')
  expect(value('Poznámka')).toBe('nová')
})

test('ranges that could not be loaded say so and can be loaded again', async () => {
  fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))
  await open('/pasma')
  expect(alerts()).toEqual([expect.stringContaining('Pásma se nepodařilo načíst')])
  await click('Zkusit znovu')
  await settle()
  expect(rows()).toHaveLength(2)

  fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))
  await comeBack()
  expect(rows()).toHaveLength(2)
  api.store.stocks.pop()
  await click('Možná není aktuální, načíst znovu')
  await settle()
  expect(rows()).toHaveLength(1)
  expect(text()).not.toContain('Možná není aktuální')
})
