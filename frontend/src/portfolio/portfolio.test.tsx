// @vitest-environment happy-dom
import { act } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { hasUnsaved } from '../editing/unsaved.ts'
import {
  alerts, click, comeBack, confirm, control, endScreen, fetchMock, holdAnswers, loseAnswers, open, settle, startScreen,
  status, submit, text, type, waiting, writes,
} from '../testScreen.tsx'
import type { Portfolio } from './api.ts'
import { stubApi, type StoredLine } from './stubApi.ts'

vi.mock('@clerk/react', () => ({
  getToken: async () => 'test-token',
  ClerkLoading: () => null,
  ClerkFailed: () => null,
  Show: ({ when, children }: { when: string; children: React.ReactNode }) => (when === 'signed-in' ? children : null),
  UserButton: () => null,
  SignIn: () => null,
  Waitlist: () => null,
}))

const line = { currency: 'CZK' as const, note: null, purchases: [] }
const eurRate = { currency: 'EUR' as const, czk: 25, validAt: '2026-12-22T23:00:00Z' }
const btcRate = { currency: 'BTC' as const, czk: 2000000, validAt: '2027-01-15T11:00:00Z' }

/** The example from the contract, and a line in BTC. */
const example: StoredLine[] = [
  { ...line, id: 'fund', type: 'STOCKS', name: 'Fond', amount: 10000 },
  { ...line, id: 'euro', type: 'CASH', name: 'Eura', currency: 'EUR', amount: 100, note: 'spořicí účet', purchases: [
    { id: 'october', date: '2026-10-05', czk: 1900, quantity: 79 },
    { id: 'november', date: '2026-11-02', czk: 1900, quantity: 79 },
  ] },
  { ...line, id: 'coin', type: 'CRYPTO', name: 'Mince', currency: 'BTC', amount: 0.01 },
]

let api: ReturnType<typeof stubApi>
const stored = (id: string) => api.store.lines.find((other) => other.id === id)
const rows = () => Array.from(document.querySelectorAll('li'), (row) => row.textContent.replace(/\s/g, ' '))
const value = (name: string) => control(name).value.replace(/\s/g, ' ')
const total = () => document.querySelector('[role=status]')
const note = () => document.querySelectorAll('[role=status]')[1].textContent.replace(/\s/g, ' ')

function choose(name: string, option: string) {
  return act(async () => {
    const select = control<HTMLSelectElement>(name)
    select.value = option
    select.dispatchEvent(new Event('change', { bubbles: true }))
  })
}

beforeEach(() => {
  api = stubApi({ lines: structuredClone(example), rates: [eurRate, btcRate] })
  startScreen(api)
})

afterEach(endScreen)

test('the stub answers the example from the contract', async () => {
  api.store.lines.pop()
  const response = await api.fetch('https://api.test/api/portfolio')
  expect(await response.json()).toMatchObject({
    total: 16450,
    types: [
      { type: 'STOCKS', total: 10000, share: 60.8, items: [{ quantity: 10000, value: 10000, averagePrice: null }] },
      { type: 'CASH', total: 6450, share: 39.2, items: [
        { quantity: 258, value: 6450, averagePrice: 24.05, purchases: [{ id: 'november' }, { id: 'october' }] },
      ] },
    ],
  })
})

test('lines are grouped by type, with the totals, shares and rates from the API', async () => {
  await open('/portfolio')

  expect(status()).toBe('Celkem 36 450,00 Kč')
  expect(rows()).toEqual([
    'Akcie10 000,00 KčPodíl na celku 27,4 %',
    expect.stringMatching(/^Fond/),
    'Krypto20 000,00 KčPodíl na celku 54,9 %',
    expect.stringMatching(/^Mince.*Celkem 0,01 BTC · kurz 2 000 000,00 Kč z 15\. 1\. 2027Nákupy.*\(0\).*20 000,00 Kč$/),
    'Cash6 450,00 KčPodíl na celku 17,7 %',
    // Midnight in Prague, which is still the day before in UTC.
    expect.stringMatching(/^Eurabez nákupů · spořicí účet.*Celkem 258,00 EUR · kurz 25,00 Kč z 23\. 12\. 2026Nákupy.*\(2\).*6 450,00 Kč$/),
  ])
  expect([value('Fond, částka v Kč'), value('Mince, částka v BTC'), value('Eura, částka v EUR bez nákupů')]).toEqual([
    '10 000,00', '0,01', '100,00',
  ])
})

