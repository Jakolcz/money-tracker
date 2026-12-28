// @vitest-environment happy-dom
import { act, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { hasUnsaved } from '../editing/unsaved.ts'
import { stubApi as stubPortfolio, type StoredLine } from '../portfolio/stubApi.ts'
import {
  alerts, click, comeBack, confirm, control, endScreen, fetchMock, holdAnswers, loseAnswers, open, settle, startScreen,
  status, submit, text, type, waiting, writes,
} from '../testScreen.tsx'
import type { History } from './api.ts'
import { stubApi, type StoredSnapshot } from './stubApi.ts'

vi.mock('@clerk/react', () => ({
  getToken: async () => 'test-token',
  ClerkLoading: () => null,
  ClerkFailed: () => null,
  Show: ({ when, children }: { when: string; children: ReactNode }) => (when === 'signed-in' ? children : null),
  UserButton: () => null,
  SignIn: () => null,
  Waitlist: () => null,
}))

/** What the chart library was given last. It cannot draw here, because nothing in happy-dom has a size. */
const chart = vi.hoisted(() => ({ loaded: false, props: {} as Record<string, Record<string, unknown>> }))
vi.mock('recharts', () => {
  chart.loaded = true
  const part = (name: string) => (props: { children?: ReactNode }) => {
    chart.props[name] = props
    return props.children
  }
  return Object.fromEntries(
    ['CartesianGrid', 'Line', 'LineChart', 'ReferenceLine', 'Tooltip', 'XAxis', 'YAxis'].map((name) => [name, part(name)]),
  )
})

const line = { currency: 'CZK' as const, note: null, purchases: [] }
const lines: StoredLine[] = [
  { ...line, id: 'fund', type: 'STOCKS', name: 'Fond', amount: 80000 },
  { ...line, id: 'cash', type: 'CASH', name: 'Hotovost', amount: 30000 },
]
/** The example from the contract without its newest row, moved to today being 2027-01-15. */
const example: StoredSnapshot[] = [
  { date: '2026-12-18', total: 100000, types: [] },
  { date: '2026-10-19', total: 80000, types: [{ type: 'STOCKS', total: 50000 }, { type: 'CASH', total: 30000 }] },
]

let portfolio: ReturnType<typeof stubPortfolio>
let api: ReturnType<typeof stubApi>
const both = {
  fetch: ((url, init) => (/portfolio|purchases/.test(String(url)) ? portfolio : api).fetch(url, init)) as typeof fetch,
}

const stored = (date: string) => api.store.snapshots.find((snapshot) => snapshot.date === date)
const rows = () => Array.from(document.querySelectorAll('ul > li'), (row) => row.textContent.replace(/\s/g, ' '))
const statuses = () => Array.from(document.querySelectorAll('[role=status]'), (each) => each.textContent.replace(/\s/g, ' '))
const total = () => document.querySelector('[role=status]')
const value = (name: string) => control(name).value.replace(/\s/g, ' ')
const calls = () =>
  fetchMock.mock.calls.map(([url, init]) => `${init?.method ?? 'GET'} ${new URL(String(url)).pathname}`)

beforeEach(() => {
  chart.props = {}
  portfolio = stubPortfolio({ lines: structuredClone(lines), rates: [] })
  api = stubApi({ snapshots: structuredClone(example), goal: null, portfolio: () => portfolio.answer() })
  startScreen(both)
})

afterEach(endScreen)

// The first test, because a library stays loaded for the rest of the file.
test('only this screen downloads the chart library', async () => {
  const router = await open('/')
  await click('Portfolio')
  await settle()
  expect(status()).toBe('Celkem 110 000,00 Kč')
  await click('Uložit dnešní stav')
  await settle()
  expect(chart.loaded).toBe(false)

  await act(() => router.navigate('/vyvoj'))
  await vi.waitFor(() => expect(chart.loaded).toBe(true))
})

test('the stub answers the example from the contract', async () => {
  vi.setSystemTime('2026-12-28T12:00:00Z')
  api.store.snapshots = [
    { date: '2026-10-01', total: 80000, types: [] },
    { date: '2026-11-30', total: 100000, types: [] },
  ]
  api.store.goal = { amount: 200000, targetDate: '2027-12-31' }
  const response = await api.fetch('https://api.test/api/snapshots/today', { method: 'PUT' })
  expect(await response.json()).toEqual({
    snapshots: [
      { date: '2026-12-28', total: 110000, change: 10000, changePercent: 10,
        types: [{ type: 'STOCKS', total: 80000 }, { type: 'CASH', total: 30000 }] },
      { date: '2026-11-30', total: 100000, change: 20000, changePercent: 25, types: [] },
      { date: '2026-10-01', total: 80000, change: null, changePercent: null, types: [] },
    ],
    summary: { firstDate: '2026-10-01', days: 88, gain: 30000, growthPercent: 37.5 },
    goal: { amount: 200000, targetDate: '2027-12-31', progressPercent: 55, missing: 90000, daysLeft: 368 },
  })
})

test('the summary says how much there is, how it changed, and how far the goal is', async () => {
  api.store.goal = { amount: 200000, targetDate: '2027-01-25' }
  await open('/vyvoj')
  expect(statuses().slice(0, 2)).toEqual([
    'Celkem k 18. 12. 2026 100 000,00 Kč',
    'Od 19. 10. 2026 přibylo 20 000,00 Kč (+25,00 %)',
  ])
  // The growth ends with the last snapshot, the days go on until today.
  expect(text()).toContain('Od 19. 10. 2026 do 18. 12. 2026 přibylo 20 000,00 Kč (+25,00 %). Historie začala před 88 dny.')
  expect(text()).toContain('Cíl 200 000,00 Kč do 25. 1. 2027')
  expect(text()).toContain('Splněno 50,00 %Chybí 100 000,00 Kč, termín je za 10 dní.')
})

test('nothing is computed in the browser', async () => {
  api.store.goal = { amount: 200000, targetDate: '2027-01-25' }
  const answer: History = await (await api.fetch('https://api.test/api/history')).json()
  Object.assign(answer.snapshots[0], { total: 1, change: 2, changePercent: 3 })
  Object.assign(answer.snapshots[1].types[0], { total: 4 })
  answer.summary = { firstDate: '2020-01-01', days: 5, gain: 6, growthPercent: 7 }
  Object.assign(answer.goal!, { progressPercent: 8, missing: 9, daysLeft: 10 })
  fetchMock.mockImplementation(async () => Response.json(answer))
  await open('/vyvoj')
  await click('Podle typů k 19.')

  expect(statuses().slice(0, 2)).toEqual(['Celkem k 18. 12. 2026 1,00 Kč', 'Od 19. 10. 2026 přibylo 2,00 Kč (+3,00 %)'])
  expect(text()).toContain('Od 1. 1. 2020 do 18. 12. 2026 přibylo 6,00 Kč (+7,00 %). Historie začala před 5 dny.')
  expect(text()).toContain('8,00 %Chybí 9,00 Kč, termín je za 10 dní.')
  expect(rows()[0]).toContain('1,00 Kčpřibylo +2,00 Kč (+3,00 %)')
  expect(rows()[1]).toContain('Akcie4,00 Kč')
})

test('a loss differs by its word and sign, and no change says so', async () => {
  api.store.snapshots = [
    { date: '2027-01-10', total: 90000, types: [] },
    { date: '2027-01-05', total: 90000, types: [] },
    { date: '2027-01-01', total: 100000, types: [] },
  ]
  await open('/vyvoj')
  expect(statuses()[1]).toBe('Od 5. 1. 2027 beze změny')
  expect(text()).toContain('Od 1. 1. 2027 do 10. 1. 2027 ubylo 10 000,00 Kč (-10,00 %).')
  expect(rows()).toEqual([
    '10. 1. 2027bez typů90 000,00 Kčbeze změny✎',
    '5. 1. 2027bez typů90 000,00 Kčubylo -10 000,00 Kč (-10,00 %)✎',
    '1. 1. 2027bez typů100 000,00 Kčprvní stav✎',
  ])
})

test('a change from 0 has no percentage', async () => {
  api.store.snapshots[1].total = 0
  await open('/vyvoj')
  expect(statuses()[1]).toBe('Od 19. 10. 2026 přibylo 100 000,00 Kč')
  expect(text()).toContain('do 18. 12. 2026 přibylo 100 000,00 Kč. Historie')
})

test('one press in the portfolio saves the typed amounts, then the total, and says what changed', async () => {
  await open('/portfolio')
  await type('Fond, částka', '85000')
  await type('Hotovost, částka', '35000')
  expect(text()).toContain('Nejdřív uloží i rozepsané částky (2).')
  fetchMock.mockClear()
  await click('Uložit dnešní stav')
  await settle()

  expect(calls()).toEqual([
    // The first look at the portfolio is for what has changed elsewhere, before the answers to the amounts bring it.
    'GET /api/history', 'GET /api/portfolio', 'PUT /api/portfolio/items/fund', 'PUT /api/portfolio/items/cash',
    'GET /api/portfolio', 'PUT /api/snapshots/today',
  ])
  expect(stored('2027-01-15')).toMatchObject({ total: 120000, types: [{ total: 85000 }, { total: 35000 }] })
  expect(statuses().at(-1)).toBe('Uloženo k 15. 1. 2027: 120 000,00 KčOd 18. 12. 2026 přibylo 20 000,00 Kč (+20,00 %).')
  expect([alerts(), hasUnsaved()]).toEqual([[], false])
})

/** Runs `action` before the first call that writes, and lets it fail if `action` throws. */
function beforeFirstWrite(action: () => void) {
  let done = false
  fetchMock.mockImplementation(async (url, init) => {
    if (init?.method && !done) {
      done = true
      action()
    }
    return both.fetch(url, init)
  })
}

test('nothing is saved when one of the amounts fails', async () => {
  await open('/portfolio')
  await type('Fond, částka', '85000')
  beforeFirstWrite(() => {
    throw new TypeError('Failed to fetch')
  })
  await click('Uložit dnešní stav')
  await settle()
  expect(stored('2027-01-15')).toBeUndefined()
  expect(alerts()).toEqual([
    expect.stringContaining('Neuloženo. Server neodpovídá'),
    expect.stringContaining('Dnešní stav není uložený, protože na stránce zůstalo něco neuloženého'),
  ])

  await click('Uložit dnešní stav')
  await settle()
  expect(stored('2027-01-15')?.total).toBe(115000)
  expect(alerts()).toEqual([])
})

test('an amount that is on its way when the button is pressed counts too, also when it fails', async () => {
  await open('/portfolio')
  await type('Fond, částka', '85000')
  let fail!: (error: Error) => void
  fetchMock.mockImplementationOnce(() => new Promise((_, reject) => (fail = reject)))
  await submit('Fond, částka')
  await click('Uložit dnešní stav')
  await settle()
  expect(control('Ukládám…')).toBeTruthy()
  expect(hasUnsaved()).toBe(true)

  await act(async () => fail(new TypeError('Failed to fetch')))
  await settle()
  expect(api.store.snapshots).toHaveLength(2)
  expect(alerts()).toHaveLength(2)
})

/** A line in another currency, whose purchase can be deleted. */
const euro: StoredLine = {
  ...line, id: 'euro', type: 'CASH', name: 'Eura', currency: 'EUR', amount: 0,
  purchases: [{ id: 'bought', date: '2027-01-01', czk: 2500, quantity: 100 }],
}
const eurRate = { currency: 'EUR' as const, czk: 25, validAt: '2027-01-15T11:00:00Z' }

test.each([
  ['a purchase', async () => {
    await click('Nákupy řádku Eura')
    await click('Smazat nákup')
  }],
  ['a line', async () => {
    await click('Upravit řádek Eura')
    await click('Smazat')
  }],
])('nothing is saved when deleting %s fails after the press', async (_, remove) => {
  portfolio.store.lines.push(structuredClone(euro))
  portfolio.store.rates.push(eurRate)
  await open('/portfolio')
  let fail!: (error: Error) => void
  fetchMock.mockImplementationOnce(() => new Promise((_, reject) => (fail = reject)))
  await remove()
  await click('Uložit dnešní stav')
  await act(async () => fail(new TypeError('Failed to fetch')))
  await settle()
  expect(api.store.snapshots).toHaveLength(2)
  expect(alerts()).toContainEqual(expect.stringContaining('Dnešní stav není uložený, protože se nepovedla změna před ním.'))

  // The user has seen it, so the next press is meant as it is.
  await click('Uložit dnešní stav')
  await settle()
  expect(stored('2027-01-15')?.total).toBe(112500)
})

test('nothing is saved when a line with a typed amount is deleted elsewhere', async () => {
  await open('/portfolio')
  await type('Fond, částka', '85000')
  beforeFirstWrite(() => portfolio.store.lines.shift())
  await click('Uložit dnešní stav')
  await settle()
  expect(api.store.snapshots).toHaveLength(2)
  expect(alerts()).toEqual([
    expect.stringContaining('Na serveru už chybí „Fond“'),
    expect.stringContaining('Dnešní stav není uložený, protože se nepovedla změna před ním.'),
  ])

  await click('Uložit dnešní stav')
  await settle()
  expect(stored('2027-01-15')?.total).toBe(30000)
})

test.each([
  ['another device has changed a line', async () => {
    portfolio.store.lines[0].amount = 900000
  }, 930000],
  ['another device has changed a line, and an amount is typed', async () => {
    portfolio.store.lines[0].amount = 900000
    await type('Hotovost, částka', '35000')
  }, 930000, 935000],
  ['the answer to an amount got lost, it was taken back, and another one is typed', async () => {
    loseAnswers(() => Promise.reject(new TypeError('Failed to fetch')))
    await type('Fond, částka', '85000')
    await submit('Fond, částka')
    fetchMock.mockImplementation(both.fetch)
    await click('Vrátit původní částku: Fond')
    await type('Hotovost, částka', '35000')
  }, 115000, 120000],
  ['the answer to an amount got lost and the amount was taken back', async () => {
    loseAnswers(() => Promise.reject(new TypeError('Failed to fetch')))
    await type('Fond, částka', '85000')
    await submit('Fond, částka')
    fetchMock.mockImplementation(both.fetch)
    await click('Vrátit původní částku: Fond')
  }, 115000],
  ['there is a new rate', async () => {
    portfolio.store.lines.push(structuredClone(euro))
    portfolio.store.rates.push(eurRate)
    await comeBack()
    portfolio.store.rates = [{ ...eurRate, czk: 26 }]
  }, 112600],
])('a total that is not on the screen is shown first and saved only by another press: %s', async (_, change, newTotal, afterTyped = newTotal) => {
  await open('/portfolio')
  await change()
  const shown = status()!.replace('Celkem ', '')
  await click('Uložit dnešní stav')
  await settle()
  expect(api.store.snapshots).toHaveLength(2)
  expect(alerts().at(-1)?.replace(/\s/g, ' ')).toContain(`protože se portfolio mezitím změnilo. Předtím tu bylo ${shown}.`)
  expect(status()?.replace(/\D/g, '')).toBe(`${newTotal}00`)

  await click('Uložit dnešní stav')
  await settle()
  expect(stored('2027-01-15')?.total).toBe(afterTyped)
  expect(alerts()).toEqual([])
})

test('the same total made of other types has to be seen first, too', async () => {
  await open('/portfolio')
  portfolio.store.lines[0].amount -= 50000
  portfolio.store.lines[1].amount += 50000
  await click('Uložit dnešní stav')
  await settle()
  expect(api.store.snapshots).toHaveLength(2)
  // There is no other total to name.
  expect(alerts()).toEqual([expect.stringContaining('mezitím změnilo. Zkontrolujte')])

  await click('Uložit dnešní stav')
  await settle()
  expect(stored('2027-01-15')?.types).toEqual([{ type: 'STOCKS', total: 30000 }, { type: 'CASH', total: 80000 }])
})

test('a total that was missing before has to be seen first', async () => {
  portfolio.store.lines.push(structuredClone(euro))
  await open('/portfolio')
  expect(status()).toBe('Celkem chybí kurz EUR')
  portfolio.store.rates.push(eurRate)
  await click('Uložit dnešní stav')
  await settle()
  expect(api.store.snapshots).toHaveLength(2)
  expect(alerts()).toEqual([expect.stringContaining('mezitím změnilo. Zkontrolujte')])
  expect(status()).toBe('Celkem 112 500,00 Kč')
})

test('an expired sign-in is certainly not saved, and says so', async () => {
  await open('/vyvoj')
  loseAnswers(async () => new Response(null, { status: 401 }))
  await click('Uložit dnešní stav')
  await settle()
  expect(alerts()).toEqual([expect.stringContaining('Neuloženo. Přihlášení vypršelo.')])
})

test('a device whose clock is a day behind still finds the row that it has just saved', async () => {
  api.store.snapshots = []
  const here = new Date()
  // Only the server lives in the next day.
  fetchMock.mockImplementation(async (url, init) => {
    vi.setSystemTime('2027-01-16T12:00:00Z')
    const answer = await both.fetch(url, init)
    vi.setSystemTime(here)
    return answer
  })
  await open('/vyvoj')
  await click('Uložit dnešní stav')
  await settle()
  expect(statuses().at(-1)).toBe('Uloženo k 16. 1. 2027: 110 000,00 KčJe to první uložený stav.')
  expect(rows()[0]).toMatch(/^16\. 1\. 2027Podle typů.*✎$/)
  expect(alerts()).toEqual([])
})

test('nothing is saved when the total cannot be checked', async () => {
  await open('/portfolio')
  fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))
  await click('Uložit dnešní stav')
  await settle()
  expect(api.store.snapshots).toHaveLength(2)
  expect(alerts()).toEqual([expect.stringContaining('Neuloženo. Server neodpovídá')])
})

