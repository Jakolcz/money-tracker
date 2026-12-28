import { type ReactNode, useEffect, useRef, useState } from 'react'
import { formatCzk } from '../amount.ts'
import { Button } from '../Button.tsx'
import { formatDay } from '../day.ts'
import { ErrorNote } from '../editing/ErrorNote.tsx'
import { mayMoveFocus } from '../editing/focus.ts'
import { saveErrorText } from '../errorText.ts'
import type { History, SavedToday } from './api.ts'
import { Change } from './Change.tsx'

type Props = {
  save: () => Promise<SavedToday>
  /** The total of the portfolio on the same screen. */
  total?: number | null
  /** The history on the same screen. Once it changes, the answer may not be true any more. */
  history?: History
  /** Says what the button does. */
  children: ReactNode
}

/** One press saves today's total and says what has changed since the last time. */
export function SaveToday({ save, total, history, children }: Props) {
  const [state, setState] = useState<{ saving?: true; saved?: SavedToday; error?: unknown }>({})
  const { saving, error } = state
  const saved = !history || state.saved?.history === history ? state.saved : undefined
  const section = useRef<HTMLDivElement>(null)
  const answer = useRef<HTMLDivElement>(null)

  useEffect(() => {
    // The answer can end up below the screen. It must not scroll away from what is being typed in the meantime.
    if ((saved || error) && mayMoveFocus(section.current)) answer.current!.scrollIntoView({ block: 'nearest' })
  }, [saved, error])

  async function press() {
    if (saving) return
    setState({ saving: true })
    try {
      setState({ saved: await save() })
    } catch (failure) {
      setState({ error: failure })
    }
  }

  return (
    <div ref={section} data-unsaved={saving}>
      <Button look="primary" onClick={press}>
        {saving ? 'Ukládám…' : 'Uložit dnešní stav'}
      </Button>
      <p className="mt-1 text-sm text-neutral-600">{children}</p>
      <div ref={answer}>
        <div role="status">
          {saved && (
            <div className="mt-2 border-l-4 border-teal-800 pl-3">
              {total !== undefined && total !== saved.snapshot.total && (
                <p className="font-semibold">Součet portfolia se od uložení změnil. Uložte stav znovu.</p>
              )}
              <p>
                Uloženo k {formatDay(saved.snapshot.date)}: <strong className="font-semibold">{formatCzk(saved.snapshot.total)}</strong>
              </p>
              <p>
                {saved.previous && saved.snapshot.change !== null ? (
                  <>
                    Od {formatDay(saved.previous.date)}{' '}
                    <Change amount={saved.snapshot.change} percent={saved.snapshot.changePercent} />.
                  </>
                ) : (
                  'Je to první uložený stav.'
                )}
              </p>
              {saved.replaced && <p>Dnešní stav už byl uložený ({formatCzk(saved.replaced.total)}), teď je přepsaný.</p>}
            </div>
          )}
        </div>
        {error !== undefined && <ErrorNote>{saveErrorText(error)}</ErrorNote>}
      </div>
    </div>
  )
}
