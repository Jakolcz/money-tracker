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

const line = { currency: 'CZK' as const, note: null }
const eurRate = { currency: 'EUR' as const, czk: 25, validAt: '2027-01-11T23:00:00Z' }
const btcRate = { currency: 'BTC' as const, czk: 2000000, validAt: '2027-01-15T11:00:00Z' }

/** The example from the contract, and a line in BTC. */
const example: StoredLine[] = [
  { ...line, id: 'fund', type: 'STOCKS', name: 'Fond', amount: 10000, purchases: [] },
  { ...line, id: 'euro', type: 'CASH', name: 'Eura', currency: 'EUR', amount: 100, note: 'spořicí účet', purchases: [
    { id: 'october', date: '2026-10-05', czk: 1900, quantity: 79 },
    { id: 'november', date: '2026-11-02', czk: 1900, quantity: 79 },
  ] },
  { ...line, id: 'coin', type: 'CRYPTO', name: 'Mince', currency: 'BTC', amount: 0.01, purchases: [] },
]

let api: ReturnType<typeof stubApi>
const stored = (id: string) => api.store.lines.find((other) => other.id === id)
const rows = () => Array.from(document.querySelectorAll('li'), (row) => row.textContent.replace(/\s/g, ' '))
const value = (name: string) => control(name).value.replace(/\s/g, ' ')
const total = () => document.querySelector('[role=status]')
const note = () => document.querySelectorAll('[role=status]')[1].textContent.replace(/\s/g, ' ')

/** Another device logs a purchase. */
const addElsewhere = (id: string) =>
  stored(id)!.purchases.push({ id: 'elsewhere', date: '2027-01-01', czk: 100, quantity: 0.001 })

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
    expect.stringMatching(/^Mince.*Kurz 2 000 000,00 Kč z 15\. 1\. 2027Nákupy.*\(0\).*20 000,00 Kč$/),
    'Cash6 450,00 KčPodíl na celku 17,7 %',
    // Midnight in Prague, which is still the day before in UTC.
    expect.stringMatching(/^Euravčetně nákupů · spořicí účet258,00 EUR.*Kurz 25,00 Kč z 12\. 1\. 2027Nákupy.*\(2\).*6 450,00 Kč$/),
  ])
  expect([value('Fond, částka v Kč'), value('Mince, částka v BTC')]).toEqual(['10 000,00', '0,01'])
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
  expect(rows()[5]).toMatch(/účet4,00 EUR.*5,00 Kč$/)
})

