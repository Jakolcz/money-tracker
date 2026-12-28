import { Fragment, type ReactNode, useId, useState } from 'react'
import { TimeoutError } from '../api/client.ts'
import { Button } from '../Button.tsx'
import { MessageError } from '../errorText.ts'
import { mayMoveFocus } from './focus.ts'
import { isRefused } from './useSaved.ts'

type Props<T> = {
  /** What is added. The texts need a masculine word: `řádek`, `nákup`. */
  what: string
  add: (request: T) => Promise<void>
  refresh: () => Promise<void>
  form: (props: { autoFocus: boolean; onSave: (request: T) => Promise<void>; onClose: () => void }) => ReactNode
}

/** A button that opens an empty form, and another empty one after every save. */
export function AddNew<T>({ what, add, refresh, form }: Props<T>) {
  /** Undefined while nothing is being added, otherwise grows with every save to start with an empty form. */
  const [adding, setAdding] = useState<number>()
  const [closed, setClosed] = useState(false)
  const [autoFocus, setAutoFocus] = useState(true)
  const id = useId()
  /** The answer to an add got lost. Sending it again could add the same thing twice. */
  const [unsure, setUnsure] = useState(false)

  async function addOnce(request: T) {
    const notLoaded = `Server neodpovídá a není jisté, jestli se ${what} uložil. Zkuste to znovu, nejdřív se načte seznam.`
    if (!unsure) {
      try {
        return await add(request)
      } catch (error) {
        if (isRefused(error)) throw error
        setUnsure(true)
        // Loading the list now would mean another wait for the same silence.
        if (error instanceof TimeoutError) throw new MessageError(notLoaded)
      }
    }
    await refresh().catch(() => {
      throw new MessageError(notLoaded)
    })
    setUnsure(false)
    throw new MessageError(
      `Není jisté, jestli se ${what} uložil. Seznam je teď načtený znovu: když v něm ${what} chybí, přidejte ho ještě jednou.`,
    )
  }

  if (adding === undefined) {
    return (
      <Button
        autoFocus={closed}
        onClick={() => {
          setAutoFocus(true)
          setAdding(0)
        }}
      >
        Přidat {what}
      </Button>
    )
  }
  return (
    <div id={id}>
      <Fragment key={adding}>
        {form({
          autoFocus,
          onSave: async (request) => {
            await addOnce(request)
            setAutoFocus(mayMoveFocus(document.getElementById(id)))
            setAdding(adding + 1)
          },
          onClose: () => {
            setUnsure(false)
            setAdding(undefined)
            setClosed(true)
          },
        })}
      </Fragment>
    </div>
  )
}
