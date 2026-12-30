import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { vi } from 'vitest'
import { App } from './App.tsx'

// Helpers for tests that use the whole app in happy-dom with a stub API. Every such test file has to mock
// `@clerk/react` itself, because Vitest looks for the mock only there.

type Api = { fetch: typeof fetch }

let api: Api
let root: Root
export const fetchMock = vi.fn<typeof fetch>()
export const confirm = vi.fn<(text?: string) => boolean>()

/** For `beforeEach`. */
export function startScreen(stub: Api) {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.useFakeTimers({ now: new Date('2027-01-15T12:00:00Z'), toFake: ['Date'] })
  api = stub
  vi.stubGlobal('fetch', fetchMock.mockReset().mockImplementation(api.fetch))
  vi.stubGlobal('confirm', confirm.mockReset().mockReturnValue(true))
  const container = document.createElement('div')
  document.body.replaceChildren(container)
  root = createRoot(container)
}

/** For `afterEach`. */
export async function endScreen() {
  // An answer that is never let go would block the calls of the next test.
  while (waiting.length) {
    waiting.splice(0).forEach((letGo) => letGo())
    await settle()
  }
  await act(async () => root.unmount())
}

/** Lets everything on the way arrive. */
export const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 5)))

export async function open(path: string) {
  const router = createMemoryRouter([{ path: '*', element: <App /> }], { initialEntries: [path] })
  await act(async () => root.render(<RouterProvider router={router} />))
  await settle()
  return router
}

export const text = () => document.body.textContent.replace(/\s/g, ' ')

/** Finds a control the way a screen reader names it, so a missing label fails the test. */
export function control<T extends HTMLElement = HTMLInputElement>(name: string) {
  const found = Array.from(document.querySelectorAll<HTMLElement>('input, textarea, select, button, a')).filter((element) => {
    const label = document.querySelector(`label[for="${element.id}"]`) ?? element.closest('label') ?? element
    return (element.getAttribute('aria-label') ?? label.textContent).startsWith(name)
  })
  if (found.length !== 1) throw new Error(`${found.length} controls called ${name}`)
  return found[0] as T
}

export function click(name: string) {
  return act(async () => control<HTMLElement>(name).click())
}

export function type(name: string, value: string) {
  return act(async () => {
    const input = control(name)
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value')!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

/** Sends the form the way Enter does. */
export async function submit(name: string) {
  await act(async () => {
    const { form } = control(name)
    form!.requestSubmit(form!.querySelector<HTMLButtonElement>('[type=submit]'))
  })
  await settle()
}

export const alerts = () => Array.from(document.querySelectorAll('[role=alert]'), (alert) => alert.textContent)
export const status = () => document.querySelector('[role=status]')?.textContent.replace(/\s/g, ' ')
export const writes = () =>
  fetchMock.mock.calls.filter(([, init]) => init?.method).map(([, init]) => JSON.parse(String(init?.body)))

/** Answers that `holdAnswers` holds back. */
export const waiting: (() => void)[] = []

/** Holds answers back until the test lets them go one by one. */
export function holdAnswers() {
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

/** Lets the server do every write, but not its answer through. */
export function loseAnswers(failure: () => Promise<Response>) {
  fetchMock.mockImplementation(async (url, init) => {
    const answer = await api.fetch(url, init)
    return init?.method ? failure() : answer
  })
}

/** The user switches back to the tab. */
export async function comeBack() {
  await act(async () => document.dispatchEvent(new Event('visibilitychange')))
  await settle()
}
