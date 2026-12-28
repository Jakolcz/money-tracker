// @vitest-environment happy-dom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from '../App.tsx'
import { hasUnsaved } from '../editing/unsaved.ts'
import { stubApi } from './stubApi.ts'

vi.mock('@clerk/react', () => ({
  getToken: async () => 'test-token',
  ClerkLoading: () => null,
  ClerkFailed: () => null,
  Show: ({ when, children }: { when: string; children: React.ReactNode }) => (when === 'signed-in' ? children : null),
  UserButton: () => null,
  SignIn: () => null,
  Waitlist: () => null,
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
  expect(text().match(/Až peníze přijdou, zaškrtněte řádek/g)).toHaveLength(1)

  await click('Přijato: Výplata')
  await settle()

  expect(control('Přijato: Výplata').checked).toBe(true)
  expect(status()).toContain('1 400,00 Kč')
  expect(text()).not.toContain('Až peníze přijdou')
  expect(api.budgets['2027-01'].items[0]).toEqual({ ...salary, paid: true })
})

test('quick changes are sent one after another, each on top of the answer before it', async () => {
  await open('/')
  const letGo = holdAnswers()

  await click('Přijato: Výplata')
  await click('Zaplaceno: Nájem')
  await click('Zbývá týdnů: ubrat')
  await settle()
  // Shown right away, but only the first one is on its way.
  expect([control('Přijato: Výplata').checked, control('Zaplaceno: Nájem').checked]).toEqual([true, true])
  expect(waiting).toHaveLength(1)

  await letGo()
  expect([control('Přijato: Výplata').checked, control('Zaplaceno: Nájem').checked]).toEqual([true, true])
  await letGo()
  await letGo()

  expect([control('Přijato: Výplata').checked, control('Zaplaceno: Nájem').checked]).toEqual([true, true])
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
  await type('Částka', '3 500,50')
  await type('Poznámka', 'do patnáctého')
  fetchMock.mockImplementation(failure)

  await submit('Zůstatek na účtu')
  await submit('Název')

  const typed = () => ['Zůstatek na účtu', 'Název', 'Částka', 'Poznámka'].map((name) => control(name).value)
  expect(typed()).toEqual(['6000', 'Nájem a energie', '3 500,50', 'do patnáctého'])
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

  await click('Přijato: Výplata')
  await click('Zaplaceno: Nájem')
  await settle()

  expect([control('Přijato: Výplata').checked, control('Zaplaceno: Nájem').checked]).toEqual([false, true])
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
  await type('Částka', '3100')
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
  expect(document.activeElement?.tagName).toBe('H2')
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

  await click('Zaplaceno: Nájem')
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
  await type('Částka', '200')
  await click('Platí se každý týden')
  await submit('Název')
  expect(text()).toContain('Výsledek měsíce podle plánu -1 000,00 Kč')
  expect(document.querySelectorAll('li input[type=checkbox]')).toHaveLength(0)

  await click('Přejít na aktuální měsíc')
  await settle()
  await click('Založit z šablony')
  await settle()
  expect(control('Zaplaceno: Jídlo').checked).toBe(false)
  expect(api.budgets['2027-01']).toMatchObject({ weeks: 5, weeksLeft: 5, balance: null })
  expect(alerts()).toEqual([])
})

test('a month that was created elsewhere in the meantime just opens', async () => {
  api.budgets.template.items.push({ ...rent, id: 'template-rent' })
  await open('/rozpocet/2027-02')
  await api.fetch('https://api.test/api/budgets/2027-02', { method: 'POST' })
  await click('Založit z šablony')
  await settle()

  expect(control('Zaplaceno: Nájem').checked).toBe(false)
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
  expect(control('Zaplaceno: Nájem').checked).toBe(false)
})

test('an address that is not a month leads to the current one', async () => {
  const router = await open('/rozpocet/2027-13')
  expect(router.state.location.pathname).toBe('/')
})

test('typing over an expense keeps it an expense, and an income is chosen, not typed', async () => {
  await open('/')
  await click('Upravit řádek Nájem')
  expect(control('Částka').value.replace(/\s/g, ' ')).toBe('3 000,00')
  expect([control('Výdaj').checked, control('Příjem').checked]).toEqual([true, false])
  await type('Částka', '3100')
  await submit('Částka')
  expect(api.budgets['2027-01'].items[1].amount).toBe(-3100)

  await click('Přidat řádek')
  expect(control('Výdaj').checked).toBe(true)
  await type('Název', 'Dárek')
  await type('Částka', '700')
  await click('Příjem')
  await submit('Název')
  expect(api.budgets['2027-01'].items.at(-1)).toMatchObject({ name: 'Dárek', amount: 700 })
})

test.each(['-600', '−600', ' - 1 600,00 Kč'])('a minus in %j is refused, whatever is chosen', async (amount) => {
  await open('/')
  await click('Upravit řádek Nájem')
  await type('Částka', amount)
  for (const kind of ['Výdaj', 'Příjem']) {
    await click(kind)
    await submit('Částka')
    expect(alerts()).toEqual([expect.stringContaining('bez minusu')])
  }
  expect(control('Částka').value).toBe(amount)
  expect(writes()).toEqual([])
})

test('the balance can be negative, with a button for keyboards without a minus', async () => {
  await open('/')
  const selection = () => {
    const input = control('Zůstatek na účtu')
    input.blur()
    input.focus()
    return input.value.slice(input.selectionStart!, input.selectionEnd!)
  }
  expect(selection().replace(/\s/g, ' ')).toBe('5 000,00')

  await type('Zůstatek na účtu', '700')
  await click('Změnit znaménko')
  expect(control('Zůstatek na účtu').value).toBe('-700')
  // A minus that was just added is not typed over.
  expect(selection()).toBe('700')
  await click('Změnit znaménko')
  expect(control('Zůstatek na účtu').value).toBe('700')

  await click('Změnit znaménko')
  await submit('Zůstatek na účtu')
  expect(writes()).toEqual([{ weeks: 4, weeksLeft: 3, balance: -700 }])
})

test('a line shows what is planned and what remains, and says whether it is paid', async () => {
  api.budgets['2027-01'].items[1].paid = true
  await open('/')
  const rows = () => Array.from(document.querySelectorAll('li'), (row) => row.textContent.replace(/\s/g, ' '))
  expect(rows()).toEqual([
    expect.stringMatching(/^VýplataNepřijatoZbývá 10 000,00plán 10 000,00/),
    expect.stringMatching(/^NájemZaplacenoZbývá 0,00plán -3 000,00/),
    expect.stringMatching(/^JídloNezaplaceno · každý týdenZbývá -600,00plán -800,00/),
  ])

  await click('Upravit šablonu')
  await settle()
  await click('Přidat řádek')
  await type('Název', 'Jídlo')
  await type('Částka', '200')
  await click('Platí se každý týden')
  await submit('Název')
  expect(rows()).toEqual([expect.stringMatching(/^Jídlokaždý týdenplán -800,00/)])
})

test('the bar says when the total does not count with the balance on the account', async () => {
  await open('/')
  const note = () => document.querySelectorAll('[role=status]')[1].textContent
  expect(note()).toBe('')

  await click('Zaplaceno: Nájem')
  await settle()
  expect(note()).toBe('Zkontrolujte i zůstatek na účtu')
  await click('Zkontrolujte i zůstatek')
  expect(document.activeElement).toBe(control('Zůstatek na účtu'))

  await type('Zůstatek na účtu', '2000')
  expect(note()).toBe('Nový zůstatek zatím není uložený.')
  await submit('Zůstatek na účtu')
  expect(note()).toBe('')

  // The balance may already be right. Saying so sends nothing, because the number here may be an old one.
  await click('Přijato: Výplata')
  await settle()
  expect(note()).toBe('Zkontrolujte i zůstatek na účtu')
  const sent = writes().length
  await submit('Zůstatek na účtu')
  expect(note()).toBe('')
  expect(writes()).toHaveLength(sent)

  await click('Přijato: Výplata')
  await settle()
  expect(note()).toBe('')
})

test('without a balance, a tick asks for nothing more', async () => {
  api.budgets['2027-01'].balance = null
  await open('/')
  await click('Zaplaceno: Nájem')
  await settle()
  expect(document.querySelectorAll('[role=status]')[1].textContent).toBe('')
})

test('an unsaved balance can be taken back, by hand or with a button', async () => {
  await open('/')
  const saved = control('Zůstatek na účtu').value
  await type('Zůstatek na účtu', '2000')
  expect(hasUnsaved()).toBe(true)
  await type('Zůstatek na účtu', saved)
  expect(hasUnsaved()).toBe(false)

  await type('Zůstatek na účtu', 'nesmysl')
  await submit('Zůstatek na účtu')
  await click('Vrátit původní')
  expect(control('Zůstatek na účtu').value).toBe(saved)
  expect(hasUnsaved()).toBe(false)
  expect(alerts()).toEqual([])
  expect(document.activeElement).toBe(control('Uložit'))
})

test('a line form counts as unsaved until its text is back or it is saved', async () => {
  confirm.mockReturnValue(false)
  const router = await open('/')
  await click('Upravit řádek Nájem')
  expect(hasUnsaved()).toBe(false)
  await type('Název', 'Nájem a energie')
  await click('Další měsíc')
  await settle()
  expect(router.state.location.pathname).toBe('/')
  expect(control('Název').value).toBe('Nájem a energie')

  await type('Název', 'Nájem')
  expect(hasUnsaved()).toBe(false)
  await type('Název', 'Bydlení')
  await submit('Název')
  expect(hasUnsaved()).toBe(false)
})

test('closing a new line that is filled in asks first', async () => {
  confirm.mockReturnValue(false)
  await open('/')
  await click('Přidat řádek')
  await type('Název', 'Dárek')
  await click('Zavřít')
  expect(control('Název').value).toBe('Dárek')

  confirm.mockReturnValue(true)
  await click('Zavřít')
  await click('Přidat řádek')
  expect(control('Název').value).toBe('')
  await click('Zavřít')
  expect(confirm).toHaveBeenCalledTimes(2)
})

test('leaving or closing the page while a tick is on its way asks first', async () => {
  confirm.mockReturnValue(false)
  const router = await open('/')
  const wouldAsk = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }))
  expect(wouldAsk()).toBe(false)
  const letGo = holdAnswers()

  await click('Zaplaceno: Nájem')
  await settle()
  expect(wouldAsk()).toBe(true)
  await click('Další měsíc')
  expect(router.state.location.pathname).toBe('/')

  await letGo()
  expect(wouldAsk()).toBe(false)
  await type('Zůstatek na účtu', '1')
  expect(wouldAsk()).toBe(true)
})