test('ten lines are updated one after another, and the focus is on the next one before any answer', async () => {
  api.store.lines = Array.from({ length: 10 }, (_, i) => ({ ...line, id: `${i}`, type: i < 4 ? 'STOCKS' : 'BONDS', name: `Fond ${i}`, amount: 1, purchases: [] }))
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

/** Euros without purchases, so their amount can be typed in the list. */
const plainEuro: StoredLine = { ...line, id: 'plain', type: 'CASH', name: 'Hotovost', currency: 'EUR', amount: 10, purchases: [] }

test('typing on while answers arrive loses nothing, and every save builds on the one before', async () => {
  api.store.lines.push(structuredClone(plainEuro))
  await open('/portfolio')
  const letGo = holdAnswers()
  await type('Fond, částka', '11000')
  await submit('Fond, částka')
  await type('Mince, částka', '0,02')
  await submit('Mince, částka')
  await type('Fond, částka', '12000')
  await type('Hotovost, částka', '3')
  await settle()
  expect(waiting).toHaveLength(1)
  // The one in Mince is on its way.
  expect(note()).toBe('Neuložené částky: 2. Uložit')

  await letGo()
  expect(value('Mince, částka')).toBe('0,02')
  // A line that is not in CZK is looked at before it is saved.
  await letGo()
  await letGo()
  expect([value('Fond, částka'), value('Mince, částka'), value('Hotovost, částka')]).toEqual(['12000', '0,02', '3'])
  expect(status()).toBe('Celkem 57 700,00 Kč')
  expect(note()).toBe('Neuložené částky: 2. Uložit')
  expect(writes().map(({ name, amount }) => [name, amount])).toEqual([['Fond', 11000], ['Mince', 0.02]])
})

test.each([
  ['Fond', '1,234', 'dvě desetinná místa'],
  ['Mince', '0,123456789', 'osm desetinných míst'],
  ['Hotovost', '10 Kč', 'jako číslo'],
  ['Hotovost', '-10', 'bez minusu'],
  ['Hotovost', '12.500', 'Napište 12\u00a0500, nebo 12,5'],
  ['Fond', '12 34', 'jako číslo'],
  ['Fond', '', 'jako číslo'],
  ['Fond', '10000000000', 'příliš velká'],
])('for %s, %j is explained, not sent, and the focus stays', async (name, amount, message) => {
  api.store.lines.push(structuredClone(plainEuro))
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
  expect(rows()[3]).toMatch(/246 913,56 Kč$/)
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
  expect(rows()[3]).toMatch(/^Mince.*bez hodnoty, chybí kurz BTC$/)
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
  await type('Poznámka', 'peněženka')
  addElsewhere('coin')
  await submit('Název')
  expect(alerts()).toEqual([expect.stringContaining('nové nákupy')])

  // Now the form knows about it, and the rest can be saved.
  expect([control('BTC').checked, control('EUR').disabled]).toEqual([true, true])
  expect(value('Poznámka')).toBe('peněženka')
  await submit('Název')
  expect(stored('coin')).toMatchObject({ currency: 'BTC', note: 'peněženka' })
  expect(alerts()).toEqual([])
})

test('a currency chosen before purchases came from another device is not sent', async () => {
  await open('/portfolio')
  await click('Upravit řádek Mince')
  await click('EUR')
  await type('Poznámka', 'peněženka')
  addElsewhere('coin')
  await comeBack()
  await type('Fond, částka', '11000')
  await submit('Fond, částka')
  expect(control('BTC').checked).toBe(true)

  await submit('Poznámka')
  expect(alerts()).toEqual([])
  expect(stored('coin')).toMatchObject({ currency: 'BTC', note: 'peněženka' })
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

  expect(alerts()).toEqual([expect.stringContaining('Na serveru už chybí „Fond“.')])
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
  expect(alerts()).toEqual([expect.stringContaining('Na serveru už chybí „Fond“.')])
  expect(note()).toBe('')
})

test('a line with purchases shows its whole quantity, and only the pencil changes the rest', async () => {
  await open('/portfolio')
  expect(document.querySelectorAll('input[data-amount]')).toHaveLength(2)
  await submit('Mince, částka')
  expect(document.activeElement).toBe(total())

  await click('Upravit řádek Eura')
  expect(value('Množství mimo nákupy (EUR)')).toBe('100,00')
  expect(text()).toContain('Nákupy se k němu přičtou samy')
  await type('Množství mimo nákupy (EUR)', '150')
  await submit('Množství mimo nákupy (EUR)')
  expect(rows()[5]).toContain('308,00 EUR')
  expect(stored('euro')?.amount).toBe(150)
})

test('a new line in EUR or BTC says that purchases do not belong to the amount', async () => {
  await open('/portfolio')
  await click('Přidat řádek')
  expect(text()).not.toContain('Bez nákupů')
  await click('EUR')
  expect(text()).toContain('Bez nákupů, ty se zapisují zvlášť')
})

test('an amount typed before purchases came from another device is not added to them without asking', async () => {
  await open('/portfolio')
  await type('Mince, částka', '0,02')
  addElsewhere('coin')
  await comeBack()
  await submit('Mince, částka')
  expect(alerts()).toEqual([expect.stringContaining('jinou měnu, částku nebo nové nákupy')])
  expect(stored('coin')?.amount).toBe(0.01)
  expect(value('Mince, částka v BTC mimo nákupy')).toBe('0,02')
  expect(text()).toContain('Sem patří jen množství mimo ně')

  await submit('Mince, částka')
  expect(stored('coin')?.amount).toBe(0.02)
  expect(alerts()).toEqual([])
  expect(document.querySelectorAll('input[data-amount]')).toHaveLength(1)
})

test('an amount typed in one currency is not saved in another', async () => {
  await open('/portfolio')
  await type('Fond, částka', '7000')
  stored('fund')!.currency = 'EUR'
  await comeBack()
  await submit('Fond, částka')
  expect(alerts()).toEqual([expect.stringContaining('jinou měnu')])
  expect(stored('fund')?.amount).toBe(10000)

  await submit('Fond, částka v EUR')
  expect(stored('fund')?.amount).toBe(7000)
})

test('an amount is not saved in another currency even when the screen already shows it', async () => {
  await open('/portfolio')
  await type('Fond, částka', '70')
  stored('fund')!.currency = 'EUR'
  await comeBack()
  await type('Mince, částka', '0,02')
  await submit('Mince, částka')
  await type('Fond, částka v EUR', '7000')
  await submit('Fond, částka v EUR')
  expect(alerts()).toEqual([expect.stringContaining('jinou měnu')])
  expect(stored('fund')?.amount).toBe(10000)

  // Explained once is enough.
  await submit('Fond, částka v EUR')
  expect(stored('fund')?.amount).toBe(7000)
  expect(alerts()).toEqual([])
})

test('an amount remembers its currency even after a failed save', async () => {
  await open('/portfolio')
  await type('Fond, částka', '7000')
  fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))
  await submit('Fond, částka')
  stored('fund')!.currency = 'EUR'
  await type('Mince, částka', '0,02')
  await submit('Mince, částka')
  await submit('Fond, částka v EUR')
  expect(alerts()).toEqual([expect.stringContaining('jinou měnu')])
  expect(stored('fund')?.amount).toBe(10000)
})

