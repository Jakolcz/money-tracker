import { type ComponentProps, type ReactNode, useId, useRef } from 'react'
import { Button } from '../Button.tsx'
import { AmountInput } from './AmountInput.tsx'
import { ErrorNote } from './ErrorNote.tsx'

type Props = Pick<ComponentProps<'input'>, 'ref' | 'name' | 'readOnly' | 'autoFocus'> & {
  label: string
  value: string
  onChange: (value: string) => void
  /** Explains what to type. */
  hint?: string
  error?: string
  /** Adds a button for the minus, which the number keyboard of an iPhone does not have. */
  signed?: boolean
  /** Shown on the same row, after the field. */
  children?: ReactNode
}

const MINUS = /^\s*[-−]\s*/

export function AmountField({ label, value, onChange, hint, error, signed, children, ...input }: Props) {
  const id = useId()
  const signChosen = useRef(false)

  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <div className="mt-1 flex gap-2">
        <AmountInput
          {...input}
          id={id}
          value={value}
          onChange={onChange}
          // Not a minus that was added a moment ago.
          onFocus={(event) => {
            const minus = signChosen.current ? (MINUS.exec(value)?.[0].length ?? 0) : 0
            event.target.setSelectionRange(minus, value.length)
            signChosen.current = false
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={[hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined}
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
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-sm text-neutral-600">
          {hint}
        </p>
      )}
      {error && <ErrorNote id={`${id}-error`}>{error}</ErrorNote>}
    </div>
  )
}