test('an expired sign-in is named and keeps what was typed', async () => {
  await open('/')
  await type('Zůstatek na účtu', '6000')
  fetchMock.mockResolvedValue(new Response(null, { status: 401 }))
  await submit('Zůstatek na účtu')

  expect(alerts()).toEqual([expect.stringContaining('Přihlášení vypršelo')])
  expect(control('Zůstatek na účtu').value).toBe('6000')
})

test('leaving unsaved text on purpose drops it', async () => {
  await open('/')
  await type('Zůstatek na účtu', '6000')
  await click('Další měsíc')
  await settle()
  await click('Předchozí měsíc')
  await settle()
  expect(control('Zůstatek na účtu').value.replace(/\s/g, ' ')).toBe('5 000,00')
})

/** The user switches back to the tab. */
async function comeBack() {
  await act(async () => document.dispatchEvent(new Event('visibilitychange')))
  await settle()
}

test('coming back to the page shows what changed on another device', async () => {
  await open('/')
  api.budgets['2027-01'].balance = 1000
  api.budgets['2027-01'].items[1].paid = true
  await comeBack()

  expect(control('Zaplaceno: Nájem').checked).toBe(true)
  expect(status()).toContain('10 400,00 Kč')
})

test.each(['/', '/rozpocet/sablona'])('when %s cannot be loaded again, a note says so and tries once more', async (path) => {
  const note = 'Možná není aktuální'
  await open(path)
  fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
  await comeBack()
  expect(text()).toContain(note)
  await click(note)
  await settle()
  expect(text()).toContain(note)

  fetchMock.mockImplementation(api.fetch)
  api.budgets['2027-01'].balance = 1000
  await click(note)
  await settle()
  expect(text()).not.toContain(note)
  if (path === '/') expect(status()).toContain('7 400,00 Kč')
})