test('an amount typed before purchases came is not added to them even when the screen already shows them', async () => {
  await open('/portfolio')
  await type('Mince, částka', '0,02')
  addElsewhere('coin')
  await type('Fond, částka', '11000')
  await submit('Fond, částka')
  await submit('Mince, částka v BTC mimo nákupy')
  expect(alerts()).toEqual([expect.stringContaining('nové nákupy')])
  expect(stored('coin')?.amount).toBe(0.01)

  // Explained once is enough.
  await submit('Mince, částka')
  expect(stored('coin')?.amount).toBe(0.02)
  expect(alerts()).toEqual([])
})

test('an amount in the form is not saved in another currency even when another save has already shown it', async () => {
  await open('/portfolio')
  await click('Upravit řádek Fond')
  await type('Částka (Kč)', '7000')
  stored('fund')!.currency = 'EUR'
  await type('Mince, částka', '0,02')
  await submit('Mince, částka')
  expect(value('Částka (EUR)')).toBe('7000')

  await submit('Název')
  expect(alerts()).toEqual([expect.stringContaining('jinou měnu')])
  expect(stored('fund')?.amount).toBe(10000)
  // Explained once is enough.
  await submit('Název')
  expect(stored('fund')).toMatchObject({ currency: 'EUR', amount: 7000 })
  expect(alerts()).toEqual([])
})

test('an amount in the form is not added to purchases even when another save has already shown them', async () => {
  await open('/portfolio')
  await click('Upravit řádek Mince')
  await type('Částka (BTC)', '0,02')
  addElsewhere('coin')
  await type('Fond, částka', '11000')
  await submit('Fond, částka')
  expect(value('Množství mimo nákupy (BTC)')).toBe('0,02')

  await submit('Název')
  expect(alerts()).toEqual([expect.stringContaining('nové nákupy')])
  expect(stored('coin')?.amount).toBe(0.01)
  await submit('Název')
  expect(stored('coin')?.amount).toBe(0.02)
  expect(alerts()).toEqual([])
})

test('a form opened after the currency has changed is saved at the first press', async () => {
  await open('/portfolio')
  stored('fund')!.currency = 'EUR'
  await comeBack()
  await click('Upravit řádek Fond')
  await type('Částka (EUR)', '7000')
  await submit('Název')
  expect(alerts()).toEqual([])
  expect(stored('fund')?.amount).toBe(7000)
})

