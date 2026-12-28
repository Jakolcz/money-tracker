import { useRef, useState } from 'react'
import { TimeoutError } from '../api/client.ts'
import { Button } from '../Button.tsx'
import { UnsureError } from '../errorText.ts'
import { addLine, type LineRequest } from './api.ts'
import { LineForm } from './LineForm.tsx'
import { useDraft } from './unsaved.ts'
import { isRefused, type Save } from './useBudget.ts'

type Props = { budgetKey: string; save: Save; refresh: () => Promise<void> }

export function AddLine({ budgetKey, save, refresh }: Props) {
  const draftName = `new:${budgetKey}`
  const [draft] = useDraft(draftName)
  /** Undefined while no line is being added, otherwise grows with every added line to start with an empty form. */
  const [adding, setAdding] = useState(draft ? 0 : undefined)
  const [closed, setClosed] = useState(false)
  /** The answer to an add got lost. Sending it again could add the line twice. */
  const unsure = useRef(false)

  async function add(line: LineRequest) {
    const notLoaded = 'Server neodpovídá a není jisté, jestli se řádek uložil. Zkuste to znovu, nejdřív se načte seznam.'
    if (!unsure.current) {
      try {
        return await save(({ key }) => addLine(key, line))
      } catch (error) {
        if (isRefused(error)) throw error
        unsure.current = true
        // Loading the list now would mean another wait for the same silence.
        if (error instanceof TimeoutError) throw new UnsureError(notLoaded)
      }
    }
    await refresh().catch(() => {
      throw new UnsureError(notLoaded)
    })
    unsure.current = false
    throw new UnsureError(
      'Není jisté, jestli se řádek uložil. Seznam je teď načtený znovu: když v něm řádek chybí, přidejte ho ještě jednou.',
    )
  }

  return (
    <div className="mt-3">
      {adding === undefined ? (
        <Button autoFocus={closed} onClick={() => setAdding(0)}>
          Přidat řádek
        </Button>
      ) : (
        <LineForm
          key={adding}
          draftName={draftName}
          onSave={(fields) => add({ ...fields, paid: false })}
          onSaved={() => setAdding(adding + 1)}
          onClose={() => {
            unsure.current = false
            setAdding(undefined)
            setClosed(true)
          }}
        />
      )}
    </div>
  )
}