test('coming back with something unsaved keeps it, and saving does not undo the other device', async () => {
  await open('/')
  await type('Zůstatek na účtu', '6000')
  api.budgets['2027-01'].weeksLeft = 0
  const loads = fetchMock.mock.calls.length
  await comeBack()
  expect(fetchMock).toHaveBeenCalledTimes(loads)
  expect(control('Zůstatek na účtu').value).toBe('6000')

  await submit('Zůstatek na účtu')
  expect(api.budgets['2027-01']).toMatchObject({ balance: 6000, weeksLeft: 0 })
})

test('coming back in a new month opens it, but not over something unsaved', async () => {
  await open('/')
  await type('Zůstatek na účtu', '6000')
  vi.setSystemTime(new Date('2027-02-01T12:00:00Z'))
  await comeBack()
  expect(document.querySelector('h1')?.textContent).toBe('leden 2027')
  expect(control('Zůstatek na účtu').value).toBe('6000')

  await submit('Zůstatek na účtu')
  await comeBack()
  expect(document.querySelector('h1')?.textContent).toBe('únor 2027')
  expect(text()).not.toContain('Zaplaceno')
})

test('another month never shows the lines of the one before', async () => {
  await open('/')
  holdAnswers()
  await click('Další měsíc')
  expect(text()).toContain('Načítám')
  expect(text()).not.toContain('Nájem')
})