test('an amount that makes no sense is explained, gets the focus, and nothing is saved', async () => {
  await open('/portfolio')
  await type('Fond, částka', 'nesmysl')
  await click('Uložit dnešní stav')
  await settle()
  expect(api.store.snapshots).toHaveLength(2)
  expect(alerts()).toEqual([expect.stringContaining('jako číslo'), expect.stringContaining('Dnešní stav není uložený')])
  expect(document.activeElement).toBe(control('Fond, částka'))
})

test('a form with something typed is not left out silently', async () => {
  await open('/portfolio')
  await click('Přidat řádek')
  await type('Název', 'Nový fond')
  await click('Uložit dnešní stav')
  await settle()
  expect(api.store.snapshots).toHaveLength(2)
  expect(alerts()).toEqual([expect.stringContaining('něco neuloženého')])

  await click('Zavřít')
  await click('Uložit dnešní stav')
  await settle()
  expect(stored('2027-01-15')?.total).toBe(110000)
})

test('while the total is being saved, the page counts as unsaved and the next amount waits', async () => {
  await open('/portfolio')
  const letGo = holdAnswers()
  await click('Uložit dnešní stav')
  await letGo()
  expect(hasUnsaved()).toBe(true)
  await type('Fond, částka', '85000')
  await submit('Fond, částka')
  expect(waiting).toHaveLength(1)
  while (waiting.length) await letGo()
  expect(stored('2027-01-15')?.total).toBe(110000)
  expect(statuses().at(-1)).toMatch(/^Součet portfolia se od uložení změnil/)
})

