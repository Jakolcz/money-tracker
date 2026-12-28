import type { ReactNode } from 'react'

/** Full-page message for when the app itself cannot be shown. */
export function Message({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto max-w-xl px-4 py-16">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="mt-3">{children}</p>
    </main>
  )
}
