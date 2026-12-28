import { type ReactNode, useEffect } from 'react'

/** Placeholder until the plans for the budget, portfolio and history screens replace it. */
export function Screen({ title, children }: { title: string; children?: ReactNode }) {
  useEffect(() => {
    document.title = `${title} – Money tracker`
  }, [title])

  return (
    <>
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="mt-3 text-neutral-600">Tady zatím nic není.</p>
      {children}
    </>
  )
}
