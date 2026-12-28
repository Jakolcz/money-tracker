// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App.tsx'
import { stubApi } from './stubApi.ts'

vi.mock('@clerk/react', () => ({
  getToken: async () => 'test-token',
  ClerkLoading: () => null,
  ClerkFailed: () => null,
  Show: ({ when, children }: { when: string; children: React.ReactNode }) => (when === 'signed-in' ? children : null),
  SignIn: () => null,
  Waitlist: () => null,
  UserButton: () => null,
}))

const line = { weekly: false, paid: false, note: null }
const salary = { ...line, id: 'salary', name: 'Výplata', amount: 10000 }
const rent = { ...line, id: 'rent', name: 'Nájem', amount: -3000 }
const food = { ...line, id: 'food', name: 'Jídlo', amount: -200, weekly: true }

let api: ReturnType<typeof stubApi>
let root: Root
const fetchMock = vi.fn<typeof fetch>()
const confirm = vi.fn<(text?: string) => boolean>()

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.useFakeTimers({ now: new Date('2027-01-15T12:00:00Z'), toFake: ['Date'] })
  api = stubApi({ '2027-01': { weeks: 4, weeksLeft: 3, balance: 5000, items: [{ ...salary }, { ...rent }, { ...food }] } })
  vi.stubGlobal('fetch', fetchMock.mockReset().mockImplementation(api.fetch))
  vi.stubGlobal('confirm', confirm.mockReset().mockReturnValue(true))
  const container = document.createElement('div')
  document.body.replaceChildren(container)
  root = createRoot(container)
})

afterEach(async () => {
  // An answer that is never let go would block the calls of the next test.
  while (waiting.length) {
    waiting.splice(0).forEach((letGo) => letGo())
    await settle()
  }
  await act(async () => root.unmount())
})

/** Lets everything on the way arrive. */
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 5)))

async function open(path: string) {
  const router = createMemoryRouter([{ path: '*', element: <App /> }], { initialEntries: [path] })
  await act(async () => root.render(<RouterProvider router={router} />))
  await settle()
  return router
}

const text = () => document.body.textContent.replace(/\s/g, ' ')

/** Finds a control the way a screen reader names it, so a missing label fails the test. */
function control<T extends HTMLElement = HTMLInputElement>(name: string) {
  const found = Array.from(document.querySelectorAll<HTMLElement>('input, button, a')).filter((element) => {
    const label = document.querySelector(`label[for="${element.id}"]`) ?? element.closest('label') ?? element
    return (element.getAttribute('aria-label') ?? label.textContent).startsWith(name)
  })
  if (found.length !== 1) throw new Error(`${found.length} controls called ${name}`)
  return found[0] as T
}

function click(name: string) {
  return act(async () => control<HTMLElement>(name).click())
}

