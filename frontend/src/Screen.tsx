import { useTitle } from './useTitle.ts'

/** Placeholder until the plans for the portfolio and history screens replace it. */
export function Screen({ title }: { title: string }) {
  useTitle(title)

  return (
    <>
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="mt-3 text-neutral-600">Tady zatím nic není.</p>
    </>
  )
}
