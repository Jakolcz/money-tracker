import { useId } from 'react'
import { Button } from '../Button.tsx'
import { errorText } from '../errorText.ts'
import { ErrorNote } from './ErrorNote.tsx'
import { useChoice } from './useBudget.ts'

type Props = { label: string; value: number; max: number; onSave: (value: number) => Promise<void> }

/** A number from 0 to `max` that saves with every step. */
export function Stepper({ label, value, max, onSave }: Props) {
  const id = useId()
  const steps = useChoice(value, onSave)

  return (
    <div>
      <div role="group" aria-labelledby={id} className="flex items-center gap-2">
        <span id={id} className="flex-1">
          {label}
        </span>
        <Button aria-label={`${label}: ubrat`} disabled={steps.value <= 0} onClick={() => void steps.choose(steps.value - 1)}>
          −
        </Button>
        <output className="w-6 text-center font-semibold tabular-nums">{steps.value}</output>
        <Button aria-label={`${label}: přidat`} disabled={steps.value >= max} onClick={() => void steps.choose(steps.value + 1)}>
          +
        </Button>
      </div>
      {steps.error !== undefined && <ErrorNote>Neuloženo. {errorText(steps.error)}</ErrorNote>}
    </div>
  )
}