test('the page scrolls to the answer, but not away from what is being typed', async () => {
  const scroll = vi.spyOn(Element.prototype, 'scrollIntoView')
  await open('/portfolio')
  await click('Uložit dnešní stav')
  await settle()
  expect(scroll).toHaveBeenCalledTimes(1)

  const letGo = holdAnswers()
  await click('Uložit dnešní stav')
  control('Fond, částka').focus()
  while (waiting.length) await letGo()
  expect(text()).toContain('přepsaný')
  expect(scroll).toHaveBeenCalledTimes(1)
  scroll.mockRestore()
})

test('saving again on the same day says that it overwrote the earlier one', async () => {
  await open('/portfolio')
  await click('Uložit dnešní stav')
  await settle()
  expect(text()).not.toContain('přepsaný')

  await type('Fond, částka', '90000')
  await submit('Fond, částka')
  expect(statuses().at(-1)).toMatch(/^Součet portfolia se od uložení změnil\. Uložte stav znovu\.Uloženo/)
  await click('Uložit dnešní stav')
  await settle()
  expect(statuses().at(-1)).toBe(
    'Uloženo k 15. 1. 2027: 120 000,00 KčOd 18. 12. 2026 přibylo 20 000,00 Kč (+20,00 %).' +
      'Dnešní stav už byl uložený (110 000,00 Kč), teď je přepsaný.',
  )
  expect(api.store.snapshots).toHaveLength(3)
})

