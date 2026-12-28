import { type ComponentProps, type ReactNode, useId, useRef } from 'react'
import { Button } from '../Button.tsx'
import { ErrorNote } from './ErrorNote.tsx'

type Props = Pick<ComponentProps<'input'>, 'ref' | 'readOnly' | 'autoFocus'> & {
  label: string
  value: string
  onChange: (value: string) => void
  error?: string
  /** Adds a button for the minus, which the number keyboard of an iPhone does not have. */
  signed?: boolean
  /** Shown on the same row, after the field. */
  children?: ReactNode
}

const MINUS = /^\s*[-−]\s*/

export function AmountField({ label, value, onChange, error, signed, children, ...input }: Props) {
  const id = useId()
  const signChosen = useRef(false)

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
          // The old amount is usually typed over, but not a minus that was added a moment ago.
          onFocus={(event) => {
            const minus = signChosen.current ? (MINUS.exec(value)?.[0].length ?? 0) : 0
            event.target.setSelectionRange(minus, value.length)
            signChosen.current = false
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className="h-11 w-full min-w-0 rounded border border-neutral-500 px-3 text-right tabular-nums aria-invalid:border-red-800"
        />
        {signed && (
          <Button
            aria-label={`Změnit znaménko: ${label}`}
            onClick={() => {
              signChosen.current = true
              onChange(MINUS.test(value) ? value.replace(MINUS, '') : `-${value.trim()}`)
            }}
          >
            ±
          </Button>
        )}
        {children}
      </div>
      {error && <ErrorNote id={`${id}-error`}>{error}</ErrorNote>}
    </div>
  )
}