/** Another device logs the whole amount of a line as its first purchase, and nothing on this page shows it. */
function moveElsewhere(id: string) {
  stored(id)!.purchases.push({ id: 'elsewhere', date: '2027-01-01', czk: 100, quantity: stored(id)!.amount })
  stored(id)!.amount = 0
}

test.each([
  ['in the list', () => type('Mince, částka', '0,02'), () => submit('Mince, částka')],
  ['in the list and sent from the bar', () => type('Mince, částka', '0,02'), async () => {
    await click('Uložit všechny')
    await settle()
  }],
  ['in the form', async () => {
    await click('Upravit řádek Mince')
    await type('Částka (BTC)', '0,02')
  }, () => submit('Název')],
])('an amount typed %s is not added to first purchases that nothing has shown', async (_, typeAmount, send) => {
  await open('/portfolio')
  await typeAmount()
  moveElsewhere('coin')
  await send()
  expect(alerts()).toEqual([expect.stringContaining('nové nákupy')])
  expect(stored('coin')?.amount).toBe(0)
  expect(document.querySelector<HTMLInputElement>('li#coin input[name=amount]')?.value).toBe('0,02')
  expect(text()).toContain('mimo n')

  await send()
  expect(stored('coin')?.amount).toBe(0.02)
  expect(alerts()).toEqual([])
})

test('an amount typed in a newly chosen currency is not added to purchases that nothing has shown', async () => {
  await open('/portfolio')
  await click('Upravit řádek Fond')
  await click('EUR')
  await type('Částka (EUR)', '400')
  Object.assign(stored('fund')!, { currency: 'EUR', amount: 0 })
  addElsewhere('fund')
  await submit('Název')
  expect(alerts()).toEqual([expect.stringContaining('nové nákupy')])
  expect(stored('fund')?.amount).toBe(0)
  await submit('Název')
  expect(stored('fund')?.amount).toBe(400)
})

test('an amount typed in CZK stays in CZK when nothing has shown another currency', async () => {
  await open('/portfolio')
  await type('Fond, částka', '7000')
  Object.assign(stored('fund')!, { currency: 'EUR', amount: 400 })
  await submit('Fond, částka')
  expect(stored('fund')).toMatchObject({ currency: 'CZK', amount: 7000 })
  // A line in CZK is saved with a single call, so that a round over many of them stays fast.
  expect(fetchMock).toHaveBeenCalledTimes(2)
})

test('an amount typed in CZK for a line that got purchases is refused once', async () => {
  await open('/portfolio')
  await type('Fond, částka', '7000')
  Object.assign(stored('fund')!, { currency: 'EUR', amount: 400 })
  addElsewhere('fund')
  await submit('Fond, částka')
  expect(alerts()).toEqual([expect.stringContaining('jinou měnu, částku nebo nové nákupy')])
  expect(value('Fond, částka v EUR mimo nákupy')).toBe('7000')
  await submit('Fond, částka')
  expect(stored('fund')).toMatchObject({ currency: 'EUR', amount: 7000 })
  expect(alerts()).toEqual([])
})

test.each([
  ['another currency', () => (stored('fund')!.currency = 'BTC')],
  ['a first purchase', () => addElsewhere('fund')],
])('after a refusal, %s is refused again, even when another save has already shown it', async (_, changeAgain) => {
  await open('/portfolio')
  await type('Fond, částka', '7000')
  stored('fund')!.currency = 'EUR'
  await comeBack()
  await submit('Fond, částka')
  expect(alerts()).toHaveLength(1)

  changeAgain()
  await type('Mince, částka', '0,02')
  await submit('Mince, částka')
  await submit('Fond, částka')
  expect(alerts()).toEqual([expect.stringContaining('jinou měnu, částku nebo nové nákupy')])
  expect(stored('fund')?.amount).toBe(10000)
  await submit('Fond, částka')
  expect(stored('fund')?.amount).toBe(7000)
})

test('an amount sent before the refusal of the one before it is refused, too', async () => {
  await open('/portfolio')
  stored('coin')!.currency = 'EUR'
  const letGo = holdAnswers()
  await type('Mince, částka', '0,02')
  await submit('Mince, částka')
  await type('Mince, částka', '0,03')
  await submit('Mince, částka')
  while (waiting.length) await letGo()
  expect(stored('coin')?.amount).toBe(0.01)
  expect(alerts()).toHaveLength(1)
  expect(value('Mince, částka')).toBe('0,03')
})