function type(name: string, value: string) {
  return act(async () => {
    const input = control(name)
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

/** Sends the form the way Enter does. */
async function submit(name: string) {
  await act(async () => control(name).form!.requestSubmit())
  await settle()
}

const alerts = () => Array.from(document.querySelectorAll('[role=alert]'), (alert) => alert.textContent)
const status = () => document.querySelector('[role=status]')?.textContent.replace(/\s/g, ' ')
const writes = () => fetchMock.mock.calls.filter(([, init]) => init?.method).map(([, init]) => JSON.parse(String(init?.body)))

const waiting: (() => void)[] = []

/** Holds answers back until the test lets them go one by one. */
function holdAnswers() {
  fetchMock.mockImplementation(async (url, init) => {
    const answer = await api.fetch(url, init)
    await new Promise<void>((resolve) => waiting.push(resolve))
    return answer
  })
  return async function letGo() {
    await act(async () => waiting.shift()!())
    await settle()
  }
}

test('/ shows the current month with the totals from the API', async () => {
  await open('/')

  expect(document.querySelector('h1')?.textContent).toBe('leden 2027')
  // 5000 + 10000 - 3000 - 3 × 200
  expect(status()).toBe('Po zaplacení zbude 11 400,00 Kč')
  expect(text()).toContain('Výsledek měsíce podle plánu 6 200,00 Kč')
  expect(control('Zůstatek na účtu').value.replace(/\s/g, ' ')).toBe('5 000,00')
})

test('ticking a line saves it, and the hint on an unpaid income goes away', async () => {
  await open('/')
  expect(text().match(/Až výplata dorazí, odškrtněte ji/g)).toHaveLength(1)

  await click('Výplata')
  await settle()

  expect(control('Výplata').checked).toBe(true)
  expect(status()).toContain('1 400,00 Kč')
  expect(text()).not.toContain('Až výplata dorazí')
  expect(api.budgets['2027-01'].items[0]).toEqual({ ...salary, paid: true })
})

test('quick changes are sent one after another, each on top of the answer before it', async () => {
  await open('/')
  const letGo = holdAnswers()

  await click('Výplata')
  await click('Nájem')
  await click('Zbývá týdnů: ubrat')
  await settle()
  // Shown right away, but only the first one is on its way.
  expect([control('Výplata').checked, control('Nájem').checked]).toEqual([true, true])
  expect(waiting).toHaveLength(1)

  await letGo()
  expect([control('Výplata').checked, control('Nájem').checked]).toEqual([true, true])
  await letGo()
  await letGo()

  expect([control('Výplata').checked, control('Nájem').checked]).toEqual([true, true])
  // 5000 - 2 × 200
  expect(status()).toContain('4 600,00 Kč')
})

test('typing on while the balance is being saved keeps the newer text, and it can be saved too', async () => {
  await open('/')
  const letGo = holdAnswers()

  await type('Zůstatek na účtu', '6000')
  await click('Uložit')
  await type('Zůstatek na účtu', '7 000,50')
  await click('Zbývá týdnů: ubrat')
  await letGo()
  expect(control('Zůstatek na účtu').value).toBe('7 000,50')
  await letGo()
  await click('Uložit')
  await settle()
  await letGo()

  expect(writes()).toEqual([
    { weeks: 4, weeksLeft: 3, balance: 6000 },
    { weeks: 4, weeksLeft: 2, balance: 6000 },
    { weeks: 4, weeksLeft: 2, balance: 7000.5 },
  ])
  expect(text()).not.toContain('Zatím neuloženo')
})

test('an empty balance is saved as unknown, and nothing is said about what will be left', async () => {
  await open('/')
  await type('Zůstatek na účtu', '')
  await click('Uložit')
  await settle()

  expect(writes()).toEqual([{ weeks: 4, weeksLeft: 3, balance: null }])
  expect(status()).toBe('Po zaplacení zbude doplňte zůstatek')
})

test('fewer weeks in the month never leave more weeks to come than there are', async () => {
  await open('/')
  await click('Týdnů v měsíci: ubrat')
  await click('Týdnů v měsíci: ubrat')
  await settle()

  expect(writes().at(-1)).toEqual({ weeks: 2, weeksLeft: 2, balance: 5000 })
  expect(alerts()).toEqual([])
})

test.each([
  ['the server is stopped', () => Promise.reject(new TypeError('Failed to fetch')), 'Neuloženo. Server neodpovídá'],
  ['the server fails', () => Promise.resolve(new Response(null, { status: 500 })), 'Neuloženo. Server vrátil chybu 500'],
])('when %s, the forms keep what was typed, say why, and can be sent again', async (_, failure, message) => {
  await open('/')
  await type('Zůstatek na účtu', '6000')
  await click('Upravit řádek Nájem')
  await type('Název', 'Nájem a energie')
  await type('Částka', '-3 500,50')
  await type('Poznámka', 'do patnáctého')
  fetchMock.mockImplementation(failure)

  await submit('Zůstatek na účtu')
  await submit('Název')

  const typed = () => ['Zůstatek na účtu', 'Název', 'Částka', 'Poznámka'].map((name) => control(name).value)
  expect(typed()).toEqual(['6000', 'Nájem a energie', '-3 500,50', 'do patnáctého'])
  expect(alerts()).toEqual([expect.stringContaining(message), expect.stringContaining(message)])
  expect(status()).toContain('11 400,00 Kč')

  fetchMock.mockImplementation(api.fetch)
  await submit('Název')
  await submit('Zůstatek na účtu')
  expect(alerts()).toEqual([])
  expect(api.budgets['2027-01']).toMatchObject({
    balance: 6000,
    items: [salary, { ...rent, name: 'Nájem a energie', amount: -3500.5, note: 'do patnáctého' }, food],
  })
  // 6000 + 10000 - 3500.50 - 3 × 200
  expect(status()).toContain('11 899,50 Kč')
})

test('a tick that was not saved goes back, says so, and does not stop the next one', async () => {
  await open('/')
  fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))

  await click('Výplata')
  await click('Nájem')
  await settle()

  expect([control('Výplata').checked, control('Nájem').checked]).toEqual([false, true])
  expect(alerts()).toEqual([expect.stringContaining('Neuloženo')])
})

test('an amount or a name that makes no sense is explained and not sent', async () => {
  await open('/')
  await type('Zůstatek na účtu', '12 34')
  await submit('Zůstatek na účtu')
  await click('Přidat řádek')
  await type('Částka', '1,234')
  await submit('Název')

  expect(alerts()).toEqual([
    expect.stringContaining('jako číslo'),
    expect.stringContaining('Napište název'),
    expect.stringContaining('dvě desetinná místa'),
  ])
  expect(document.activeElement).toBe(control('Název'))
  expect(control('Částka').value).toBe('1,234')
  expect(writes()).toEqual([])
})

test('lines are added one after another, with the focus ready for the next one', async () => {
  await open('/')
  await click('Přidat řádek')
  await type('Název', ' Spoření ')
  await type('Částka', '100')
  await click('Změnit znaménko: Částka')
  await click('Platí se každý týden')
  await submit('Název')

  expect(writes()).toEqual([{ name: 'Spoření', amount: -100, weekly: true, note: null, paid: false }])
  expect(control('Název').value).toBe('')
  expect(document.activeElement).toBe(control('Název'))

  await click('Zavřít')
  expect(document.activeElement).toBe(control('Přidat řádek'))
})

test('editing a paid line leaves it paid, and the focus returns to its button', async () => {
  api.budgets['2027-01'].items[1].paid = true
  await open('/')
  await click('Upravit řádek Nájem')
  await type('Částka', '-3100')
  await submit('Částka')

  expect(api.budgets['2027-01'].items[1]).toEqual({ ...rent, amount: -3100, paid: true })
  expect(document.activeElement).toBe(control('Upravit řádek Nájem'))
})

test('a line is deleted only after a confirmation', async () => {
  confirm.mockReturnValue(false)
  await open('/')
  await click('Upravit řádek Nájem')
  await click('Smazat')
  await settle()
  expect(confirm.mock.calls[0][0]).toContain('Nájem')
  expect(api.budgets['2027-01'].items).toHaveLength(3)

  confirm.mockReturnValue(true)
  await click('Smazat')
  await settle()
  expect(api.budgets['2027-01'].items).toEqual([salary, food])
  expect(text()).not.toContain('Nájem')
})

test('leaving with something unsaved asks first', async () => {
  confirm.mockReturnValue(false)
  const router = await open('/')
  await type('Zůstatek na účtu', '6000')

  await click('Další měsíc')
  await settle()
  expect(router.state.location.pathname).toBe('/')
  expect(control('Zůstatek na účtu').value).toBe('6000')

  confirm.mockReturnValue(true)
  await click('Další měsíc')
  await settle()
  expect(router.state.location.pathname).toBe('/rozpocet/2027-02')

  await click('Předchozí měsíc')
  await settle()
  expect(confirm).toHaveBeenCalledTimes(2)
})

test('a past month opens from the link and can still be changed', async () => {
  api.budgets['2026-12'] = { weeks: 4, weeksLeft: 0, balance: 1000, items: [{ ...rent, id: 'old-rent' }] }
  await open('/')
  await click('Předchozí měsíc')
  await settle()
  expect(document.querySelector('h1')?.textContent).toBe('prosinec 2026')
  expect(status()).toContain('-2 000,00 Kč')

  await click('Nájem')
  await settle()
  expect(status()).toContain('1 000,00 Kč')
  expect(api.budgets['2026-12'].items[0].paid).toBe(true)
  expect(api.budgets['2027-01'].items[1].paid).toBe(false)
})

test('a new user gets from nothing to a first month', async () => {
  delete api.budgets['2027-01']
  const router = await open('/')

  await click('Vyplnit šablonu')
  await settle()
  expect(router.state.location.pathname).toBe('/rozpocet/sablona')
  expect(text()).toContain('Šablona je prázdná')
  expect(text()).not.toContain('Zůstatek')

  await click('Týdnů v měsíci: přidat')
  await click('Přidat řádek')
  await type('Název', 'Jídlo')
  await type('Částka', '-200')
  await click('Platí se každý týden')
  await submit('Název')
  expect(text()).toContain('Výsledek měsíce podle plánu -1 000,00 Kč')
  expect(document.querySelectorAll('li input[type=checkbox]')).toHaveLength(0)

  await click('Přejít na aktuální měsíc')
  await settle()
  await click('Založit z šablony')
  await settle()
  expect(control('Jídlo').checked).toBe(false)
  expect(api.budgets['2027-01']).toMatchObject({ weeks: 5, weeksLeft: 5, balance: null })
  expect(alerts()).toEqual([])
})

test('a month that was created elsewhere in the meantime just opens', async () => {
  api.budgets.template.items.push({ ...rent, id: 'template-rent' })
  await open('/rozpocet/2027-02')
  await api.fetch('https://api.test/api/budgets/2027-02', { method: 'POST' })
  await click('Založit z šablony')
  await settle()

  expect(control('Nájem').checked).toBe(false)
  expect(alerts()).toEqual([])
})

test('a month without lines says so', async () => {
  api.budgets['2027-01'].items = []
  await open('/')
  expect(text()).toContain('není žádný řádek')
})

test('a failed load is explained and can be tried again', async () => {
  fetchMock.mockResolvedValue(new Response(null, { status: 503 }))
  await open('/')
  expect(alerts()).toEqual([expect.stringContaining('chybu 503')])
  expect(text()).not.toContain('Založit')

  fetchMock.mockImplementation(api.fetch)
  await click('Zkusit znovu')
  await settle()
  expect(control('Nájem').checked).toBe(false)
})

test('an address that is not a month leads to the current one', async () => {
  const router = await open('/rozpocet/2027-13')
  expect(router.state.location.pathname).toBe('/')
})
