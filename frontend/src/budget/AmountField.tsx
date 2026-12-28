import { type ReactNode, useId } from 'react'
import { Button } from '../Button.tsx'
import { ErrorNote } from './ErrorNote.tsx'

type Props = {
  label: string
  value: string
  onChange: (value: string) => void
  error?: string
  hint?: string
  readOnly?: boolean
  autoFocus?: boolean
  /** Shown on the same row, after the field. */
  children?: ReactNode
}

export function AmountField({ label, value, onChange, error, hint, children, ...input }: Props) {
  const id = useId()
  const minus = /^\s*[-−]\s*/

  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <div className="mt-1 flex gap-2">
        <input
          {...input}
          id={id}
          name="amount"
          inputMode="decimal"
          autoComplete="off"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          // The old amount is usually typed over.
          onFocus={(event) => event.target.select()}
          aria-invalid={error ? true : undefined}
          aria-describedby={`${error ? `${id}-error` : ''} ${hint ? `${id}-hint` : ''}`.trim() || undefined}
          className="h-11 w-full min-w-0 rounded border border-neutral-500 px-3 text-right tabular-nums aria-invalid:border-red-800"
        />
        {/* The number keyboard of an iPhone has no minus. */}
        <Button
          aria-label={`Změnit znaménko: ${label}`}
          disabled={input.readOnly}
          onClick={() => onChange(minus.test(value) ? value.replace(minus, '') : `-${value.trim()}`)}
        >
          ±
        </Button>
        {children}
      </div>
      {error && <ErrorNote id={`${id}-error`}>{error}</ErrorNote>}
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-sm text-neutral-600">
          {hint}
        </p>
      )}
    </div>
  )
}