test('a currency chosen for the amount on the screen is not saved with another amount', async () => {
  await open('/portfolio')
  await click('Upravit řádek Fond')
  await click('EUR')
  stored('fund')!.amount = 50000
  await submit('Název')
  expect(alerts()).toEqual([expect.stringContaining('jinou měnu, částku nebo nové nákupy')])
  expect(stored('fund')).toMatchObject({ currency: 'CZK', amount: 50000 })
  expect([control('EUR').checked, value('Částka (EUR)')]).toEqual([true, '50 000,00'])

  await submit('Název')
  expect(stored('fund')).toMatchObject({ currency: 'EUR', amount: 50000 })
  expect(alerts()).toEqual([])
})

test.each([
  ['Název', { name: 'Jiný', amount: 50000 }],
  ['Poznámka', { note: 'Jiný', amount: 50000 }],
])('%s alone is saved next to another amount', async (field, saved) => {
  await open('/portfolio')
  await click('Upravit řádek Fond')
  await type(field, 'Jiný')
  stored('fund')!.amount = 50000
  await comeBack()
  await submit('Název')
  expect(alerts()).toEqual([])
  expect(stored('fund')).toMatchObject(saved)
})

test.each([
  ['the amount of a line with purchases', 'Eura', 'Množství mimo nákupy', '150'],
  ['a note', 'Mince', 'Poznámka', 'peněženka'],
])('%s is saved with a single call', async (_, name, field, typed) => {
  await open('/portfolio')
  await click(`Upravit řádek ${name}`)
  fetchMock.mockClear()
  await type(field, typed)
  await submit('Název')
  expect(writes()).toHaveLength(1)
  expect(fetchMock).toHaveBeenCalledTimes(1)
})

test('an amount typed in the list after the currency has changed is saved at the first press', async () => {
  await open('/portfolio')
  stored('fund')!.currency = 'EUR'
  await comeBack()
  await type('Fond, částka v EUR', '7000')
  await submit('Fond, částka')
  expect(alerts()).toEqual([])
  expect(stored('fund')).toMatchObject({ currency: 'EUR', amount: 7000 })
})

test.each([
  ['an amount typed', () => type('Částka (Kč)', '7000')],
  ['a currency chosen', () => click('EUR')],
])('%s before the currency has changed is refused, even when a note is typed after it', async (_, change) => {
  await open('/portfolio')
  await click('Upravit řádek Fond')
  await change()
  Object.assign(stored('fund')!, { currency: 'BTC', amount: 0.5 })
  await type('Mince, částka', '0,02')
  await submit('Mince, částka')
  await type('Poznámka', 'měsíčně')
  await submit('Název')
  expect(alerts()).toEqual([expect.stringContaining('jinou měnu')])
  expect(stored('fund')).toMatchObject({ currency: 'BTC', amount: 0.5, note: null })
})

test('an amount typed in the form after the currency has changed is saved at the first press', async () => {
  await open('/portfolio')
  await click('Upravit řádek Fond')
  await type('Poznámka', 'měsíčně')
  stored('fund')!.currency = 'EUR'
  await type('Mince, částka', '0,02')
  await submit('Mince, částka')
  await type('Částka (EUR)', '7000')
  await submit('Název')
  expect(alerts()).toEqual([])
  expect(stored('fund')).toMatchObject({ currency: 'EUR', amount: 7000, note: 'měsíčně' })
})

test('while an amount is being saved, the pencil waits, so a failure stays visible', async () => {
  await open('/portfolio')
  let fail!: (error: Error) => void
  fetchMock.mockImplementationOnce(() => new Promise((_, reject) => (fail = reject)))
  await type('Fond, částka', '11000')
  await submit('Fond, částka')
  await click('Ukládám částku: Fond')
  expect(document.querySelectorAll('form[aria-label]')).toHaveLength(0)

  await act(async () => fail(new TypeError('Failed to fetch')))
  await settle()
  expect(value('Fond, částka')).toBe('11000')
  expect(alerts()).toEqual([expect.stringContaining('Neuloženo')])
  expect(note()).toBe('Neuložené částky: 1. Uložit')
})