test('an edit sent after a tick of the same line keeps the tick', async () => {
  await open('/')
  const letGo = holdAnswers()
  await click('Zaplaceno: Nájem')
  await click('Upravit řádek Nájem')
  await type('Částka', '3100')
  await submit('Částka')
  await letGo()
  await letGo()

  expect(api.budgets['2027-01'].items[1]).toEqual({ ...rent, amount: -3100, paid: true })
})

test('quick steps count from the number on the screen and stay within the month', async () => {
  await open('/')
  const letGo = holdAnswers()
  await click('Týdnů v měsíci: ubrat')
  await click('Týdnů v měsíci: ubrat')
  await click('Zbývá týdnů: přidat')
  await letGo()
  await letGo()
  await letGo()

  expect(writes()).toEqual([
    { weeks: 3, weeksLeft: 3, balance: 5000 },
    { weeks: 2, weeksLeft: 2, balance: 5000 },
    { weeks: 2, weeksLeft: 2, balance: 5000 },
  ])
  expect(alerts()).toEqual([])
})

test('sending a new line twice quickly adds it once', async () => {
  await open('/')
  await click('Přidat řádek')
  await type('Název', 'Dárek')
  await type('Částka', '700')
  const letGo = holdAnswers()
  await submit('Název')
  await submit('Název')
  await letGo()
  expect(writes()).toHaveLength(1)
})