test('the same button on the history screen shows the new row, and overwrites what another device saved', async () => {
  await open('/vyvoj')
  await click('Uložit dnešní stav')
  await settle()
  expect(status()).toBe('Celkem k 15. 1. 2027 110 000,00 Kč')
  expect(rows()[0]).toBe('15. 1. 2027Podle typů k 15. 1. 2027 ▾110 000,00 Kčpřibylo +10 000,00 Kč (+10,00 %)✎')
  expect(text()).toContain('Uloženo k 15. 1. 2027')
  expect(text()).not.toContain('přepsaný')

  stored('2027-01-15')!.total = 5
  await click('Uložit dnešní stav')
  await settle()
  expect(text()).toContain('Dnešní stav už byl uložený (5,00 Kč), teď je přepsaný.')
  expect(rows()).toHaveLength(3)
})

test('the answer goes away when the history changes under it', async () => {
  await open('/vyvoj')
  await click('Uložit dnešní stav')
  await settle()
  expect(text()).toContain('Uloženo k 15. 1. 2027')
  await click('Upravit stav z 15.')
  await type('Celkem k 15.', '5')
  await submit('Celkem k 15.')
  expect(text()).not.toContain('Uloženo k')
})

test('a row in the future is not taken for today, and can only be deleted', async () => {
  api.store.snapshots.push({ date: '2062-01-05', total: 5, types: [] })
  await open('/vyvoj')
  expect(alerts()).toEqual([expect.stringContaining('Tenhle stav je v budoucnosti.')])
  await click('Uložit dnešní stav')
  await settle()
  expect(statuses().at(-1)).toBe('Uloženo k 15. 1. 2027: 110 000,00 KčOd 18. 12. 2026 přibylo 10 000,00 Kč (+10,00 %).')
  expect(rows()[0]).toBe('5. 1. 2062v budoucnosti5,00 Kčubylo -109 995,00 Kč (-100,00 %)✕')

  confirm.mockReturnValueOnce(false)
  await click('Smazat stav z 5.')
  expect(confirm.mock.calls[0][0]?.replace(/\s/g, ' ')).toBe('Opravdu smazat stav z 5. 1. 2062 (5,00 Kč)?')
  fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))
  await click('Smazat stav z 5.')
  await settle()
  expect(alerts()).toContainEqual(expect.stringContaining('Nesmazáno. Server neodpovídá'))
  control('Smazat stav z 5.').focus()
  await click('Smazat stav z 5.')
  await settle()
  expect(stored('2062-01-05')).toBeUndefined()
  expect(alerts()).toEqual([])
  expect(document.activeElement).toBe(total())
})