test('a double click on the button that saves does not open the form', async () => {
  await open('/portfolio')
  await act(async () => control('Upravit řádek Fond').dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 2 })))
  expect(document.querySelectorAll('form[aria-label]')).toHaveLength(0)
})

test('going back to the old amount while the new one is being saved is a change, too', async () => {
  await open('/portfolio')
  const saved = control('Fond, částka').value
  const letGo = holdAnswers()
  await type('Fond, částka', '20000')
  await submit('Fond, částka')
  await type('Fond, částka', saved)
  await letGo()
  expect(control('Fond, částka').value).toBe(saved)
  expect(note()).toBe('Neuložené částky: 1. Uložit')

  await submit('Fond, částka')
  await letGo()
  expect(stored('fund')?.amount).toBe(10000)
  expect(hasUnsaved()).toBe(false)
})

test('an error goes away when the old amount is typed back', async () => {
  await open('/portfolio')
  const saved = control('Fond, částka').value
  await type('Fond, částka', 'nesmysl')
  await submit('Fond, částka')
  expect(alerts()).toHaveLength(1)
  await type('Fond, částka', saved)
  expect(alerts()).toEqual([])
})

test('unsaved amounts can be sent from the bar even when the data may be old', async () => {
  await open('/portfolio')
  fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
  await comeBack()
  expect(note()).toBe('Možná není aktuální, načíst znovu')
  await type('Fond, částka', '11000')
  expect(note()).toBe('Neuložené částky: 1. Uložit')

  fetchMock.mockReset().mockImplementation(api.fetch)
  await click('Uložit všechny')
  await settle()
  expect(stored('fund')?.amount).toBe(11000)
  expect(note()).toBe('')
})

test('a rate that has not come for more than a week is named, but only when a line needs it', async () => {
  api.store.rates = [{ ...eurRate, validAt: '2027-01-08T12:00:00Z' }, btcRate]
  await open('/portfolio')
  expect(note()).toBe('')

  api.store.rates[0].validAt = '2027-01-07T12:00:00Z'
  await comeBack()
  expect(note()).toBe('Starý kurz: EUR z 7. 1. 2027')

  api.store.lines = api.store.lines.filter(({ currency }) => currency !== 'EUR')
  await comeBack()
  expect(note()).toBe('')
})

test('the message about a line deleted elsewhere is in the bar on top and can be hidden', async () => {
  await open('/portfolio')
  await type('Mince, částka', '0,02')
  api.store.lines.pop()
  await submit('Mince, částka')
  const alert = document.querySelector('[role=alert]')
  expect(alert?.textContent).toContain('Na serveru už chybí „Mince“.')
  expect(alert?.closest('.sticky')).toBe(total()?.closest('.sticky'))

  await click('Skrýt zprávu')
  expect(alerts()).toEqual([])
  expect(document.activeElement).toBe(total())
})

test('every line deleted elsewhere is named, each once', async () => {
  await open('/portfolio')
  await type('Fond, částka', '11000')
  await type('Mince, částka', '0,02')
  api.store.lines = api.store.lines.filter(({ id }) => id === 'euro')
  await submit('Fond, částka')
  await settle()
  expect(alerts()).toEqual(['⚠ Na serveru už chybí „Fond“, „Mince“.'])
})

test.each([
  ['a deleted purchase', async () => {
    await click('Nákupy řádku Eura')
    await click('Smazat nákup z 2.')
  }],
  ['a new purchase', async () => {
    await click('Nákupy řádku Eura')
    await click('Přidat nákup')
    await type('Zaplaceno', '1000')
    await type('Množství', '40')
    await submit('Zaplaceno')
  }],
  ['an edited line', async () => {
    await click('Upravit řádek Mince')
    await type('Název', 'Jiná mince')
    await submit('Název')
  }],
  ['a deleted line', async () => {
    await click('Upravit řádek Mince')
    await click('Smazat')
  }],
  ['a new line', async () => {
    await click('Přidat řádek')
    await choose('Typ', 'BONDS')
    await type('Název', 'Dluhopis')
    await type('Částka (Kč)', '1')
    await submit('Název')
  }],
])('a late answer to %s does not take the focus from an amount', async (_, send) => {
  await open('/portfolio')
  const letGo = holdAnswers()
  await send()
  control('Fond, částka').focus()
  do await letGo()
  while (waiting.length)
  expect(document.activeElement).toBe(control('Fond, částka'))
})

