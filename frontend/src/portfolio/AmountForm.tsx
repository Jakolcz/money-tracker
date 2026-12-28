import { type SubmitEvent, useId, useRef, useState } from 'react'
import { type Currency, formatQuantity, parseUnsigned, unitOf } from '../amount.ts'
import { Button } from '../Button.tsx'
import { AmountInput } from '../editing/AmountInput.tsx'
import { ErrorNote } from '../editing/ErrorNote.tsx'
import { isGone } from '../editing/useLineEditor.ts'
import { MessageError, saveErrorText } from '../errorText.ts'
import type { Line } from './api.ts'

/**
 * Text typed over an amount. `currency` is the one it was typed in; missing after a message about a change on another
 * device, when the next try takes the line as it is. `sending` while it is on its way to the server.
 */
export type Draft = { text: string; currency?: Currency; sending?: boolean }

type Props = {
  line: Line
  draft?: Draft
  onDraft: (change: (current?: Draft) => Draft | undefined) => void
  onSave: (amount: number, currency: Currency) => Promise<void>
  /** Goes to the next line. */
  onNext: (input: HTMLInputElement) => void
  /** The line was deleted elsewhere. */
  onGone: () => void
  onEdit: () => void
  /** The form for the whole line has just been closed and gives the focus back. */
  refocus: boolean
}

/**
 * The amount of a line, ready to be typed over right in the list. A line with purchases shows its whole quantity
 * instead: whoever typed that over the part outside of the purchases would count them twice. Every line needs a form of its own: Enter on the
 * keyboard of a phone sends a form only when it holds a single text field, otherwise it just goes to the next one.
 */
export function AmountForm({ line, draft, onDraft, onSave, onNext, onGone, onEdit, refocus }: Props) {
  const id = useId()
  const [error, setError] = useState<string>()
  /** How many saves of this line are on their way. */
  const [sending, setSending] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const button = useRef<HTMLButtonElement>(null)

  const saved = formatQuantity(line.amount)
  const unsaved = draft !== undefined && !draft.sending
  const unit = unitOf[line.currency]
  const bought = line.purchases.length > 0
  // An amount typed before the first purchase came must not vanish.
  const open = !bought || draft !== undefined
  const details = [bought && 'včetně nákupů', line.note].filter(Boolean).join(' · ')
  // Next to the field, a long text would make a tall narrow column.
  const long = line.name.length > 40 || details.length > 60

  function change(text: string) {
    // While another amount is being saved, the old one is a change again.
    const back = text === saved && sending === 0
    onDraft((current) => (back ? undefined : { text, currency: current?.currency ?? line.currency }))
    if (back) setError(undefined)
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!unsaved) return onNext(input.current!)

    const parsed = parseUnsigned(draft.text, line.currency, 10)
    setError(parsed.error)
    if (parsed.amount === undefined) return input.current!.focus()

    const { text, currency = line.currency } = draft
    const sent: Draft = { text, currency, sending: true }
    onDraft(() => sent)
    // Before any waiting, otherwise a phone closes its keyboard. A failure comes back to this line on its own.
    // Enter and the button both come as the button, but not the sending of all lines at once.
    if (event.nativeEvent.submitter === button.current) onNext(input.current!)
    // Something newer may have been typed while this was on its way.
    const finish = (after?: Draft) => onDraft((current) => (current === sent ? after : current))
    setSending((n) => n + 1)
    try {
      await onSave(parsed.amount, currency)
      finish()
      setError(undefined)
    } catch (failure) {
      if (isGone(failure)) {
        finish()
        onGone()
      } else {
        finish(failure instanceof MessageError ? { text } : { text, currency })
        setError(saveErrorText(failure))
      }
    }
    setSending((n) => n - 1)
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
          {open ? (
            <label htmlFor={`${id}-amount`} className="block wrap-anywhere">
              {line.name}
            </label>
          ) : (
            <span className="block wrap-anywhere">{line.name}</span>
          )}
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
                    change(saved)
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
            {open ? (
              <AmountInput
                ref={input}
                id={`${id}-amount`}
                data-amount
                aria-label={`${line.name}, částka v ${unit}${bought ? ' mimo nákupy' : ''}`}
                value={draft?.text ?? saved}
                onChange={change}
                unit={unit}
                aria-invalid={error ? true : undefined}
                aria-describedby={error && `${id}-error`}
              />
            ) : (
              <p className="flex min-h-11 items-center justify-end gap-2 pr-2 text-right tabular-nums">
                {formatQuantity(line.quantity)} <span className="text-sm text-neutral-600">{unit}</span>
              </p>
            )}
          </div>
          {/* All three are the same element for React, so the focus stays when one turns into another. */}
          {unsaved ? (
            <Button ref={button} type="submit" look="primary" aria-label={`Uložit částku: ${line.name}`}>
              <span aria-hidden="true">✓</span>
            </Button>
          ) : sending > 0 ? (
            // Not the pencil yet: the form would hide an amount that turns out not to be saved.
            <Button ref={button} aria-disabled="true" aria-label={`Ukládám částku: ${line.name}`}>
              <span aria-hidden="true">…</span>
            </Button>
          ) : (
            <Button
              ref={button}
              aria-label={`Upravit řádek ${line.name}`}
              autoFocus={refocus}
              // The second half of a double click on ✓ is not meant for the pencil.
              onClick={(event) => event.detail < 2 && onEdit()}
            >
              <span aria-hidden="true">✎</span>
            </Button>
          )}
        </div>
      </form>
      {bought && open && <p className="pb-1 text-sm">Řádek už má nákupy. Sem patří jen množství mimo ně.</p>}
      {error && <ErrorNote id={`${id}-error`}>{error}</ErrorNote>}
    </>
  )
}