test('nothing is added up in the browser', async () => {
  const answer: Portfolio = await (await api.fetch('https://api.test/api/portfolio')).json()
  answer.total = 1
  answer.types[0].total = 2
  answer.types[0].share = 3
  answer.types[2].items[0].quantity = 4
  answer.types[2].items[0].value = 5
  fetchMock.mockImplementation(async () => Response.json(answer))
  await open('/portfolio')

  expect(status()).toBe('Celkem 1,00 Kč')
  expect(rows()[0]).toBe('Akcie2,00 KčPodíl na celku 3,0 %')
  expect(rows()[5]).toMatch(/Celkem 4,00 EUR.*5,00 Kč$/)
})

test('ten lines are updated one after another, and the focus is on the next one before any answer', async () => {
  api.store.lines = Array.from({ length: 10 }, (_, i) => ({ ...line, id: `${i}`, type: i < 4 ? 'STOCKS' : 'BONDS', name: `Fond ${i}`, amount: 1 }))
  await open('/portfolio')
  const letGo = holdAnswers()
  control('Fond 0').focus()

  for (let i = 0; i < 10; i++) {
    const field = document.activeElement as HTMLInputElement
    expect(field).toBe(control(`Fond ${i}, částka`))
    // Everything is selected, so typing replaces the old amount.
    expect(field.value.slice(field.selectionStart!, field.selectionEnd!)).toBe('1,00')
    await type(`Fond ${i}, částka`, `${i + 1} 000`)
    await submit(`Fond ${i}, částka`)
  }
  expect(document.activeElement).toBe(total())
  expect(waiting).toHaveLength(1)
  for (let i = 0; i < 10; i++) await letGo()

  expect(api.store.lines.map(({ amount }) => amount)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => n * 1000))
  expect(status()).toBe('Celkem 55 000,00 Kč')
  expect(hasUnsaved()).toBe(false)
})

test('an amount that is right is passed with Enter and not sent', async () => {
  await open('/portfolio')
  control('Fond, částka').focus()
  await submit('Fond, částka')
  expect(document.activeElement).toBe(control('Mince, částka'))
  expect(writes()).toEqual([])
})

test('typing on while answers arrive loses nothing, and every save builds on the one before', async () => {
  await open('/portfolio')
  const letGo = holdAnswers()
  await type('Fond, částka', '11000')
  await submit('Fond, částka')
  await type('Mince, částka', '0,02')
  await submit('Mince, částka')
  await type('Fond, částka', '12000')
  await type('Eura, částka', '3')
  await settle()
  expect(waiting).toHaveLength(1)
  // The one in Mince is on its way.
  expect(note()).toBe('Neuložené částky: 2. Uložit')

  await letGo()
  expect(value('Mince, částka')).toBe('0,02')
  await letGo()
  expect([value('Fond, částka'), value('Mince, částka'), value('Eura, částka')]).toEqual(['12000', '0,02', '3'])
  expect(status()).toBe('Celkem 57 450,00 Kč')
  expect(note()).toBe('Neuložené částky: 2. Uložit')
  expect(writes().map(({ name, amount }) => [name, amount])).toEqual([['Fond', 11000], ['Mince', 0.02]])
})

test.each([
  ['Fond', '1,234', 'dvě desetinná místa'],
  ['Mince', '0,123456789', 'osm desetinných míst'],
  ['Eura', '10 Kč', 'jako číslo'],
  ['Eura', '-10', 'bez minusu'],
  ['Fond', '12 34', 'jako číslo'],
  ['Fond', '', 'jako číslo'],
  ['Fond', '10000000000', 'příliš velká'],
])('for %s, %j is explained, not sent, and the focus stays', async (name, amount, message) => {
  await open('/portfolio')
  control(`${name}, částka`).focus()
  await type(`${name}, částka`, amount)
  await submit(`${name}, částka`)

  expect(alerts()).toEqual([expect.stringContaining(message)])
  expect(document.activeElement).toBe(control(`${name}, částka`))
  expect(value(`${name}, částka`)).toBe(amount)
  expect(writes()).toEqual([])
})