test('the very first snapshot says that there is nothing to compare with', async () => {
  api.store.snapshots = []
  await open('/vyvoj')
  expect(text()).toContain('Zatím tu není žádný uložený stav.')
  expect(chart.props).toEqual({})
  await click('Uložit dnešní stav')
  await settle()
  expect(text()).toContain('Je to první uložený stav.')
  expect(statuses().slice(0, 2)).toEqual(['Celkem k 15. 1. 2027 110 000,00 Kč', 'První uložený stav'])
  expect(text()).not.toContain('za 0 dní')
})

test('without a total, the button says why nothing was saved', async () => {
  portfolio.store.lines.push({ ...line, id: 'euro', type: 'CASH', name: 'Eura', currency: 'EUR', amount: 1 })
  const router = await open('/portfolio')
  await click('Uložit dnešní stav')
  await settle()
  expect(alerts()).toEqual([expect.stringContaining('Neuloženo. Portfolio nemá součet: buď je prázdné, nebo v něm chybí kurz.')])

  await act(() => router.navigate('/vyvoj'))
  await settle()
  await click('Uložit dnešní stav')
  await settle()
  expect(alerts()).toEqual([expect.stringContaining('chybí kurz')])
  expect(api.store.snapshots).toHaveLength(2)
})

test('an empty portfolio has nothing to save', async () => {
  portfolio.store.lines = []
  await open('/portfolio')
  expect(text()).not.toContain('Uložit dnešní stav')
})