/** Lets the server do every write, but not its answer through. */
function loseAnswers(failure: () => Promise<Response>) {
  fetchMock.mockImplementation(async (url, init) => {
    const answer = await api.fetch(url, init)
    return init?.method ? failure() : answer
  })
}

test.each([
  ['no answer', () => Promise.reject(new TypeError('Failed to fetch'))],
  ['an unreadable answer', async () => new Response('<html>')],
  ['a 502 from the proxy', async () => new Response(null, { status: 502 })],
])('after %s to a new line, the list is loaded and nobody is told it was not saved', async (_, failure) => {
  await open('/')
  await click('Přidat řádek')
  await type('Název', 'Dárek')
  await type('Částka', '700')
  loseAnswers(failure)
  await submit('Název')

  expect(alerts()).toEqual([expect.stringContaining('Není jisté')])
  expect(alerts()[0]).not.toContain('Neuloženo')
  expect(control('Zaplaceno: Dárek').checked).toBe(false)
  expect(control('Název').value).toBe('Dárek')
})

test('a new line whose list could not be loaded is not sent again before the list is there', async () => {
  await open('/')
  await click('Přidat řádek')
  await type('Název', 'Dárek')
  await type('Částka', '700')
  fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
  await submit('Název')
  expect(alerts()).toEqual([expect.stringContaining('není jisté')])

  fetchMock.mockReset().mockImplementation(api.fetch)
  await submit('Název')
  expect(writes()).toEqual([])
  expect(alerts()).toEqual([expect.stringContaining('Seznam je teď načtený znovu')])

  await submit('Název')
  expect(writes()).toHaveLength(1)
  expect(alerts()).toEqual([])
})

test('ticking a line that was deleted elsewhere takes it off the list and says why', async () => {
  await open('/')
  api.budgets['2027-01'].items.splice(1, 1)
  await click('Zaplaceno: Nájem')
  await settle()

  expect(document.querySelectorAll('li')).toHaveLength(2)
  expect(alerts()).toEqual([expect.stringContaining('Řádek „Nájem“ už na serveru není')])
  expect(document.activeElement?.tagName).toBe('H2')
})

test('an edit of a line that was deleted elsewhere keeps the text until the form is closed', async () => {
  await open('/')
  await click('Upravit řádek Nájem')
  await type('Částka', '3100')
  api.budgets['2027-01'].items.splice(1, 1)
  await submit('Částka')
  expect(alerts()).toEqual([expect.stringContaining('Na serveru už to není')])
  expect(control('Částka').value).toBe('3100')

  await click('Zrušit')
  await settle()
  expect(document.querySelectorAll('li')).toHaveLength(2)
})

test('an edited income stays an income', async () => {
  await open('/')
  await click('Upravit řádek Výplata')
  expect(control('Příjem').checked).toBe(true)
  await type('Částka', '11000')
  await submit('Částka')
  expect(api.budgets['2027-01'].items[0].amount).toBe(11000)
})

test('a line planned as 0 does not say what it is, so another amount needs a choice', async () => {
  api.budgets['2027-01'].items[0].amount = 0
  await open('/')
  await click('Upravit řádek Výplata')
  expect([control('Výdaj').checked, control('Příjem').checked]).toEqual([false, false])
  await type('Částka', '5000')
  await submit('Částka')
  expect(alerts()).toEqual([expect.stringContaining('Vyberte výdaj, nebo příjem')])
  expect(document.activeElement).toBe(control('Výdaj'))
  expect(writes()).toEqual([])

  await click('Příjem')
  await submit('Částka')
  expect(api.budgets['2027-01'].items[0].amount).toBe(5000)
})

test('a line planned as 0 can be renamed without a choice', async () => {
  api.budgets['2027-01'].items[0].amount = 0
  await open('/')
  await click('Upravit řádek Výplata')
  await type('Název', 'Prémie')
  await submit('Název')
  expect(api.budgets['2027-01'].items[0]).toMatchObject({ name: 'Prémie', amount: 0 })
})

