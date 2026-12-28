import { csCZ } from '@clerk/localizations/cs-CZ'
import { ClerkProvider } from '@clerk/react'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { App } from './App.tsx'
import './index.css'
import { Message } from './Message.tsx'

const publishableKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {publishableKey ? (
      <ClerkProvider
        publishableKey={publishableKey}
        localization={csCZ}
        appearance={{ variables: { colorPrimary: '#115e59' } }}
        signInUrl="/"
        waitlistUrl="/cekaci-listina"
      >
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </ClerkProvider>
    ) : (
      <Message title="Chybí nastavení přihlášení">
        Proměnná <code>VITE_CLERK_PUBLISHABLE_KEY</code> je prázdná. Zkopírujte <code>.env.example</code> do{' '}
        <code>.env.local</code>, doplňte klíč z Clerku a spusťte aplikaci znovu.
      </Message>
    )}
  </StrictMode>,
)
