import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { beforeEach, expect, test, vi } from 'vitest'
import { App } from './App.tsx'
import { currentMonth, monthName } from './budget/month.ts'

const clerk = vi.hoisted(() => ({ state: 'signed-in' }))

vi.mock('@clerk/react', () => ({
  useSession: () => ({ isLoaded: false }),
  ClerkLoading: () => null,
  ClerkFailed: () => null,
  Show: ({ when, children }: { when: string; children: React.ReactNode }) => (when === clerk.state ? children : null),
  SignIn: (props: { fallbackRedirectUrl: string }) => `[sign-in, then ${props.fallbackRedirectUrl}]`,
  Waitlist: () => '[waitlist]',
  UserButton: () => '[account]',
}))

const render = (path: string) =>
  renderToStaticMarkup(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )

beforeEach(() => {
  clerk.state = 'signed-in'
})

test.each([
  ['/', 'Rozpočet', monthName(currentMonth())],
  ['/rozpocet/2027-01', 'Rozpočet', 'leden 2027'],
  ['/rozpocet/sablona', 'Rozpočet', 'Šablona měsíce'],
  ['/portfolio', 'Portfolio', 'Portfolio'],
  ['/vyvoj', 'Vývoj', 'Vývoj'],
])('%s shows its screen and marks only its link as current', (path, link, title) => {
  const html = render(path)

  expect(html).toContain(`>${title}</h1>`)
  expect(html).toContain('[account]')
  expect(html.match(/<a [^>]*aria-current="page"[^>]*>([^<]*)/g)?.map((a) => a.replace(/.*>/, ''))).toEqual([link])
})

test('signed out, every address shows only sign-in that leads back to it, except the waitlist', () => {
  clerk.state = 'signed-out'

  expect(render('/portfolio')).toContain('[sign-in, then /portfolio]')
  expect(render('/portfolio')).not.toContain('<nav')
  expect(render('/cekaci-listina')).toContain('[waitlist]')
})