test('an edit sends only what was changed, over what another device has saved', async () => {
  await open('/')
  await click('Upravit řádek Nájem')
  await type('Poznámka', 'do patnáctého')
  Object.assign(api.budgets['2027-01'].items[1], { name: 'Bydlení', amount: -9000, weekly: true })
  await comeBack()
  expect(control('Poznámka').value).toBe('do patnáctého')
  await submit('Poznámka')

  expect(api.budgets['2027-01'].items[1]).toEqual({
    ...rent, name: 'Bydlení', amount: -9000, weekly: true, note: 'do patnáctého',
  })
})

test('text that was typed and taken back leaves nothing behind', async () => {
  await open('/')
  const saved = control('Zůstatek na účtu').value
  await type('Zůstatek na účtu', '6')
  await type('Zůstatek na účtu', saved)
  await click('Upravit řádek Nájem')
  await type('Název', 'Nájemx')
  await type('Název', 'Nájem')
  api.budgets['2027-01'].balance = 1000
  api.budgets['2027-01'].items[1].name = 'Bydlení'
  await comeBack()

  expect(control('Zůstatek na účtu').value.replace(/\s/g, ' ')).toBe('1 000,00')
  expect(control('Název').value).toBe('Bydlení')
})

test('a tick or a step that was saved without an answer loses its error once that is known', async () => {
  await open('/')
  loseAnswers(() => Promise.reject(new TypeError('Failed to fetch')))
  await click('Zaplaceno: Nájem')
  await settle()
  expect(control('Zaplaceno: Nájem').checked).toBe(false)
  expect(alerts()).toHaveLength(1)

  // This save loads the budget first, which settles the tick, and then loses its own answer.
  await click('Zbývá týdnů: ubrat')
  await settle()
  expect(control('Zaplaceno: Nájem').checked).toBe(true)
  expect(alerts()).toHaveLength(1)

  await comeBack()
  expect(control('Zaplaceno: Nájem').checked).toBe(true)
  expect(document.querySelector('output')?.textContent).toBe('2')
  expect(alerts()).toEqual([])
})

test('after a lost answer, the next save starts from what the server has', async () => {
  await open('/')
  loseAnswers(() => Promise.reject(new TypeError('Failed to fetch')))
  await click('Zbývá týdnů: ubrat')
  await settle()
  fetchMock.mockReset().mockImplementation(api.fetch)
  await type('Zůstatek na účtu', '6000')
  await submit('Zůstatek na účtu')
  expect(writes()).toEqual([{ weeks: 4, weeksLeft: 2, balance: 6000 }])

  // Once is enough.
  const calls = fetchMock.mock.calls.length
  await click('Zaplaceno: Nájem')
  await settle()
  expect(fetchMock).toHaveBeenCalledTimes(calls + 1)
})

test('a form whose line was deleted elsewhere does not go away silently', async () => {
  await open('/')
  await click('Upravit řádek Nájem')
  await type('Název', 'Bydlení')
  await click('Zaplaceno: Jídlo')
  await settle()
  expect(control('Název').value).toBe('Bydlení')

  api.budgets['2027-01'].items.splice(1, 1)
  await click('Přijato: Výplata')
  await settle()
  expect(document.querySelectorAll('form[aria-label]')).toHaveLength(0)
  expect(alerts()).toEqual([expect.stringContaining('Řádek „Nájem“ už na serveru není')])
})

test('deleting a line or leaving with an open form says nothing about a lost line', async () => {
  await open('/')
  await click('Upravit řádek Nájem')
  await click('Smazat')
  await settle()
  expect(alerts()).toEqual([])

  await click('Upravit řádek Jídlo')
  const calls = fetchMock.mock.calls.length
  await click('Upravit šablonu')
  await settle()
  expect(fetchMock.mock.calls.slice(calls).map(([url]) => url)).toEqual([expect.stringContaining('/template')])
})
