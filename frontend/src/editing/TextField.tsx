import { type ComponentProps, useId } from 'react'
import { ErrorNote } from './ErrorNote.tsx'

type Props = Omit<ComponentProps<'input'>, 'id' | 'className' | 'onChange'> & {
  label: string
  onChange: (value: string) => void
  error?: string
}

export function TextField({ label, onChange, error, ...input }: Props) {
  const id = useId()

  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <input
        {...input}
        id={id}
        autoComplete="off"
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error && `${id}-error`}
        className="mt-1 h-11 w-full rounded border border-neutral-500 px-3 aria-invalid:border-red-800"
      />
      {error && <ErrorNote id={`${id}-error`}>{error}</ErrorNote>}
    </div>
  )
}