test('a second press while saving does nothing, and a lost answer can be tried again', async () => {
  await open('/vyvoj')
  loseAnswers(() => Promise.reject(new TypeError('Failed to fetch')))
  await click('Uložit dnešní stav')
  await settle()
  expect(alerts()).toEqual([expect.stringContaining('není jisté, jestli se dnešní stav uložil')])

  const letGo = holdAnswers()
  await click('Uložit dnešní stav')
  await click('Ukládám…')
  while (waiting.length) await letGo()
  await settle()
  expect(calls().filter((call) => call === 'PUT /api/snapshots/today')).toHaveLength(2)
  expect([alerts(), rows().length]).toEqual([[], 3])
})

test.each([
  ['in the future', { amount: 200000, targetDate: '2027-01-16' }, 'Splněno 50,00 %Chybí 100 000,00 Kč, termín je zítra.'],
  ['today', { amount: 200000, targetDate: '2027-01-15' }, 'Chybí 100 000,00 Kč, termín je dnes.'],
  ['in the past', { amount: 200000, targetDate: '2027-01-10' }, 'Chybí 100 000,00 Kč, termín byl před 5 dny.'],
  ['almost reached', { amount: 100000.01, targetDate: '2027-01-16' }, 'Splněno 99,99 %Chybí 0,01 Kč, termín je zítra.'],
  ['reached', { amount: 100000, targetDate: '2027-01-10' }, 'Splněno 100,00 %Cíl je splněný.'],
  ['exceeded', { amount: 80000, targetDate: '2028-01-10' }, 'Splněno 125,00 %Cíl je splněný.'],
])('a goal %s', async (_, goal, expected) => {
  api.store.goal = goal
  await open('/vyvoj')
  expect(document.querySelector('[aria-label=Cíl]')?.textContent.replace(/\s/g, ' ')).toContain(expected)
})

test('a goal without any snapshot has no progress yet', async () => {
  api.store.snapshots = []
  api.store.goal = { amount: 200000, targetDate: '2027-01-16' }
  await open('/vyvoj')
  expect(text()).toContain('Termín je zítra. Kolik chybí, uvidíte po uložení prvního stavu.')
  expect(text()).not.toContain('Splněno')
})

test('a goal can be set and deleted, and the focus stays at it', async () => {
  await open('/vyvoj')
  expect(text()).toContain('Cíl zatím není nastavený.')
  await click('Nastavit cíl')
  expect(document.activeElement).toBe(control('Kolik chcete mít'))
  expect(text()).not.toContain('Smazat')
  await submit('Kolik chcete mít')
  expect(alerts()).toEqual([expect.stringContaining('jako číslo'), expect.stringContaining('Vyplňte datum')])
  await type('Kolik chcete mít', '0')
  await type('Do kdy', '2027-01-14')
  await submit('Kolik chcete mít')
  expect(alerts()).toEqual([expect.stringContaining('větší než 0'), expect.stringContaining('dnešek nebo pozdější')])
  expect(writes()).toEqual([])

  await type('Kolik chcete mít', '200 000')
  await type('Do kdy', '2027-01-15')
  await submit('Kolik chcete mít')
  expect(api.store.goal).toEqual({ amount: 200000, targetDate: '2027-01-15' })
  expect(document.activeElement).toBe(control('Upravit cíl'))

  await click('Upravit cíl')
  confirm.mockReturnValueOnce(false)
  await click('Smazat')
  await settle()
  expect(api.store.goal).not.toBeNull()
  await click('Smazat')
  await settle()
  expect(api.store.goal).toBeNull()
  expect(document.activeElement).toBe(control('Nastavit cíl'))
})

test('an edit of the goal keeps what another device has changed', async () => {
  api.store.goal = { amount: 200000, targetDate: '2027-12-31' }
  await open('/vyvoj')
  await click('Upravit cíl')
  expect([value('Kolik chcete mít'), value('Do kdy')]).toEqual(['200 000,00', '2027-12-31'])
  await type('Kolik chcete mít', '300000')
  api.store.goal.targetDate = '2028-12-31'
  await comeBack()
  await submit('Kolik chcete mít')
  expect(api.store.goal).toEqual({ amount: 300000, targetDate: '2028-12-31' })
})

test('leaving with something typed asks first', async () => {
  confirm.mockReturnValue(false)
  const router = await open('/vyvoj')
  await click('Nastavit cíl')
  await type('Kolik chcete mít', '5')
  await click('Portfolio')
  await settle()
  expect(confirm).toHaveBeenCalledTimes(1)
  expect(router.state.location.pathname).toBe('/vyvoj')
})

test('rows go from the newest and open to their totals per type, if they have any', async () => {
  await open('/vyvoj')
  expect(rows()).toEqual([
    '18. 12. 2026bez typů100 000,00 Kčpřibylo +20 000,00 Kč (+25,00 %)✎',
    '19. 10. 2026Podle typů k 19. 10. 2026 ▾80 000,00 Kčprvní stav✎',
  ])
  await click('Podle typů')
  expect(control('Podle typů').getAttribute('aria-expanded')).toBe('true')
  expect(rows()[1]).toMatch(/✎Akcie50 000,00 KčCash30 000,00 Kč$/)
})