test('a coin can have eight decimals, and they are shown again', async () => {
  await open('/portfolio')
  await type('Mince, částka', '0,12345678')
  await submit('Mince, částka')
  expect(stored('coin')?.amount).toBe(0.12345678)
  expect(value('Mince, částka')).toBe('0,12345678')
  expect(text()).toContain('Celkem 0,12345678 BTC')
})

test('an amount keeps what another device has changed on the line', async () => {
  await open('/portfolio')
  await type('Fond, částka', '11000')
  Object.assign(stored('fund')!, { name: 'Fond A', note: 'nová poznámka' })
  await comeBack()
  expect(value('Fond, částka')).toBe('11000')
  await submit('Fond, částka')
  expect(stored('fund')).toMatchObject({ name: 'Fond A', note: 'nová poznámka', amount: 11000 })
})

test('amounts that were not saved stay, say so, and are sent again together', async () => {
  await open('/portfolio')
  fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
  await type('Fond, částka', '11000')
  await submit('Fond, částka')
  await type('Mince, částka', '0,02')
  await submit('Mince, částka')

  expect(alerts()).toHaveLength(2)
  expect(alerts()[0]).toContain('Neuloženo. Server neodpovídá')
  expect([value('Fond, částka'), value('Mince, částka')]).toEqual(['11000', '0,02'])
  expect(status()).toBe('Celkem 36 450,00 Kč')
  expect(note()).toBe('Neuložené částky: 2. Uložit')

  fetchMock.mockReset().mockImplementation(api.fetch)
  await click('Uložit všechny')
  await settle()
  expect(alerts()).toEqual([])
  expect(status()).toBe('Celkem 57 450,00 Kč')
  expect(note()).toBe('')
  expect(document.activeElement).toBe(total())
})

test('saving all amounts at once stops at the one that makes no sense', async () => {
  await open('/portfolio')
  await type('Fond, částka', '11000')
  await type('Mince, částka', 'nesmysl')
  await click('Uložit všechny')
  await settle()
  expect(stored('fund')?.amount).toBe(11000)
  expect(note()).toBe('Neuložené částky: 1. Uložit')
  expect(document.activeElement).toBe(control('Mince, částka'))
})

test('a typed amount can be taken back, by hand or with a button', async () => {
  await open('/portfolio')
  const saved = control('Fond, částka').value
  await type('Fond, částka', '1')
  expect(hasUnsaved()).toBe(true)
  await type('Fond, částka', saved)
  expect(hasUnsaved()).toBe(false)

  await type('Fond, částka', 'nesmysl')
  await submit('Fond, částka')
  await click('Vrátit původní částku: Fond')
  expect(control('Fond, částka').value).toBe(saved)
  expect([hasUnsaved(), alerts()]).toEqual([false, []])
  expect(document.activeElement).toBe(control('Upravit řádek Fond'))
})

test('leaving with a typed amount asks first', async () => {
  confirm.mockReturnValue(false)
  const router = await open('/portfolio')
  await type('Fond, částka', '11000')
  await click('Rozpočet')
  await settle()
  expect(confirm).toHaveBeenCalledTimes(1)
  expect(router.state.location.pathname).toBe('/portfolio')
  expect(value('Fond, částka')).toBe('11000')
})

