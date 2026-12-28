import { Button } from '../Button.tsx'
import { errorText } from '../errorText.ts'
import { ErrorNote } from './ErrorNote.tsx'

/** Stands in for data that is loading or could not be loaded. `what` is the start of a sentence: `Rozpočet`. */
export function NotLoaded({ what, error, reload }: { what: string; error: unknown; reload: () => void }) {
  if (error === undefined) {
    return (
      <p role="status" className="mt-6">
        Načítám…
      </p>
    )
  }
  return (
    <div className="mt-6 space-y-4">
      <ErrorNote>
        {what} se nepodařilo načíst. {errorText(error)}
      </ErrorNote>
      <Button onClick={reload}>Zkusit znovu</Button>
    </div>
  )
}