test('a corrected row loses its types, and the form says so before', async () => {
  await open('/vyvoj')
  await click('Upravit stav z 18.')
  expect(text()).not.toContain('smaže součty podle typů')
  await click('Zrušit')

  await click('Upravit stav z 19.')
  expect(text()).toContain('smaže součty podle typů')
  await submit('Celkem k 19.')
  expect(stored('2026-10-19')?.types).toHaveLength(2)

  await click('Upravit stav z 19.')
  await type('Celkem k 19.', '-1')
  await submit('Celkem k 19.')
  expect(alerts()).toEqual([expect.stringContaining('bez minusu')])
  await type('Celkem k 19.', '90 000,50')
  await submit('Celkem k 19.')
  expect(stored('2026-10-19')).toEqual({ date: '2026-10-19', total: 90000.5, types: [] })
  expect(rows()[1]).toContain('bez typů90 000,50 Kč')
  expect(document.activeElement).toBe(control('Upravit stav z 19.'))
})

test('an older snapshot can be added by hand, but not over a saved one', async () => {
  await open('/vyvoj')
  await click('Přidat starší stav')
  expect(document.activeElement).toBe(control('Datum'))
  for (const [date, message] of [
    ['', 'Vyplňte datum'], ['2027-01-16', 'budoucnosti'], ['0202-01-15', 'Zkontrolujte rok'], ['2026-12-18', 'už v seznamu je'],
  ]) {
    await type('Datum', date)
    await type('Celkem (Kč)', '1000')
    await submit('Datum')
    expect(alerts()).toEqual([expect.stringContaining(message)])
  }
  expect(writes()).toEqual([])

  await type('Datum', '2026-11-20')
  await submit('Datum')
  expect(rows()[1]).toContain('20. 11. 2026bez typů1 000,00 Kčubylo -79 000,00 Kč')
  // Ready for the next one.
  expect([value('Datum'), value('Celkem (Kč)')]).toEqual(['', ''])
  expect(document.activeElement).toBe(control('Datum'))
})

test('a snapshot added on another device in the meantime is not overwritten', async () => {
  await open('/vyvoj')
  await click('Přidat starší stav')
  await type('Datum', '2026-11-20')
  await type('Celkem (Kč)', '1000')
  // This page stays visible, so nothing loads it again.
  api.store.snapshots.push({ date: '2026-11-20', total: 7, types: [] })
  await submit('Datum')
  expect(stored('2026-11-20')?.total).toBe(7)
  expect(alerts()).toEqual([expect.stringContaining('změnilo na jiném zařízení')])
  expect(rows()[1]).toContain('7,00 Kč')
  await submit('Datum')
  expect(alerts()).toEqual([expect.stringContaining('už v seznamu je')])
})

test('a correction does not delete types that came from another device without a warning', async () => {
  await open('/vyvoj')
  await click('Upravit stav z 18.')
  await type('Celkem k 18.', '90000')
  stored('2026-12-18')!.types = [{ type: 'CASH', total: 100000 }]
  await submit('Celkem k 18.')
  expect(stored('2026-12-18')?.types).toHaveLength(1)
  expect(alerts()).toEqual([expect.stringContaining('změnilo na jiném zařízení')])
  expect(text()).toContain('smaže součty podle typů')
  expect(value('Celkem k 18.')).toBe('90000')

  await submit('Celkem k 18.')
  expect(stored('2026-12-18')).toEqual({ date: '2026-12-18', total: 90000, types: [] })
})

test('a correction without a change keeps what another device has saved', async () => {
  await open('/vyvoj')
  await click('Upravit stav z 18.')
  Object.assign(stored('2026-12-18')!, { total: 7, types: [{ type: 'CASH', total: 7 }] })
  await submit('Celkem k 18.')
  expect(stored('2026-12-18')).toMatchObject({ total: 7, types: [{ total: 7 }] })
  expect(alerts()).toEqual([])
  expect(status()).toBe('Celkem k 18. 12. 2026 7,00 Kč')
})

test('an added snapshot whose answer got lost is found in the list', async () => {
  await open('/vyvoj')
  await click('Přidat starší stav')
  await type('Datum', '2026-11-20')
  await type('Celkem (Kč)', '1000')
  loseAnswers(() => Promise.reject(new TypeError('Failed to fetch')))
  await submit('Datum')
  expect(alerts()).toEqual([expect.stringContaining('Není jisté, jestli se starší stav uložil')])
  expect(rows()).toHaveLength(3)
})