test('without a rate, the line, its type and the total say what is missing', async () => {
  api.store.rates = [eurRate]
  await open('/portfolio')

  expect(status()).toBe('Celkem chybí kurz BTC')
  expect(text()).toContain('Bez kurzu BTC nemají hodnotu řádky: Mince.')
  expect(text()).toContain('stačí přijít později')
  expect(rows()[0]).toBe('Akcie10 000,00 Kč')
  expect(rows()[2]).toBe('Kryptobez součtu, chybí kurz')
  expect(rows()[3]).toMatch(/Celkem 0,01 BTC.*bez hodnoty, chybí kurz BTC$/)
  expect(rows()[5]).toMatch(/6 450,00 Kč$/)
  expect(text()).not.toContain('Podíl na celku')

  // Amounts can be changed all the same, and the total is there once the rate is.
  await type('Mince, částka', '0,02')
  await submit('Mince, částka')
  expect(stored('coin')?.amount).toBe(0.02)
  api.store.rates.push(btcRate)
  await comeBack()
  expect(status()).toBe('Celkem 56 450,00 Kč')
  expect(text()).not.toContain('chybí kurz')
})

test('without any rate, both currencies are named', async () => {
  api.store.rates = []
  await open('/portfolio')
  expect(status()).toBe('Celkem chybí kurz BTC a EUR')
  expect(text()).toContain('řádky: Mince, Eura.')
})

test('an empty portfolio says what to do, and the first line can be added', async () => {
  api.store.lines = []
  await open('/portfolio')
  expect(status()).toBe('Celkem 0,00 Kč')
  expect(text()).toContain('Přidejte první řádek')

  await click('Přidat řádek')
  await submit('Název')
  expect(alerts()).toEqual([
    expect.stringContaining('Vyberte typ'),
    expect.stringContaining('Napište název'),
    expect.stringContaining('jako číslo'),
  ])
  expect(document.activeElement).toBe(control('Typ'))

  await choose('Typ', 'REAL_ESTATE')
  await type('Název', ' Podíl na chatě ')
  await type('Částka (Kč)', '0')
  await submit('Název')
  expect(writes()).toEqual([{ type: 'REAL_ESTATE', name: 'Podíl na chatě', currency: 'CZK', amount: 0, note: null }])
  // With a total of 0 there are no shares.
  expect(rows()[0]).toBe('Nemovitosti0,00 Kč')
  expect(value('Název')).toBe('')
})

test('the currency of a new line decides about the decimals', async () => {
  await open('/portfolio')
  await click('Přidat řádek')
  await choose('Typ', 'CRYPTO')
  await type('Název', 'Druhá mince')
  await type('Částka (Kč)', '0,12345678')
  await submit('Název')
  expect(alerts()).toEqual([expect.stringContaining('dvě desetinná místa')])

  await click('BTC')
  await submit('Částka (BTC)')
  expect(api.store.lines.at(-1)).toMatchObject({ currency: 'BTC', amount: 0.12345678 })
})

test('a new line whose answer got lost is not added twice', async () => {
  await open('/portfolio')
  await click('Přidat řádek')
  await choose('Typ', 'CASH')
  await type('Název', 'Hotovost')
  await type('Částka (Kč)', '500')
  loseAnswers(() => Promise.reject(new TypeError('Failed to fetch')))
  await submit('Název')

  expect(alerts()).toEqual([expect.stringContaining('Není jisté, jestli se řádek uložil')])
  expect(value('Hotovost, částka')).toBe('500,00')
  expect(value('Název')).toBe('Hotovost')
})

test('an edit sends only what was changed, over what another device has saved', async () => {
  await open('/portfolio')
  await click('Upravit řádek Fond')
  await type('Poznámka', 'měsíčně')
  Object.assign(stored('fund')!, { name: 'Fond A', amount: 9000 })
  await comeBack()
  await submit('Poznámka')
  expect(stored('fund')).toMatchObject({ name: 'Fond A', amount: 9000, note: 'měsíčně' })
})

test('a line that gets another type moves there, and the focus goes with it', async () => {
  await open('/portfolio')
  await click('Upravit řádek Fond')
  await choose('Typ', 'BONDS')
  await submit('Název')

  expect(Array.from(document.querySelectorAll('h2'), (type) => type.textContent)).toEqual(['Krypto', 'Cash', 'Dluhopisy'])
  expect(document.activeElement).toBe(control('Upravit řádek Fond'))
  expect(alerts()).toEqual([])
})

