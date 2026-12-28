import { csCZ } from '@clerk/localizations/cs-CZ'
import { ClerkProvider } from '@clerk/react'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { apiBaseUrl } from './api/client.ts'
import { App } from './App.tsx'
import './index.css'
import { Message } from './Message.tsx'

const publishableKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY
const missing = !publishableKey ? 'VITE_CLERK_PUBLISHABLE_KEY' : !apiBaseUrl() ? 'VITE_API_BASE_URL' : undefined

const localization = {
  ...csCZ,
  userButton: {
    ...csCZ.userButton,
    // csCZ leaves these two in English.
    action__openUserMenu: 'Otevřít nabídku účtu',
    action__closeUserMenu: 'Zavřít nabídku účtu',
  },
}

// `useBlocker` works only with a router created this way. The routes themselves are in App.
const router = createBrowserRouter([{ path: '*', element: <App /> }])

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {missing ? (
      <Message title="Chybí nastavení aplikace">
        Proměnná <code>{missing}</code> je prázdná. Při vývoji ji doplňte do{' '}
        <code>frontend/.env.local</code> podle <code>.env.example</code>, při nasazení do nastavení sestavení.
      </Message>
    ) : (
      <ClerkProvider
        publishableKey={publishableKey}
        localization={localization}
        appearance={{ variables: { colorPrimary: '#115e59' } }}
        signInUrl="/"
        waitlistUrl="/cekaci-listina"
      >
        <RouterProvider router={router} />
      </ClerkProvider>
    )}
  </StrictMode>,
)
