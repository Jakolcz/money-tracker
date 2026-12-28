import type { ReactNode } from 'react'

export function ErrorNote({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} role="alert" className="mt-1 text-red-800">
      <span aria-hidden="true">⚠ </span>
      {children}
    </p>
  )
}
