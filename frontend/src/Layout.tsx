import { UserButton } from '@clerk/react'
import { Link, Outlet, useLocation } from 'react-router'

const links = [
  { to: '/', label: 'Rozpočet', current: /^\/($|rozpocet\/)/ },
  { to: '/portfolio', label: 'Portfolio', current: /^\/portfolio/ },
  { to: '/vyvoj', label: 'Vývoj', current: /^\/vyvoj/ },
  { to: '/pasma', label: 'Pásma', current: /^\/pasma/ },
]

export function Layout() {
  const { pathname } = useLocation()

  return (
    <>
      <header className="border-b border-neutral-200">
        <div className="mx-auto flex h-16 max-w-5xl items-center gap-8 px-4">
          <span className="font-semibold">Money tracker</span>
          {/* A bar at the bottom of the screen on phones, part of the header from `sm` up. */}
          <nav
            aria-label="Hlavní navigace"
            className="fixed inset-x-0 bottom-0 z-10 flex border-t border-neutral-200 bg-white pb-[env(safe-area-inset-bottom)] sm:static sm:h-full sm:border-0 sm:pb-0"
          >
            {links.map(({ to, label, current }) => (
              <Link
                key={to}
                to={to}
                aria-current={current.test(pathname) ? 'page' : undefined}
                className="flex h-14 flex-1 items-center justify-center border-t-2 border-transparent text-neutral-600 -outline-offset-2 hover:text-neutral-950 aria-[current=page]:border-teal-800 aria-[current=page]:font-semibold aria-[current=page]:text-teal-800 sm:h-full sm:border-t-0 sm:border-b-2 sm:px-4"
              >
                {label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex">
            <UserButton />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 pt-6 pb-[calc(5rem+env(safe-area-inset-bottom))]">
        <Outlet />
      </main>
    </>
  )
}