test('a row is deleted only after a confirmation', async () => {
  confirm.mockReturnValue(false)
  await open('/vyvoj')
  await click('Upravit stav z 18.')
  await click('Smazat')
  expect(confirm.mock.calls[0][0]?.replace(/\s/g, ' ')).toBe('Opravdu smazat stav z 18. 12. 2026 (100 000,00 Kč)?')
  expect(api.store.snapshots).toHaveLength(2)

  confirm.mockReturnValue(true)
  const letGo = holdAnswers()
  await click('Smazat')
  await settle()
  expect(hasUnsaved()).toBe(true)
  await letGo()
  expect(stored('2026-12-18')).toBeUndefined()
  expect(status()).toBe('Celkem k 19. 10. 2026 80 000,00 Kč')
  expect(document.activeElement).toBe(total())
  expect(alerts()).toEqual([])
})

test('a row deleted on another device is named and does not come back', async () => {
  await open('/vyvoj')
  await click('Upravit stav z 19.')
  api.store.snapshots.pop()
  await click('Smazat')
  await settle()
  expect(alerts()).toEqual([expect.stringContaining('Na serveru už chybí stav z 19.\u00a010.\u00a02026.')])
  expect(rows()).toHaveLength(1)

  // Also when it was the last one.
  await click('Upravit stav z 18.')
  await type('Celkem k 18.', '1')
  api.store.snapshots.pop()
  await submit('Celkem k 18.')
  expect(api.store.snapshots).toHaveLength(0)
  expect(alerts()).toEqual([expect.stringMatching(/stav z 19.*, stav z 18/)])
  expect(text()).toContain('Zatím tu není žádný uložený stav.')
})

test('the chart gets every snapshot at its date, and the goal as a line', async () => {
  api.store.goal = { amount: 200000, targetDate: '2027-12-31' }
  await open('/vyvoj')
  await vi.waitFor(() => expect(chart.props.LineChart).toBeDefined())
  const [october, december] = ['2026-10-19', '2026-12-18'].map((date) => Date.parse(date))
  expect(chart.props.LineChart.data).toMatchObject([{ time: october, total: 80000 }, { time: december, total: 100000 }])
  // Without the type, Recharts would put the points at equal distances.
  expect(chart.props.XAxis).toMatchObject({ dataKey: 'time', type: 'number', domain: [october, december] })
  expect(chart.props.YAxis.domain).toEqual([0, 200000])
  // A smoothed line would show totals that nobody saved.
  expect(chart.props.Line).toMatchObject({ dataKey: 'total', type: 'linear' })
  expect(chart.props.ReferenceLine.y).toBe(200000)
  expect(text()).not.toContain('vysoko nad grafem')
})

test('the marks of the chart are Czech, and a point says its total and date', async () => {
  await open('/vyvoj')
  await vi.waitFor(() => expect(chart.props.LineChart).toBeDefined())
  const { XAxis, YAxis, Tooltip, LineChart, Line } = chart.props as Record<string, Record<string, any>>
  expect(XAxis.ticks.map(XAxis.tickFormatter)).toEqual(['11/2026', '12/2026'])
  expect(YAxis.ticks.map((tick: number) => YAxis.tickFormatter(tick).replace(/\s/g, ' '))).toEqual(
    ['0', '25 tis.', '50 tis.', '75 tis.', '100 tis.'],
  )
  const reading = (active: boolean) =>
    renderToStaticMarkup(<Tooltip.content active={active} payload={[{ payload: LineChart.data[1] }]} />)
      .replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
  expect(reading(true)).toBe('100 000,00 Kč 18. 12. 2026')
  expect(reading(false)).toBe('')
  expect(Line.dot({ cx: 1, cy: 2, payload: { dot: true } })).toMatchObject({ props: { cx: 1, cy: 2 } })
  expect(Line.dot({ cx: 1, cy: 2, payload: { dot: false } })).toBe(false)
})

test('a distant goal is named instead of pressing the curve flat', async () => {
  api.store.goal = { amount: 5000000, targetDate: '2027-12-31' }
  await open('/vyvoj')
  await vi.waitFor(() => expect(chart.props.LineChart).toBeDefined())
  expect(chart.props.YAxis.domain).toEqual([0, 100000])
  expect(chart.props.ReferenceLine).toBeUndefined()
  expect(text()).toContain('Cíl 5 000 000,00 Kč je vysoko nad grafem')
})

test('a chart that cannot be downloaded leaves the rest of the screen alone', async () => {
  vi.doMock('./HistoryChart.tsx', () => {
    throw new Error('Failed to fetch dynamically imported module')
  })
  await open('/vyvoj')
  await vi.waitFor(() => expect(text()).toContain('Graf se nepodařilo načíst.'))
  expect(rows()).toHaveLength(2)
  vi.doUnmock('./HistoryChart.tsx')
})

test('an old tab shows what another device has saved, or that it may be old', async () => {
  await open('/vyvoj')
  api.store.snapshots.push({ date: '2027-01-14', total: 5, types: [] })
  await comeBack()
  expect(status()).toBe('Celkem k 14. 1. 2027 5,00 Kč')

  fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))
  await comeBack()
  expect(text()).toContain('Možná není aktuální, načíst znovu')
  await click('Možná není aktuální')
  await settle()
  expect(text()).not.toContain('Možná není aktuální')
})
