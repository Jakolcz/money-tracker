import { ClerkFailed, ClerkLoading, Show, SignIn, Waitlist } from '@clerk/react'
import { Navigate, Route, Routes, useLocation } from 'react-router'
import { MonthPage, TemplatePage } from './budget/BudgetPages.tsx'
import { useDraftsEndWithSignOut } from './budget/unsaved.ts'
import { Layout } from './Layout.tsx'
import { Message } from './Message.tsx'
import { Screen } from './Screen.tsx'

export function App() {
  const { pathname } = useLocation()
  useDraftsEndWithSignOut()

  return (
    <>
      <ClerkLoading>
        <p className="px-4 py-16 text-center">Načítám…</p>
      </ClerkLoading>
      <ClerkFailed>
        <Message title="Přihlášení se nepodařilo načíst">
          Zkontrolujte připojení k internetu a načtěte stránku znovu.
        </Message>
      </ClerkFailed>
      <Show when="signed-out">
        <main className="flex min-h-dvh flex-col items-center gap-8 px-4 py-12">
          <p className="text-xl font-semibold">Money tracker</p>
          <Routes>
            <Route path="/cekaci-listina" element={<Waitlist />} />
            <Route path="*" element={<SignIn fallbackRedirectUrl={pathname} />} />
          </Routes>
        </main>
      </Show>
      <Show when="signed-in">
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<MonthPage />} />
            <Route path="/rozpocet/sablona" element={<TemplatePage />} />
            <Route path="/rozpocet/:month" element={<MonthPage />} />
            <Route path="/portfolio" element={<Screen title="Portfolio" />} />
            <Route path="/vyvoj" element={<Screen title="Vývoj" />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </Show>
    </>
  )
}
