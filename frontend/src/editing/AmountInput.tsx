import type { ComponentProps } from 'react'

type Props = Omit<ComponentProps<'input'>, 'value' | 'onChange' | 'className'> & {
  value: string
  onChange: (value: string) => void
  /** Shown inside the field, after the number. */
  unit?: string
}

/** Selects everything on focus, because the old amount is usually typed over. */
export function AmountInput({ onChange, unit, ...input }: Props) {
  return (
    <span className="relative block w-full min-w-0">
      <input
        name="amount"
        inputMode="decimal"
        autoComplete="off"
        onFocus={(event) => event.target.select()}
        {...input}
        onChange={(event) => onChange(event.target.value)}
        className={`h-11 w-full min-w-0 rounded border border-neutral-500 text-right tabular-nums aria-invalid:border-red-800 ${unit ? 'pr-10 pl-2' : 'px-3'}`}
      />
      {unit && (
        <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-sm text-neutral-600">
          {unit}
        </span>
      )}
    </span>
  )
}