const purchases = () => rows().filter((row) => row.includes(' EURza '))

test('purchases show on request, newest first, with the average price', async () => {
  await open('/portfolio')
  expect(text()).not.toContain('Průměrná')
  expect(control('Nákupy řádku Eura').getAttribute('aria-expanded')).toBe('false')

  await click('Nákupy řádku Eura')
  expect(control('Nákupy řádku Eura').getAttribute('aria-expanded')).toBe('true')
  expect(text()).toContain('Průměrná nákupní cena: 24,05 Kč za 1 EUR')
  expect(text()).toContain('Mimo nákupy je na řádku ještě 100,00 EUR')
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
  expect(rows()[5]).toContain('300,00 EUR')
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

  // An emptied field does not fill itself while typing, but the next rate may fill it.
  await type('Množství', '')
  expect(value('Množství')).toBe('')
  await type('Kurz', '25')
  expect(value('Množství')).toBe('80,00')

  // A number from a statement stays, whatever is typed next to it.
  await type('Množství', '79')
  await type('Zaplaceno', '2001')
  await type('Kurz', '26')
  await type('Kurz', '')
  expect(value('Množství')).toBe('79')
  await submit('Množství')
  expect(writes()).toEqual([{ date: '2027-01-15', czk: 2001, quantity: 79 }])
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

  await type('Datum', '0202-01-15')
  await type('Zaplaceno', '1000')
  await type('Kurz', '')
  await type('Množství', '0')
  await submit('Zaplaceno')
  expect(alerts()).toEqual([expect.stringContaining('Zkontrolujte rok'), expect.stringContaining('větší než 0')])

  await type('Datum', '2027-01-15')
  await type('Množství', '1.234')
  await submit('Zaplaceno')
  expect(alerts()).toEqual([expect.stringContaining('nebo 1,234')])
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

/** Another device changes the currency of a line, and this page finds out at once or not at all. */
const currencyChanges: [string, (id: string, currency: StoredLine['currency']) => Promise<void>][] = [
  ['nothing has shown', async (id, currency) => {
    stored(id)!.currency = currency
  }],
  ['another save has already shown', async (id, currency) => {
    stored(id)!.currency = currency
    await type('Fond, částka', '11000')
    await submit('Fond, částka')
  }],
]

test.each(currencyChanges)('a purchase is not saved in another currency that %s', async (_, changeElsewhere) => {
  api.store.lines.push(structuredClone(plainEuro))
  await open('/portfolio')
  await click('Nákupy řádku Hotovost')
  await click('Přidat nákup')
  await type('Zaplaceno', '1000')
  await type('Množství (EUR)', '40')
  await changeElsewhere('plain', 'BTC')
  await submit('Zaplaceno')
  expect(alerts()).toEqual([expect.stringContaining('Neuloženo. Řádek má mezitím jinou měnu')])
  expect(stored('plain')?.purchases).toEqual([])
  expect([value('Zaplaceno'), value('Množství (BTC)')]).toEqual(['1000', '40'])

  // Explained once is enough.
  await submit('Zaplaceno')
  expect(stored('plain')?.purchases).toMatchObject([{ czk: 1000, quantity: 40 }])
  expect(alerts()).toEqual([])
})

test.each(currencyChanges)('a purchase typed for a line that got CZK stays when %s it', async (_, changeElsewhere) => {
  await open('/portfolio')
  await click('Nákupy řádku Mince')
  await click('Přidat nákup')
  await type('Zaplaceno', '1000')
  await type('Množství (BTC)', '0,0005')
  await changeElsewhere('coin', 'CZK')
  // Such a line has no purchases, so trying again does not help.
  for (let i = 0; i < 2; i++) {
    await submit('Zaplaceno')
    expect(alerts()).toEqual([expect.stringContaining('Neuloženo. Řádek je mezitím v Kč')])
    expect([value('Zaplaceno'), value('Množství')]).toEqual(['1000', '0,0005'])
  }
  expect(stored('coin')?.purchases).toEqual([])

  await click('Nákupy řádku Mince')
  expect(confirm).toHaveBeenCalledTimes(1)
  expect(text()).not.toContain('Nákupy řádku Mince')
})

test('a purchase typed after the currency has changed is saved at the first press, even in a form opened before', async () => {
  api.store.lines.push(structuredClone(plainEuro))
  await open('/portfolio')
  await click('Nákupy řádku Hotovost')
  await click('Přidat nákup')
  stored('plain')!.currency = 'BTC'
  await comeBack()
  await type('Zaplaceno', '1000')
  await type('Množství (BTC)', '0,0005')
  await submit('Zaplaceno')
  expect(alerts()).toEqual([])
  expect(stored('plain')?.purchases).toMatchObject([{ czk: 1000, quantity: 0.0005 }])
})

test('a purchase is not stuck when the currency goes to CZK and back', async () => {
  await open('/portfolio')
  await click('Nákupy řádku Mince')
  await click('Přidat nákup')
  await type('Zaplaceno', '1000')
  await type('Množství (BTC)', '0,0005')
  stored('coin')!.currency = 'CZK'
  await type('Fond, částka', '11000')
  await submit('Fond, částka')
  expect(value('Množství (Kč)')).toBe('0,0005')

  stored('coin')!.currency = 'BTC'
  await submit('Zaplaceno')
  expect(alerts()).toEqual([expect.stringContaining('jinou měnu')])
  expect(value('Množství (BTC)')).toBe('0,0005')
  await submit('Zaplaceno')
  expect(stored('coin')?.purchases).toMatchObject([{ czk: 1000, quantity: 0.0005 }])
  expect(alerts()).toEqual([])
})

test.each([
  ['typed before the change is refused, even when the price is typed after it', ['Množství', 'Zaplaceno'], 1],
  ['typed after the change is saved, even when the price was typed before it', ['Zaplaceno', 'Množství'], 0],
  ['suggested from a rate typed before the change is refused', ['Kurz', 'Zaplaceno'], 1],
])('a quantity %s', async (_, [first, second], refusals) => {
  api.store.lines.push(structuredClone(plainEuro))
  await open('/portfolio')
  await click('Nákupy řádku Hotovost')
  await click('Přidat nákup')
  await type(first, '40')
  stored('plain')!.currency = 'BTC'
  await type('Fond, částka', '11000')
  await submit('Fond, částka')
  await type(second, '40')
  await submit('Zaplaceno')
  expect(alerts()).toHaveLength(refusals)
  expect(stored('plain')?.purchases).toHaveLength(1 - refusals)
})

test.each([
  ['the pencil', async () => {}, '✎'],
  ['its open form', () => click('Upravit řádek Mince'), 'Uložit'],
])('closing the purchases of a line that got CZK gives the focus to %s', async (_, prepare, button) => {
  await open('/portfolio')
  await prepare()
  await click('Nákupy řádku Mince')
  stored('coin')!.currency = 'CZK'
  await comeBack()
  control('Nákupy řádku Mince').focus()
  await click('Nákupy řádku Mince')
  expect(text()).not.toContain('Nákupy řádku Mince')
  expect(document.activeElement?.closest('li')?.id).toBe('coin')
  expect(document.activeElement?.textContent).toBe(button)
})

test('open purchases go away when the line is changed to CZK here', async () => {
  await open('/portfolio')
  await click('Nákupy řádku Mince')
  await click('Upravit řádek Mince')
  await click('CZK')
  await submit('Název')
  expect(stored('coin')?.currency).toBe('CZK')
  expect(text()).not.toContain('Nákupy řádku Mince')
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
  expect(rows()[5]).toContain('179,00 EUR')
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