test('the currency cannot be changed while the line has purchases', async () => {
  await open('/portfolio')
  await click('Upravit řádek Eura')
  expect(control('CZK').disabled).toBe(true)
  expect(text()).toContain('Měnu nejde změnit, dokud má řádek nákupy')
  await click('Zrušit')

  // A purchase from another device is known only to the server.
  await click('Upravit řádek Mince')
  await click('EUR')
  stored('coin')!.purchases.push({ id: 'p', date: '2027-01-01', czk: 100, quantity: 0.001 })
  await submit('Název')
  expect(alerts()).toEqual([expect.stringContaining('změnilo na jiném zařízení')])
  expect(stored('coin')?.currency).toBe('BTC')
})

test('a line is deleted only after a confirmation that mentions its purchases', async () => {
  confirm.mockReturnValue(false)
  await open('/portfolio')
  await click('Upravit řádek Eura')
  await click('Smazat')
  expect(confirm.mock.calls[0][0]).toBe('Opravdu smazat řádek „Eura“ i s jeho nákupy (2)?')
  expect(api.store.lines).toHaveLength(3)

  confirm.mockReturnValue(true)
  await click('Smazat')
  await settle()
  expect(stored('euro')).toBeUndefined()
  expect(status()).toBe('Celkem 30 000,00 Kč')
  expect(document.activeElement).toBe(total())
  expect(alerts()).toEqual([])
})

test('an amount of a line that was deleted elsewhere says so, without taking the focus away', async () => {
  await open('/portfolio')
  await type('Fond, částka', '11000')
  api.store.lines.shift()
  await submit('Fond, částka')

  expect(alerts()).toEqual([expect.stringContaining('Řádek „Fond“ už na serveru není')])
  expect(document.activeElement).toBe(control('Mince, částka'))
  expect(note()).toBe('')
  expect(rows()).toHaveLength(4)
})

test('a typed amount whose line disappears with another answer is not lost silently', async () => {
  await open('/portfolio')
  await type('Fond, částka', '11000')
  api.store.lines.shift()
  await type('Mince, částka', '0,02')
  await submit('Mince, částka')
  expect(alerts()).toEqual([expect.stringContaining('Řádek „Fond“ už na serveru není')])
  expect(note()).toBe('')
})

const purchases = () => rows().filter((row) => row.includes(' EURza '))

test('purchases show on request, newest first, with the average price', async () => {
  await open('/portfolio')
  expect(text()).not.toContain('Průměrná')
  expect(control('Nákupy řádku Eura').getAttribute('aria-expanded')).toBe('false')

  await click('Nákupy řádku Eura')
  expect(control('Nákupy řádku Eura').getAttribute('aria-expanded')).toBe('true')
  expect(text()).toContain('Průměrná nákupní cena: 24,05 Kč za 1 EUR')
  expect(purchases().slice(-2)).toEqual(['2. 11. 202679,00 EURza 1 900,00 Kč✕', '5. 10. 202679,00 EURza 1 900,00 Kč✕'])

  await click('Nákupy řádku Eura')
  expect(text()).not.toContain('Průměrná')
})

test('a purchase raises the quantity of its line, and the next one can be typed right away', async () => {
  await open('/portfolio')
  await click('Nákupy řádku Eura')
  await click('Přidat nákup')
  expect(value('Datum')).toBe('2027-01-15')
  expect(document.activeElement).toBe(control('Zaplaceno'))
  await type('Zaplaceno', '1 000')
  await type('Množství', '42')
  await submit('Zaplaceno')

  expect(writes()).toEqual([{ date: '2027-01-15', czk: 1000, quantity: 42 }])
  expect(text()).toContain('Celkem 300,00 EUR')
  expect(status()).toBe('Celkem 37 500,00 Kč')
  expect(value('Zaplaceno')).toBe('')
  expect(document.activeElement).toBe(control('Zaplaceno'))
})

