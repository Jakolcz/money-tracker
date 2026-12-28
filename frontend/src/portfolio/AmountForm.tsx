import { type SubmitEvent, useId, useRef, useState } from 'react'
import { formatQuantity, parseUnsigned, unitOf } from '../amount.ts'
import { Button } from '../Button.tsx'
import { AmountInput } from '../editing/AmountInput.tsx'
import { ErrorNote } from '../editing/ErrorNote.tsx'
import { isGone } from '../editing/useLineEditor.ts'
import { saveErrorText } from '../errorText.ts'
import type { Line } from './api.ts'

/** Text typed over an amount. `sending` while it is on its way to the server. */
export type Draft = { text: string; sending?: boolean }

type Props = {
  line: Line
  draft?: Draft
  onDraft: (change: (current?: Draft) => Draft | undefined) => void
  onSave: (amount: number) => Promise<void>
  /** Goes to the next line. */
  onNext: (input: HTMLInputElement) => void
  /** The line was deleted elsewhere. */
  onGone: () => void
  onEdit: () => void
  /** A form for the whole line has just been closed. */
  edited: boolean
}

/**
 * The amount of a line, ready to be typed over right in the list. Every line needs a form of its own: Enter on the
 * keyboard of a phone sends a form only when it holds a single text field, otherwise it just goes to the next one.
 */
export function AmountForm({ line, draft, onDraft, onSave, onNext, onGone, onEdit, edited }: Props) {
  const id = useId()
  const [error, setError] = useState<string>()
  const input = useRef<HTMLInputElement>(null)
  const button = useRef<HTMLButtonElement>(null)

  const saved = formatQuantity(line.amount)
  const unsaved = draft !== undefined && !draft.sending
  const unit = unitOf[line.currency]
  const bought = line.purchases.length > 0
  const details = [bought && 'bez nákupů', line.note].filter(Boolean).join(' · ')
  // Next to the field, a long text would make a tall narrow column.
  const long = line.name.length > 40 || details.length > 60

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!unsaved) return onNext(input.current!)

    const parsed = parseUnsigned(draft.text, line.currency, 10)
    setError(parsed.error)
    if (parsed.amount === undefined) return input.current!.focus()

    const sent: Draft = { text: draft.text, sending: true }
    onDraft(() => sent)
    // Before any waiting, otherwise a phone closes its keyboard. A failure comes back to this line on its own.
    // Enter and the button both come as the button, but not the sending of all lines at once.
    if (event.nativeEvent.submitter === button.current) onNext(input.current!)
    // Something newer may have been typed while this was on its way.
    const finish = (after?: Draft) => onDraft((current) => (current === sent ? after : current))
    try {
      await onSave(parsed.amount)
      finish()
      setError(undefined)
    } catch (failure) {
      if (isGone(failure)) {
        finish()
        onGone()
      } else {
        finish({ text: draft.text })
        setError(saveErrorText(failure))
      }
    }
  }

  return (
    <>
      <form
        noValidate
        onSubmit={submit}
        data-unsaved={draft && true}
        data-amount-unsaved={unsaved || undefined}
        className="flex flex-wrap items-start justify-end gap-2 pb-1"
      >
        <div className={`min-w-30 flex-1 pt-2 ${long ? 'basis-full' : ''}`}>
          <label htmlFor={`${id}-amount`} className="block wrap-anywhere">
            {line.name}
          </label>
          {/* Both texts take the same place, so that nothing moves under a finger when one replaces the other. */}
          <div className="grid min-h-5 text-sm text-neutral-600">
            <p className={`col-start-1 row-start-1 wrap-anywhere ${unsaved ? 'invisible' : ''}`}>{details}</p>
            {unsaved && (
              <p className="col-start-1 row-start-1">
                Neuloženo{' '}
                <button
                  type="button"
                  aria-label={`Vrátit původní částku: ${line.name}`}
                  className="-my-2 min-h-9 px-1 underline"
                  onClick={() => {
                    onDraft(() => undefined)
                    setError(undefined)
                    // This button goes away. The field would open the keyboard of a phone.
                    button.current?.focus()
                  }}
                >
                  Vrátit
                </button>
              </p>
            )}
          </div>
        </div>
        <div className="flex gap-2">
          <div className="w-36 shrink-0 sm:w-48">
            <AmountInput
              ref={input}
              id={`${id}-amount`}
              data-amount
              aria-label={`${line.name}, částka v ${unit}${bought ? ' bez nákupů' : ''}`}
              value={draft?.text ?? saved}
              onChange={(text) => onDraft(() => (text === saved ? undefined : { text }))}
              unit={unit}
              aria-invalid={error ? true : undefined}
              aria-describedby={error && `${id}-error`}
            />
          </div>
          {/* Both are the same element for React, so the focus stays when one turns into the other. */}
          {unsaved ? (
            <Button ref={button} type="submit" look="primary" aria-label={`Uložit částku: ${line.name}`}>
              <span aria-hidden="true">✓</span>
            </Button>
          ) : (
            <Button ref={button} aria-label={`Upravit řádek ${line.name}`} autoFocus={edited} onClick={onEdit}>
              <span aria-hidden="true">✎</span>
            </Button>
          )}
        </div>
      </form>
      {error && <ErrorNote id={`${id}-error`}>{error}</ErrorNote>}
    </>
  )
}