test('a typed rate suggests the quantity, which can be changed, and only the quantity is sent', async () => {
  await open('/portfolio')
  await click('Nákupy řádku Eura')
  await click('Přidat nákup')
  await type('Kurz', '25,3')
  expect(value('Množství')).toBe('')
  await type('Zaplaceno', '2000')
  expect(value('Množství')).toBe('79,05')
  expect(text()).toContain('Spočítáno z kurzu')

  // What was typed by hand stays, even when it is empty for a moment.
  await type('Množství', '')
  expect(value('Množství')).toBe('')
  await type('Množství', '79')
  await type('Zaplaceno', '2001')
  expect(value('Množství')).toBe('79')
  await type('Kurz', '25')
  expect(value('Množství')).toBe('80,04')

  await type('Množství', '80')
  await submit('Množství')
  expect(writes()).toEqual([{ date: '2027-01-15', czk: 2001, quantity: 80 }])
})

test('a purchase that makes no sense is explained and not sent', async () => {
  await open('/portfolio')
  await click('Nákupy řádku Eura')
  await click('Přidat nákup')
  await type('Datum', '2027-01-16')
  await type('Zaplaceno', '0')
  await type('Kurz', 'abc')
  await submit('Zaplaceno')
  expect(alerts()).toEqual([
    expect.stringContaining('budoucnosti'),
    expect.stringContaining('větší než 0'),
    expect.stringContaining('jako číslo'),
    expect.stringContaining('jako číslo'),
  ])
  expect(document.activeElement).toBe(control('Datum'))
  expect(writes()).toEqual([])
})

test('a purchase whose answer got lost is not added twice', async () => {
  await open('/portfolio')
  await click('Nákupy řádku Eura')
  await click('Přidat nákup')
  await type('Zaplaceno', '1000')
  await type('Množství', '40')
  loseAnswers(async () => new Response(null, { status: 502 }))
  await submit('Zaplaceno')
  expect(alerts()).toEqual([expect.stringContaining('Není jisté, jestli se nákup uložil')])
  expect(control('Nákupy řádku Eura').textContent).toContain('(3)')
  expect(value('Zaplaceno')).toBe('1000')
})

test('closing the purchases with something typed asks first', async () => {
  confirm.mockReturnValue(false)
  await open('/portfolio')
  await click('Nákupy řádku Eura')
  await click('Přidat nákup')
  await click('Nákupy řádku Eura')
  expect(confirm).not.toHaveBeenCalled()

  await click('Nákupy řádku Eura')
  await click('Přidat nákup')
  await type('Zaplaceno', '1000')
  await click('Nákupy řádku Eura')
  expect(confirm).toHaveBeenCalledTimes(1)
  expect(value('Zaplaceno')).toBe('1000')

  // The form for the whole line does not take it away either.
  await click('Upravit řádek Eura')
  expect(value('Zaplaceno')).toBe('1000')
})

test('a purchase is deleted only after a confirmation', async () => {
  confirm.mockReturnValue(false)
  await open('/portfolio')
  await click('Nákupy řádku Eura')
  await click('Smazat nákup z 2.\u00a011.\u00a02026')
  expect(confirm.mock.calls[0][0]!.replace(/\s/g, ' ')).toBe('Opravdu smazat nákup z 2. 11. 2026 za 1 900,00 Kč?')
  expect(stored('euro')?.purchases).toHaveLength(2)

  confirm.mockReturnValue(true)
  await click('Smazat nákup z 2.\u00a011.\u00a02026')
  await settle()
  expect(stored('euro')?.purchases.map(({ id }) => id)).toEqual(['october'])
  expect(text()).toContain('Celkem 179,00 EUR')
  expect(document.activeElement).toBe(control('Nákupy řádku Eura'))
})

test('a purchase that was not deleted says so, and one deleted elsewhere just goes away', async () => {
  await open('/portfolio')
  await click('Nákupy řádku Eura')
  fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))
  await click('Smazat nákup z 2.\u00a011.\u00a02026')
  await settle()
  expect(alerts()).toEqual([expect.stringContaining('Nesmazáno')])

  stored('euro')!.purchases.pop()
  await click('Smazat nákup z 2.\u00a011.\u00a02026')
  await settle()
  expect(alerts()).toEqual([])
  expect(control('Nákupy řádku Eura').textContent).toContain('(1)')
})
